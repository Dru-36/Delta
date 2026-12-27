/**
 * One-time import of Arc's own backup file (Arc › Settings › Export backup) into Delta.
 *
 * parseArcBackup checks the file the way Arc's restore does (format, every row, abort on any
 * invalid row), turns Arc's legacy numeric ids into prefixed string ids as Arc's migrateCloudIds
 * does, drops Dexie Cloud fields and the Ask key, and maps every row to Delta's columns.
 * planArcImport compares those rows with what Delta already holds: new, identical, or different
 * (a conflict, listed for the owner). runArcImport writes through the repo in batches, so each row
 * gets its outbox entry and syncs. verifyArcImport reads Delta back and checks exact matches.
 *
 * Ids: accounts, categories, entries, goals, habits and plain plan blocks keep Arc's ids. Rows that
 * are one per thing use Delta's deterministic ids (a habit's day, a date's day record, a category's
 * month plan, a check-in's block, a review, the settings row), or the id of the row Delta already
 * holds for that thing, so auto-ticks and other devices update the same row instead of adding one.
 *
 * Conflict policy: Arc's row wins for every row in the file (by id, or by what it is for the
 * one-per-thing tables); Delta rows the file does not mention are left alone. Settings are merged
 * field by field: Arc's values win, a setting only Delta has is kept.
 */
import type { BaseRow, TableName, TableRows } from '../../db/types'
import { PAUSE_KINDS, type DayRecord, type PauseKind, type WeekReviewRow } from '../data/dayRules'
import { SLOT_MINUTES, type DayBlock } from '../data/dayPlan'
import { derivedBalance } from '../features/finance/ledger'
import type { Account, BudgetMonth, Category, Transaction } from '../features/finance/types'
import type { Goal } from '../features/goals/types'
import type { Habit, HabitLog } from '../features/habits/types'
import {
  accountFromRow,
  accountToRow,
  blockToRow,
  budgetMonthToRow,
  categoryToRow,
  dayFromRow,
  dayToRow,
  goalFromRow,
  goalToRow,
  habitLogToRow,
  habitToRow,
  reviewToRow,
  transactionFromRow,
  transactionToRow,
} from '../rows'
import { formatINR } from '../shared/lib/money'
import { budgetMonthId } from './moneyData'
import { checkinBlockId } from './plan'
import { reviewId } from './record'
import { LIFE_SETTINGS_ID, habitLogId, lifeDayId, lifeDb, lifeRepo } from './store'

/* ---------- Shapes ---------- */

export const BACKUP_FORMAT = 'lifeledger-backup-v3'
export const LEGACY_BACKUP_FORMAT = 'lifeledger-backup-v2'

/** The life tables an import writes, parents first (the order sync pushes them). */
export const IMPORT_TABLES = [
  'life_settings',
  'account',
  'money_category',
  'budget_month',
  'money_transaction',
  'goal',
  'habit',
  'habit_log',
  'life_day',
  'plan_block',
  'life_review',
] as const satisfies readonly TableName[]

export type ImportTable = (typeof IMPORT_TABLES)[number]

/** What each table is called on screen. */
export const TABLE_LABEL: Record<ImportTable, string> = {
  life_settings: 'Settings',
  account: 'Accounts',
  money_category: 'Categories',
  budget_month: 'Budget months',
  money_transaction: 'Entries',
  goal: 'Goals',
  habit: 'Habits',
  habit_log: 'Habit days',
  life_day: 'Days',
  plan_block: 'Plan blocks',
  life_review: 'Reviews',
}

type Columns = Record<string, unknown>

/** One Arc row, mapped to Delta's columns. */
export interface ImportRow {
  table: ImportTable
  /** The id it gets in Delta when Delta holds no row for the same thing. */
  id: string
  /** What the row is for: its id, or for one-per-thing tables the thing (habit and date, …). */
  key: string
  /** Arc's id (after legacy ids are normalised). */
  arcId: string
  /** Delta's columns, BaseRow fields left out. */
  columns: Columns
  /** Arc's creation time, kept as created_at. */
  createdAt?: string
  /** A short description for the conflict list. */
  label: string
}

/** Arc's rows as its domain types, kept for the checks after the import. */
export interface ArcSource {
  /** storedBalance: the balance field Arc's file carries, or null when it has none. */
  accounts: (Account & { id: string; storedBalance: number | null })[]
  transactions: (Transaction & { id: string })[]
  habits: (Habit & { id: string })[]
  habitLogs: HabitLog[]
  goals: (Goal & { id: string })[]
  days: DayRecord[]
  /** Arc's settings merged from its rows, the Ask key and models removed. Null if the file has none. */
  settings: Record<string, unknown> | null
}

export interface ParsedArcBackup {
  format: string
  exportedAt: string | null
  /** True when the file had legacy numeric ids that were rewritten. */
  legacyIds: boolean
  rows: Record<ImportTable, ImportRow[]>
  source: ArcSource
  /** Things worth knowing that do not stop the import. */
  notes: string[]
}

export type ParseResult = { ok: true; backup: ParsedArcBackup } | { ok: false; errors: string[] }

/* ---------- Small helpers ---------- */

type Raw = Record<string, unknown>

const isObject = (value: unknown): value is Raw =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const isDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const isPause = (value: unknown) => value == null || PAUSE_KINDS.includes(value as PauseKind)
const isIdLike = (value: unknown) =>
  (typeof value === 'string' && value !== '') || typeof value === 'number'
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Same value, treating null and undefined as one, objects compared by content. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a == null || b == null) return a == null && b == null
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((item, i) => sameValue(item, b[i]))
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const ra = a as Raw
    const rb = b as Raw
    const keys = new Set([...Object.keys(ra), ...Object.keys(rb)])
    for (const key of keys) if (!sameValue(ra[key], rb[key])) return false
    return true
  }
  if (a === b) return true
  // The server writes timestamps its own way ("2026-09-07T17:46:50.931+00:00", not "…931Z"):
  // two timestamps are the same when they name the same instant.
  if (typeof a === 'string' && typeof b === 'string' && TIMESTAMP.test(a) && TIMESTAMP.test(b)) {
    const instant = (s: string) => Date.parse(s.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'))
    const ta = instant(a)
    return !Number.isNaN(ta) && ta === instant(b)
  }
  return false
}

/** A date with a time and a zone, as Arc and the server write them. */
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/

/* ---------- Arc's ids ---------- */

/** Arc's table names. */
const ARC_TABLES = [
  'accounts',
  'categories',
  'transactions',
  'settings',
  'budgetMonths',
  'habits',
  'habitLogs',
  'goals',
  'days',
  'reviews',
  'blocks',
] as const
type ArcTable = (typeof ARC_TABLES)[number]

/**
 * Arc's Dexie Cloud id prefixes. Used only when a table's prefix can't be read from the file
 * itself (a legacy file whose ids are all numbers).
 */
const DEFAULT_PREFIX: Record<ArcTable, string> = {
  accounts: 'acc',
  categories: 'ctg',
  transactions: 'trn',
  settings: 'stt',
  budgetMonths: 'bdg',
  habits: 'hbt',
  habitLogs: 'Hbt',
  goals: 'gls',
  days: 'dys',
  reviews: 'rvw',
  blocks: 'blc',
}

/** Arc's foreign keys, by table (as in migrateCloudIds). */
const FOREIGN_KEYS: Record<ArcTable, [string, ArcTable][]> = {
  accounts: [],
  categories: [],
  settings: [],
  budgetMonths: [['categoryId', 'categories']],
  transactions: [
    ['accountId', 'accounts'],
    ['counterpartAccountId', 'accounts'],
    ['categoryId', 'categories'],
  ],
  habits: [['goalId', 'goals']],
  habitLogs: [['habitId', 'habits']],
  goals: [['linkedAccountId', 'accounts']],
  days: [],
  reviews: [],
  blocks: [['habitId', 'habits']],
}

const isLegacyId = (id: unknown) =>
  typeof id === 'number' || (typeof id === 'string' && /^\d+$/.test(id))

/** The table's prefix as its string ids show it (the most common first three letters). */
function prefixFromFile(rows: Raw[]): string | undefined {
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (typeof row.id !== 'string' || isLegacyId(row.id) || row.id.length < 4) continue
    const prefix = row.id.replace(/^#/, '').slice(0, 3)
    counts.set(prefix, (counts.get(prefix) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** A legacy numeric id becomes `${prefix}${id}`, as Arc's migrateCloudIds does; others stay. */
function cloudId(id: unknown, prefix: string): string | null {
  if (id == null || id === '') return null
  return isLegacyId(id) ? `${prefix}${String(id)}` : String(id)
}

/** Arc's deterministic id for a one-per-thing row (data/ids.ts), to prefer it among duplicates. */
function arcDeterministicId(prefix: string, parts: (string | number)[]): string {
  return `${prefix}${parts.map((part) => String(part).replace(/[^A-Za-z0-9-]/g, '')).join('_')}`
}

/* ---------- Validation (Arc's isValid* checks, plus what Delta's columns need) ---------- */

const VALID: Record<ArcTable, (r: Raw) => boolean> = {
  accounts: (r) =>
    typeof r.name === 'string' &&
    ['cash', 'bank', 'credit_card', 'receivable'].includes(r.type as string) &&
    typeof r.openingBalance === 'number' &&
    typeof r.createdAt === 'string',
  transactions: (r) =>
    isDate(r.date) &&
    typeof r.amount === 'number' &&
    r.amount >= 0 &&
    ['expense', 'income', 'payment', 'transfer', 'refund'].includes(r.kind as string) &&
    isIdLike(r.accountId) &&
    typeof r.createdAt === 'string' &&
    (r.labels == null ||
      (Array.isArray(r.labels) && r.labels.every((label) => typeof label === 'string'))) &&
    (r.adjustment == null || typeof r.adjustment === 'boolean'),
  categories: (r) =>
    typeof r.name === 'string' &&
    typeof r.monthlyBudget === 'number' &&
    (r.kind == null || r.kind === 'expense' || r.kind === 'income') &&
    (r.period == null || r.period === 'month' || r.period === 'year'),
  habits: (r) =>
    typeof r.name === 'string' &&
    ['boolean', 'quantity', 'timer', 'checkins'].includes(r.type as string) &&
    typeof r.sortOrder === 'number' &&
    typeof r.createdAt === 'string' &&
    (r.frequency == null || (isObject(r.frequency) && typeof r.frequency.type === 'string')),
  habitLogs: (r) =>
    isIdLike(r.habitId) && isDate(r.date) && typeof r.completed === 'boolean' && isPause(r.excused),
  goals: (r) =>
    typeof r.name === 'string' &&
    ['health', 'finance', 'career', 'learning', 'personal'].includes(r.category as string) &&
    ['target', 'milestone', 'habit_based'].includes(r.type as string) &&
    ['active', 'completed', 'abandoned'].includes(r.status as string) &&
    typeof r.createdAt === 'string',
  days: (r) =>
    isDate(r.date) &&
    Array.isArray(r.nonNegotiables) &&
    (r.misses == null || Array.isArray(r.misses)) &&
    isPause(r.paused),
  blocks: (r) =>
    isDate(r.date) &&
    typeof r.start === 'string' &&
    /^\d{2}:\d{2}$/.test(r.start) &&
    typeof r.minutes === 'number' &&
    r.minutes >= SLOT_MINUTES &&
    typeof r.title === 'string',
  // Arc's restore does not check these; Delta's columns need the fields.
  budgetMonths: (r) =>
    isIdLike(r.categoryId) &&
    Number.isInteger(r.year) &&
    Number.isInteger(r.monthIndex) &&
    (r.monthIndex as number) >= 0 &&
    (r.monthIndex as number) <= 11 &&
    typeof r.amount === 'number',
  reviews: (r) =>
    (r.kind === 'week' || r.kind === 'month') &&
    typeof r.periodKey === 'string' &&
    typeof r.completedAt === 'string',
  settings: (r) => isObject(r),
}

const NOUN: Record<ArcTable, [string, string]> = {
  accounts: ['account', 'accounts'],
  categories: ['category', 'categories'],
  transactions: ['entry', 'entries'],
  budgetMonths: ['budget month', 'budget months'],
  settings: ['settings row', 'settings rows'],
  habits: ['habit', 'habits'],
  habitLogs: ['habit day', 'habit days'],
  goals: ['goal', 'goals'],
  days: ['day record', 'day records'],
  reviews: ['review', 'reviews'],
  blocks: ['plan block', 'plan blocks'],
}

/** Fields that are Dexie Cloud's or a secret: never brought over. */
const DROPPED = new Set(['owner', 'realmId', '$ts', 'askKey', 'askModels'])

/** Fields Arc stores that Delta does not keep as such, and why (for the notes). */
const NOT_KEPT: Partial<Record<ArcTable, Record<string, string>>> = {
  accounts: { balance: 'derived from the ledger; used only as a check' },
  transactions: { updatedAt: 'Delta stamps its own update time' },
}

/** Every field each Arc table may carry that Delta keeps (domain fields). */
const KNOWN: Record<Exclude<ArcTable, 'settings'>, string[]> = {
  accounts: [
    'id',
    'name',
    'type',
    'openingBalance',
    'archivedAt',
    'sample',
    'creditLimit',
    'dueDayOfMonth',
    'statementDayOfMonth',
    'dueBack',
    'notes',
    'createdAt',
  ],
  categories: [
    'id',
    'name',
    'monthlyBudget',
    'color',
    'createdAt',
    'sample',
    'kind',
    'group',
    'period',
    'rollover',
    'earnings',
    'apart',
    'everyMonth',
  ],
  transactions: [
    'id',
    'date',
    'amount',
    'kind',
    'accountId',
    'counterpartAccountId',
    'categoryId',
    'note',
    'recurring',
    'labels',
    'adjustment',
    'captureId',
    'why',
    'withWhom',
    'preMap',
    'createdAt',
    'sample',
  ],
  budgetMonths: ['id', 'categoryId', 'year', 'monthIndex', 'amount', 'sample'],
  habits: [
    'id',
    'name',
    'description',
    'icon',
    'color',
    'type',
    'targetValue',
    'unit',
    'frequency',
    'goalId',
    'identity',
    'checkins',
    'requiredCheckins',
    'missReasons',
    'private',
    'auto',
    'sortOrder',
    'createdAt',
    'archivedAt',
    'sample',
  ],
  habitLogs: [
    'id',
    'habitId',
    'date',
    'completed',
    'excused',
    'missed',
    'value',
    'checkins',
    'note',
    'setBy',
    'loggedAt',
    'sample',
  ],
  goals: [
    'id',
    'name',
    'description',
    'why',
    'category',
    'type',
    'targetValue',
    'currentValue',
    'unit',
    'linkedAccountId',
    'deadline',
    'targetDate',
    'milestones',
    'habitIds',
    'status',
    'createdAt',
    'completedAt',
    'sample',
  ],
  days: [
    'id',
    'date',
    'planAt',
    'nonNegotiables',
    'safeToSpendPaise',
    'reviewAt',
    'misses',
    'verdict',
    'verdictReason',
    'paused',
    'unscored',
    'priorVerdict',
    'sample',
  ],
  reviews: ['id', 'kind', 'periodKey', 'completedAt', 'adjustment', 'sample'],
  blocks: ['id', 'date', 'start', 'minutes', 'title', 'habitId', 'checkinId', 'done', 'sample'],
}

/* ---------- Parse ---------- */

/** Checks and maps an Arc backup. Any invalid row aborts, with every problem listed. */
export function parseArcBackup(json: unknown): ParseResult {
  if (!isObject(json)) return { ok: false, errors: ['This file is not an Arc backup.'] }
  const format = json.format
  if (format !== BACKUP_FORMAT && format !== LEGACY_BACKUP_FORMAT) {
    return { ok: false, errors: ['This file is not an Arc backup (unknown format).'] }
  }
  const errors: string[] = []
  const tables = {} as Record<ArcTable, Raw[]>
  const required: ArcTable[] = [
    'accounts',
    'categories',
    'transactions',
    'budgetMonths',
    'settings',
  ]
  for (const name of ARC_TABLES) {
    const list = json[name]
    if (list == null && !required.includes(name)) {
      tables[name] = []
      continue
    }
    if (!Array.isArray(list)) {
      errors.push(`The file has no list of ${NOUN[name][1]}.`)
      tables[name] = []
      continue
    }
    tables[name] = list as Raw[]
  }
  if (errors.length) return { ok: false, errors }

  for (const name of ARC_TABLES) {
    const bad: number[] = []
    tables[name].forEach((row, i) => {
      const valid = isObject(row) && VALID[name](row) && (name === 'settings' || isIdLike(row.id))
      if (!valid) bad.push(i + 1)
    })
    if (bad.length) {
      const [one, many] = NOUN[name]
      const where = bad.slice(0, 5).join(', ') + (bad.length > 5 ? ', …' : '')
      errors.push(`${plural(bad.length, `invalid ${one}`, `invalid ${many}`)} (row ${where}).`)
    }
  }
  if (errors.length) return { ok: false, errors: [...errors, 'Nothing was imported.'] }

  // Legacy numeric ids → prefixed string ids, every reference rewritten the same way.
  const prefix = {} as Record<ArcTable, string>
  for (const name of ARC_TABLES) prefix[name] = prefixFromFile(tables[name]) ?? DEFAULT_PREFIX[name]
  let legacyIds = false
  const unknownFields = new Map<string, Set<string>>()
  const clean = {} as Record<ArcTable, Raw[]>
  for (const name of ARC_TABLES) {
    clean[name] = tables[name].map((source) => {
      const row: Raw = {}
      for (const [key, value] of Object.entries(source)) if (!DROPPED.has(key)) row[key] = value
      if (name !== 'settings') {
        if (isLegacyId(source.id)) legacyIds = true
        row.id = cloudId(source.id, prefix[name])
        for (const [key, target] of FOREIGN_KEYS[name]) {
          if (isLegacyId(source[key])) legacyIds = true
          row[key] = cloudId(source[key], prefix[target])
        }
        if (name === 'goals' && Array.isArray(source.habitIds)) {
          row.habitIds = source.habitIds.map((id) => cloudId(id, prefix.habits) ?? id)
        }
        const known = new Set([...KNOWN[name], ...Object.keys(NOT_KEPT[name] ?? {})])
        for (const key of Object.keys(row)) {
          if (known.has(key)) continue
          const set = unknownFields.get(name) ?? new Set<string>()
          set.add(key)
          unknownFields.set(name, set)
        }
      }
      return row
    })
  }

  const notes: string[] = []
  for (const [name, fields] of unknownFields) {
    notes.push(`Not kept from ${NOUN[name as ArcTable][1]}: ${[...fields].sort().join(', ')}.`)
  }
  const rows = emptyRows()
  const str = (value: unknown) => (typeof value === 'string' ? value : undefined)

  // Accounts
  const accounts: ArcSource['accounts'] = []
  for (const r of clean.accounts) {
    const account = {
      ...(r as unknown as Account),
      id: r.id as string,
      creditLimit: (r.creditLimit as number | null | undefined) ?? null,
      dueDayOfMonth: (r.dueDayOfMonth as number | null | undefined) ?? null,
      notes: str(r.notes) ?? '',
      balance: 0,
    }
    const storedBalance = typeof r.balance === 'number' ? r.balance : null
    accounts.push({ ...account, storedBalance })
    pushRow(rows, 'account', account.id, account.id, accountToRow(account), {
      createdAt: account.createdAt,
      label: `Account · ${account.name}`,
    })
  }

  // Categories
  const categoryName = new Map<string, string>()
  for (const r of clean.categories) {
    const category = {
      ...(r as unknown as Category),
      id: r.id as string,
      color: str(r.color) ?? '',
    }
    categoryName.set(category.id, category.name)
    pushRow(rows, 'money_category', category.id, category.id, categoryToRow(category), {
      createdAt: str(r.createdAt),
      label: `Category · ${category.name}`,
    })
  }

  // Entries
  const transactions: ArcSource['transactions'] = []
  for (const r of clean.transactions) {
    const tx = {
      ...(r as unknown as Transaction),
      id: r.id as string,
      accountId: r.accountId as string,
      counterpartAccountId: (r.counterpartAccountId as string | null) ?? null,
      categoryId: (r.categoryId as string | null) ?? null,
      note: str(r.note) ?? '',
    }
    transactions.push(tx)
    pushRow(rows, 'money_transaction', tx.id, tx.id, transactionToRow(tx), {
      createdAt: tx.createdAt,
      label: `Entry · ${tx.date} · ${formatINR(tx.amount)}${tx.note ? ` · ${tx.note}` : ''}`,
    })
  }
  const accountIds = new Set(accounts.map((a) => a.id))
  const dangling = transactions.filter(
    (tx) =>
      !accountIds.has(tx.accountId) ||
      (tx.counterpartAccountId != null && !accountIds.has(tx.counterpartAccountId)),
  ).length
  if (dangling)
    notes.push(`${plural(dangling, 'entry', 'entries')} point at an account not in the file.`)

  // Budget months: one per category and month.
  const months = dedupe(
    clean.budgetMonths,
    (r) => `${String(r.categoryId)}|${String(r.year)}|${String(r.monthIndex)}`,
    (r) =>
      r.id ===
      arcDeterministicId(prefix.budgetMonths, [
        r.categoryId as string,
        r.year as number,
        r.monthIndex as number,
      ]),
  )
  if (months.dropped) notes.push(dupNote(months.dropped, 'budget month', 'budget months'))
  for (const r of months.kept) {
    const month = { ...(r as unknown as BudgetMonth), categoryId: r.categoryId as string }
    const id = budgetMonthId(month.categoryId, month.year, month.monthIndex)
    const key = `${month.categoryId}|${month.year}|${month.monthIndex}`
    const name = categoryName.get(month.categoryId) ?? 'Category'
    pushRow(rows, 'budget_month', id, key, budgetMonthToRow({ ...month, id: undefined }), {
      arcId: r.id as string,
      label: `Budget · ${name} · ${month.year}-${String(month.monthIndex + 1).padStart(2, '0')}`,
    })
  }

  // Goals
  const goals: ArcSource['goals'] = []
  for (const r of clean.goals) {
    const goal = { ...(r as unknown as Goal), id: r.id as string }
    goals.push(goal)
    pushRow(rows, 'goal', goal.id, goal.id, goalToRow(goal), {
      createdAt: goal.createdAt,
      label: `Goal · ${goal.name}`,
    })
  }

  // Habits
  const habits: ArcSource['habits'] = []
  const habitName = new Map<string, string>()
  for (const r of clean.habits) {
    const habit = {
      ...(r as unknown as Habit),
      id: r.id as string,
      frequency: (r.frequency as Habit['frequency'] | undefined) ?? { type: 'daily' as const },
    }
    habits.push(habit)
    habitName.set(habit.id, habit.name)
    pushRow(rows, 'habit', habit.id, habit.id, habitToRow(habit), {
      createdAt: habit.createdAt,
      label: `Habit · ${habit.name}`,
    })
  }

  // Habit days: one per habit and date; among duplicates Arc keeps the latest logged.
  const logs = dedupe(
    clean.habitLogs,
    (r) => `${String(r.habitId)}|${String(r.date)}`,
    undefined,
    (a, b) => String(b.loggedAt ?? '') > String(a.loggedAt ?? ''),
  )
  if (logs.dropped) notes.push(dupNote(logs.dropped, 'habit day', 'habit days'))
  const habitLogs: HabitLog[] = []
  let noLoggedAt = 0
  for (const r of logs.kept) {
    const habitId = r.habitId as string
    const date = r.date as string
    if (typeof r.loggedAt !== 'string') noLoggedAt++
    const log: HabitLog = {
      ...(r as unknown as HabitLog),
      id: undefined,
      habitId,
      loggedAt: str(r.loggedAt) ?? `${date}T00:00:00.000Z`,
    }
    habitLogs.push(log)
    pushRow(
      rows,
      'habit_log',
      habitLogId(habitId, date),
      `${habitId}|${date}`,
      habitLogToRow(log),
      {
        arcId: r.id as string,
        label: `Habit day · ${habitName.get(habitId) ?? 'Habit'} · ${date}`,
      },
    )
  }
  if (noLoggedAt) {
    notes.push(`${plural(noLoggedAt, 'habit day')} had no time logged: given midnight of the day.`)
  }

  // Days: one per date.
  const dayRows = dedupe(
    clean.days,
    (r) => String(r.date),
    (r) => r.id === arcDeterministicId(prefix.days, [r.date as string]),
  )
  if (dayRows.dropped) notes.push(dupNote(dayRows.dropped, 'day record', 'day records'))
  const days: DayRecord[] = []
  for (const r of dayRows.kept) {
    const day: DayRecord = {
      ...(r as unknown as DayRecord),
      id: undefined,
      misses: (r.misses as DayRecord['misses'] | undefined) ?? [],
      safeToSpendPaise: typeof r.safeToSpendPaise === 'number' ? r.safeToSpendPaise : 0,
    }
    days.push(day)
    pushRow(rows, 'life_day', lifeDayId(day.date), day.date, dayToRow(day), {
      arcId: r.id as string,
      label: `Day · ${day.date}`,
    })
  }

  // Plan blocks: a check-in's block is one per date, habit and check-in.
  const blocks = dedupe(clean.blocks, (r) =>
    r.habitId && r.checkinId
      ? `ci|${String(r.date)}|${String(r.habitId)}|${String(r.checkinId)}`
      : `id|${String(r.id)}`,
  )
  if (blocks.dropped) notes.push(dupNote(blocks.dropped, 'plan block', 'plan blocks'))
  for (const r of blocks.kept) {
    const block = { ...(r as unknown as DayBlock), habitId: str(r.habitId) }
    const checkin = block.habitId && block.checkinId
    const id = checkin
      ? checkinBlockId(block.date, block.habitId as string, block.checkinId as string)
      : (r.id as string)
    const key = checkin
      ? `ci|${block.date}|${String(block.habitId)}|${String(block.checkinId)}`
      : `id|${id}`
    pushRow(rows, 'plan_block', id, key, blockToRow({ ...block, id: undefined }), {
      arcId: r.id as string,
      label: `Plan block · ${block.date} ${block.start} · ${block.title}`,
    })
  }

  // Reviews: one per kind and period.
  const reviews = dedupe(
    clean.reviews,
    (r) => `${String(r.kind)}|${String(r.periodKey)}`,
    (r) => r.id === arcDeterministicId(prefix.reviews, [r.kind as string, r.periodKey as string]),
  )
  if (reviews.dropped) notes.push(dupNote(reviews.dropped, 'review', 'reviews'))
  for (const r of reviews.kept) {
    const review = r as unknown as WeekReviewRow
    pushRow(
      rows,
      'life_review',
      reviewId(review.kind, review.periodKey),
      `${review.kind}|${review.periodKey}`,
      reviewToRow({ ...review, id: undefined }),
      { arcId: r.id as string, label: `Review · ${review.kind} ${review.periodKey}` },
    )
  }

  // Settings: Arc's copies merged (its canonical row first, gaps filled from the others).
  const settings = mergeArcSettings(clean.settings, `${prefix.settings}main`)
  if (settings) {
    pushRow(
      rows,
      'life_settings',
      LIFE_SETTINGS_ID,
      'settings',
      { data: settings },
      {
        arcId: 'settings',
        label: 'Settings',
      },
    )
  }

  const exportedAt = typeof json.exportedAt === 'string' ? json.exportedAt : null
  if (legacyIds) notes.push('Old numeric ids were turned into Arc’s prefixed ids.')
  const samples = IMPORT_TABLES.reduce(
    (n, t) => n + rows[t].filter((row) => row.columns.sample === true).length,
    0,
  )
  if (samples) notes.push(`${plural(samples, 'row')} in the file are Arc’s demo data.`)
  return {
    ok: true,
    backup: {
      format,
      exportedAt,
      legacyIds,
      rows,
      source: { accounts, transactions, habits, habitLogs, goals, days, settings },
      notes,
    },
  }
}

function emptyRows(): Record<ImportTable, ImportRow[]> {
  return Object.fromEntries(IMPORT_TABLES.map((t) => [t, []])) as unknown as Record<
    ImportTable,
    ImportRow[]
  >
}

function pushRow(
  rows: Record<ImportTable, ImportRow[]>,
  table: ImportTable,
  id: string,
  key: string,
  input: Columns,
  extra: { createdAt?: string | undefined; label: string; arcId?: string },
): void {
  const { id: _id, ...columns } = input
  rows[table].push({
    table,
    id,
    key,
    arcId: extra.arcId ?? id,
    columns,
    ...(extra.createdAt ? { createdAt: extra.createdAt } : {}),
    label: extra.label,
  })
}

/**
 * One row per key. `preferred` picks a row outright (Arc's own deterministic id); otherwise
 * `better(a, b)` says b replaces a, else the first row stays.
 */
function dedupe(
  list: Raw[],
  keyOf: (r: Raw) => string,
  preferred?: (r: Raw) => boolean,
  better?: (current: Raw, next: Raw) => boolean,
): { kept: Raw[]; dropped: number } {
  const byKey = new Map<string, Raw>()
  for (const row of list) {
    const key = keyOf(row)
    const current = byKey.get(key)
    if (!current) byKey.set(key, row)
    else if (preferred?.(current)) continue
    else if (preferred?.(row) || better?.(current, row)) byKey.set(key, row)
  }
  return { kept: [...byKey.values()], dropped: list.length - byKey.size }
}

const dupNote = (n: number, one: string, many: string) =>
  `${plural(n, `duplicate ${one}`, `duplicate ${many}`)} in the file were merged, as Arc does.`

const isSet = (value: unknown) => value !== undefined && value !== null && value !== ''

/** Arc's mergeSettingsRows without the defaults: only the values Arc actually holds. */
function mergeArcSettings(list: Raw[], canonicalId: string): Record<string, unknown> | null {
  if (list.length === 0) return null
  const ordered = [...list].sort(
    (a, b) => Number(b.id === canonicalId) - Number(a.id === canonicalId),
  )
  const merged: Record<string, unknown> = {}
  for (const row of ordered) {
    for (const [key, value] of Object.entries(row)) {
      if (key === 'id' || DROPPED.has(key)) continue
      if (!isSet(merged[key]) && isSet(value)) merged[key] = value
    }
  }
  return merged
}

/* ---------- What Delta holds ---------- */

export type ExistingRows = { [K in ImportTable]: TableRows[K][] }

/** Every row of the life tables, deleted ones included. */
export async function readExisting(): Promise<ExistingRows> {
  const db = lifeDb()
  const entries = await Promise.all(
    IMPORT_TABLES.map(async (t) => [t, await db.synced(t).toArray()] as const),
  )
  return Object.fromEntries(entries) as unknown as ExistingRows
}

/** What a Delta row is for, matching ImportRow.key. */
function keyOfExisting(table: ImportTable, row: BaseRow & Raw): string {
  switch (table) {
    case 'budget_month':
      return `${String(row.category_id)}|${String(row.year)}|${String(row.month_index)}`
    case 'habit_log':
      return `${String(row.habit_id)}|${String(row.date)}`
    case 'life_day':
      return String(row.date)
    case 'plan_block':
      return row.habit_id && row.checkin_id
        ? `ci|${String(row.date)}|${String(row.habit_id)}|${String(row.checkin_id)}`
        : `id|${row.id}`
    case 'life_review':
      return `${String(row.kind)}|${String(row.period_key)}`
    case 'life_settings':
      return 'settings'
    default:
      return row.id
  }
}

type AnyRow = BaseRow & Raw

/**
 * The Delta row an import row lands on: the row with the same id, else (one-per-thing tables) a
 * row for the same thing, live first, as Delta's services pick it. Settings: the fixed-id row,
 * else the oldest live one, as settings.ts does.
 */
function makeResolver(existing: ExistingRows) {
  const byTable = new Map<ImportTable, { byId: Map<string, AnyRow>; byKey: Map<string, AnyRow> }>()
  for (const table of IMPORT_TABLES) {
    const list = existing[table] as unknown as AnyRow[]
    const byId = new Map(list.map((row) => [row.id, row]))
    const byKey = new Map<string, AnyRow>()
    for (const row of list) {
      const key = keyOfExisting(table, row)
      const current = byKey.get(key)
      if (!current || (current.deleted_at && !row.deleted_at)) byKey.set(key, row)
    }
    byTable.set(table, { byId, byKey })
  }
  const settingsTarget = (): AnyRow | undefined => {
    const live = (existing.life_settings as unknown as AnyRow[])
      .filter((row) => !row.deleted_at)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
    return live.find((row) => row.id === LIFE_SETTINGS_ID) ?? live[0]
  }
  return (row: ImportRow): AnyRow | undefined => {
    if (row.table === 'life_settings') return settingsTarget()
    const maps = byTable.get(row.table)
    if (!maps) return undefined
    if (row.key === row.id || row.key === `id|${row.id}`) return maps.byId.get(row.id)
    return maps.byKey.get(row.key) ?? maps.byId.get(row.id)
  }
}

/** The settings an import writes: Delta's row with Arc's values over it, no Ask key or models. */
function settingsColumns(row: ImportRow, target: AnyRow | undefined): Columns {
  const current = isObject(target?.data) ? target.data : {}
  const arc = isObject(row.columns.data) ? row.columns.data : {}
  const data: Raw = { ...current, ...arc }
  delete data.askKey
  delete data.askModels
  delete data.id
  return { data }
}

/** Columns of an import row that differ from a Delta row (created_at included when kept). */
function differences(row: ImportRow, columns: Columns, target: AnyRow): string[] {
  if (row.table === 'life_settings') {
    const want = columns.data as Raw
    const have = isObject(target.data) ? target.data : {}
    return Object.keys(want).filter((key) => !sameValue(want[key], have[key]))
  }
  const diff = Object.keys(columns).filter((key) => !sameValue(columns[key], target[key]))
  if (row.createdAt && !sameValue(row.createdAt, target.created_at)) diff.push('created_at')
  return diff
}

/* ---------- Plan ---------- */

export type RowStatus = 'new' | 'same' | 'update' | 'restore'

export interface PlannedRow {
  row: ImportRow
  /** The id written in Delta. */
  targetId: string
  columns: Columns
  status: RowStatus
}

export interface Conflict {
  table: ImportTable
  label: string
  targetId: string
  /** Delta's columns (or settings) that Arc's row changes. */
  fields: string[]
  /** Delta's row was changed after the file was exported. */
  deltaNewer: boolean
}

export interface TableCount {
  total: number
  new: number
  same: number
  /** Overwrites a different live Delta row (each is a conflict). */
  update: number
  /** Brings back a row deleted in Delta. */
  restore: number
  /** Live Delta rows the file doesn't mention: kept as they are. */
  deltaOnly: number
}

export interface ArcImportPlan {
  backup: ParsedArcBackup
  rows: PlannedRow[]
  counts: Record<ImportTable, TableCount>
  conflicts: Conflict[]
  /** Rows to write (everything not already identical). */
  writes: number
}

/** Compares the file's rows with Delta's: nothing is written. */
export function planArcImport(backup: ParsedArcBackup, existing: ExistingRows): ArcImportPlan {
  const resolve = makeResolver(existing)
  const rows: PlannedRow[] = []
  const conflicts: Conflict[] = []
  const counts = {} as Record<ImportTable, TableCount>
  for (const table of IMPORT_TABLES) {
    const count: TableCount = { total: 0, new: 0, same: 0, update: 0, restore: 0, deltaOnly: 0 }
    const touched = new Set<string>()
    for (const row of backup.rows[table]) {
      const target = resolve(row)
      const columns = table === 'life_settings' ? settingsColumns(row, target) : row.columns
      let status: RowStatus = 'new'
      if (target) {
        touched.add(target.id)
        const diff = differences(row, columns, target)
        if (target.deleted_at) status = 'restore'
        else if (diff.length === 0) status = 'same'
        else {
          status = 'update'
          conflicts.push({
            table,
            label: row.label,
            targetId: target.id,
            fields: diff,
            deltaNewer: Boolean(backup.exportedAt && target.updated_at > backup.exportedAt),
          })
        }
      }
      count.total++
      count[status]++
      rows.push({ row, targetId: target?.id ?? row.id, columns, status })
    }
    count.deltaOnly = (existing[table] as unknown as AnyRow[]).filter(
      (row) => !row.deleted_at && !touched.has(row.id),
    ).length
    counts[table] = count
  }
  return {
    backup,
    rows,
    counts,
    conflicts,
    writes: rows.filter((r) => r.status !== 'same').length,
  }
}

/* ---------- Run ---------- */

const BATCH = 200

/**
 * Writes every row that isn't already identical, table by table, in batches of one Dexie
 * transaction each, through the repo (so each row is queued for sync). Running a fresh plan again
 * after an import writes nothing.
 */
export async function runArcImport(
  plan: ArcImportPlan,
  onProgress?: (done: number, total: number) => void,
): Promise<{ written: number }> {
  const pending = plan.rows.filter((r) => r.status !== 'same')
  let done = 0
  onProgress?.(0, pending.length)
  for (const table of IMPORT_TABLES) {
    const list = pending.filter((r) => r.row.table === table)
    for (let i = 0; i < list.length; i += BATCH) {
      const batch = list.slice(i, i + BATCH).map((r) => ({
        ...r.columns,
        id: r.targetId,
        ...(r.row.createdAt ? { created_at: r.row.createdAt } : {}),
      }))
      await lifeRepo().putMany(table, batch as never)
      done += batch.length
      onProgress?.(done, pending.length)
    }
  }
  return { written: done }
}

/* ---------- Verify ---------- */

export interface VerifyLine {
  ok: boolean
  /**
   * Delta matches, but Arc's file disagrees with itself (its stored balance is not what its own
   * ledger gives). Shown to the owner; it is not a fault of the import.
   */
  warn?: boolean
  label: string
  expected: string
  got: string
  note?: string
}

export interface VerifyResult {
  /** Every line matched (warnings included: they are Arc's own figures disagreeing). */
  ok: boolean
  lines: VerifyLine[]
}

const MAX_DETAIL = 8

/** Reads Delta back and checks it against the file, exactly. */
export async function verifyArcImport(backup: ParsedArcBackup): Promise<VerifyResult> {
  const existing = await readExisting()
  const resolve = makeResolver(existing)
  const lines: VerifyLine[] = []
  const line = (ok: boolean, label: string, expected: string, got: string, note?: string) =>
    lines.push({ ok, label, expected, got, ...(note ? { note } : {}) })

  // Every row present, live and identical.
  for (const table of IMPORT_TABLES) {
    const list = backup.rows[table]
    if (list.length === 0) continue
    const bad: string[] = []
    for (const row of list) {
      const target = resolve(row)
      if (!target || target.deleted_at) {
        bad.push(`${row.label}: missing`)
        continue
      }
      const columns = table === 'life_settings' ? settingsColumns(row, target) : row.columns
      const diff = differences(row, columns, target)
      if (diff.length) bad.push(`${row.label}: differs in ${diff.join(', ')}`)
    }
    const live = (existing[table] as unknown as AnyRow[]).filter((r) => !r.deleted_at).length
    const extra = live - (list.length - bad.length)
    line(
      bad.length === 0,
      `${TABLE_LABEL[table]}: rows`,
      String(list.length),
      String(list.length - bad.length),
      [
        ...bad.slice(0, MAX_DETAIL),
        bad.length > MAX_DETAIL ? `and ${bad.length - MAX_DETAIL} more` : '',
        extra > 0 && table !== 'life_settings' ? `Delta also holds ${extra} of its own.` : '',
      ]
        .filter(Boolean)
        .join(' · ') || undefined,
    )
  }

  const { source } = backup
  /*
   * Balances. Arc shows every balance from its ledger (opening balance plus postings; its
   * rebuildAccountBalances no longer stores anything), so Delta's ledger must equal Arc's own
   * ledger maths on the file: that is the pass or fail. A `balance` field in the file is an old
   * stored figure; when it disagrees with Arc's own ledger the line says Arc's stored figure is
   * off (a warning). When Delta disagrees with Arc's ledger, the line fails and says Delta is off.
   */
  const deltaAccounts = new Map(
    existing.account.filter((r) => !r.deleted_at).map((r) => [r.id, accountFromRow(r)]),
  )
  const deltaTx = existing.money_transaction.filter((r) => !r.deleted_at).map(transactionFromRow)
  for (const account of source.accounts) {
    const label = `Balance · ${account.name}`
    const arcLedger = derivedBalance(account, source.transactions)
    const delta = deltaAccounts.get(account.id)
    if (!delta) {
      line(false, label, formatINR(arcLedger), 'no account')
      continue
    }
    const got = derivedBalance(delta, deltaTx)
    const stored = account.storedBalance
    const ok = got === arcLedger
    const notes: string[] = []
    if (stored == null)
      notes.push('The file has no stored balance: checked against Arc’s own ledger.')
    else if (stored === arcLedger) notes.push('Arc’s stored balance and its ledger agree.')
    else
      notes.push(
        `Arc’s stored balance says ${formatINR(stored)}, but Arc’s own ledger gives ${formatINR(arcLedger)}: the stored figure is off.`,
      )
    if (!ok) notes.push('Delta is off: its ledger differs from Arc’s.')
    lines.push({
      ok,
      ...(ok && stored != null && stored !== arcLedger ? { warn: true } : {}),
      label,
      expected: formatINR(arcLedger),
      got: formatINR(got),
      note: notes.join(' '),
    })
  }

  // Sums of entry amounts per account and kind.
  const sums = (list: Pick<Transaction, 'accountId' | 'kind' | 'amount'>[]) => {
    const out = new Map<string, number>()
    for (const tx of list) {
      const key = `${tx.accountId}|${tx.kind}`
      out.set(key, (out.get(key) ?? 0) + tx.amount)
      out.set(`*|${tx.kind}`, (out.get(`*|${tx.kind}`) ?? 0) + tx.amount)
    }
    return out
  }
  const arcSums = sums(source.transactions)
  const arcTxIds = new Set(source.transactions.map((tx) => tx.id))
  const deltaSums = sums(deltaTx.filter((tx) => tx.id && arcTxIds.has(tx.id)))
  const kindsLine = (accountId: string) => {
    const kinds = [...arcSums.keys()]
      .filter((key) => key.startsWith(`${accountId}|`))
      .map((key) => key.slice(accountId.length + 1))
      .sort()
    const show = (map: Map<string, number>) =>
      kinds.map((k) => `${k} ${formatINR(map.get(`${accountId}|${k}`) ?? 0)}`).join(' · ') || '—'
    const ok = kinds.every(
      (k) => arcSums.get(`${accountId}|${k}`) === deltaSums.get(`${accountId}|${k}`),
    )
    return { ok, expected: show(arcSums), got: show(deltaSums) }
  }
  for (const account of source.accounts) {
    const r = kindsLine(account.id)
    if (r.expected === '—') continue
    line(r.ok, `Entries by kind · ${account.name}`, r.expected, r.got)
  }
  if (source.transactions.length) {
    const all = kindsLine('*')
    line(all.ok, 'Entries by kind · all accounts', all.expected, all.got)
  }

  // Habit days done, per habit.
  const doneIn = (list: { habitId: string; completed: boolean }[], habitId: string) =>
    list.filter((log) => log.habitId === habitId && log.completed).length
  const deltaLogs = existing.habit_log
    .filter((r) => !r.deleted_at)
    .map((r) => ({ habitId: r.habit_id, completed: r.completed }))
  for (const habit of source.habits) {
    const want = doneIn(source.habitLogs, habit.id)
    const got = doneIn(deltaLogs, habit.id)
    line(want === got, `Days done · ${habit.name}`, String(want), String(got))
  }

  // Each day's verdict, pause and misses.
  if (source.days.length) {
    const deltaDays = new Map(
      existing.life_day.filter((r) => !r.deleted_at).map((r) => [r.date, dayFromRow(r)]),
    )
    const bad: string[] = []
    for (const day of source.days) {
      const got = deltaDays.get(day.date)
      if (!got) bad.push(`${day.date}: missing`)
      else {
        const diff = [
          !sameValue(day.verdict, got.verdict) && 'verdict',
          !sameValue(day.paused, got.paused) && 'pause',
          !sameValue(day.misses, got.misses) && 'misses',
        ].filter(Boolean)
        if (diff.length) bad.push(`${day.date}: ${diff.join(', ')}`)
      }
    }
    line(
      bad.length === 0,
      'Days: verdict, pause and misses',
      `${source.days.length} match`,
      `${source.days.length - bad.length} match`,
      bad.slice(0, MAX_DETAIL).join(' · ') || undefined,
    )
  }

  // Goals: count and current values.
  const deltaGoals = new Map(
    existing.goal.filter((r) => !r.deleted_at).map((r) => [r.id, goalFromRow(r)]),
  )
  const foundGoals = source.goals.filter((g) => deltaGoals.has(g.id)).length
  line(
    foundGoals === source.goals.length,
    'Goals: count',
    String(source.goals.length),
    String(foundGoals),
  )
  for (const goal of source.goals) {
    const got = deltaGoals.get(goal.id)?.currentValue
    line(
      sameValue(goal.currentValue, got),
      `Goal current value · ${goal.name}`,
      String(goal.currentValue ?? '—'),
      String(got ?? '—'),
    )
  }

  // Settings fields, and no Ask secrets.
  const target = resolve({ table: 'life_settings' } as ImportRow)
  const data = isObject(target?.data) ? target.data : {}
  if (source.settings) {
    const keys = Object.keys(source.settings)
    const bad = keys.filter((key) => !sameValue(source.settings?.[key], data[key]))
    line(
      bad.length === 0,
      'Settings: fields',
      `${keys.length} match`,
      `${keys.length - bad.length} match`,
      bad.length ? `Differs: ${bad.join(', ')}` : undefined,
    )
  }
  const secrets = ['askKey', 'askModels'].filter((key) => key in data)
  line(
    secrets.length === 0,
    'Ask key not imported',
    'absent',
    secrets.length ? 'present' : 'absent',
  )

  return { ok: lines.every((l) => l.ok), lines }
}

/** Parses, reads Delta and plans in one go (the screen's first step). */
export async function previewArcImport(
  json: unknown,
): Promise<{ ok: true; plan: ArcImportPlan } | { ok: false; errors: string[] }> {
  const parsed = parseArcBackup(json)
  if (!parsed.ok) return parsed
  return { ok: true, plan: planArcImport(parsed.backup, await readExisting()) }
}
