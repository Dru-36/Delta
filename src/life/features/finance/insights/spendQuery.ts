/**
 * Spend query
 * -----------
 * One pure engine behind Activity filters and the Insights tab: filter every
 * entry by date, kind, category, group, label, account and text, then total
 * it, compare with the window just before, split by month and category, and
 * point out stretches of days with nothing logged.
 *
 * Totals follow the ledger rules: "spent" counts expenses minus money back,
 * balance fixes (adjustments) count for nothing unless asked for.
 */

import { categoryGroupOf, spendDelta } from '../ledger'
import { parseISODate, toISODate, todayISODate } from '../../../shared/lib/money'
import type { Account, Category, CategoryGroup, Transaction } from '../types'

export type SpendKind = 'spent' | 'received' | 'moved'

export interface SpendFilter {
  /** Inclusive ISO dates. */
  from: string
  to: string
  /** spent = expense + refund, received = income, moved = transfer + payment. Default ["spent"]. */
  kinds?: SpendKind[]
  /** null = uncategorized. */
  categoryIds?: (string | null)[]
  groups?: CategoryGroup[]
  /** Case-insensitive; an entry needs ANY of them. */
  labels?: string[]
  /** Matches accountId or counterpartAccountId. */
  accountIds?: string[]
  /** Case-insensitive, in note, category name or account name. */
  text?: string
  /** Default false. */
  includeAdjustments?: boolean
  /** Any further rule an entry must pass (the Avoidable and Account filters). */
  extra?: (tx: Transaction) => boolean
}

export interface SpendWindow {
  from: string
  to: string
  total: number
  count: number
}

export interface SpendResult {
  total: number
  count: number
  /** The same-length window immediately before. */
  previous: SpendWindow
  /** Every calendar month touched by [from, to], zero-filled. key = YYYY-MM. */
  months: { key: string; total: number }[]
  /** Newest first. */
  entries: Transaction[]
  /** Runs of 7+ days (up to today) with no entry of ANY kind in the full list. */
  gaps: { from: string; to: string; days: number }[]
  /** Sorted by total, largest first. */
  byCategory: { categoryId: string | null; total: number; count: number }[]
}

const KIND_OF: Record<Transaction['kind'], SpendKind> = {
  expense: 'spent',
  refund: 'spent',
  income: 'received',
  transfer: 'moved',
  payment: 'moved',
}

function shift(iso: string, days: number): string {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

function dayCount(from: string, to: string): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86400000) + 1
}

function lastDayOf(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

/** The same date moved by whole months, clamped to that month's last day. */
function shiftMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const target = new Date(y!, m! - 1 + months, 1)
  const day = Math.min(d!, lastDayOf(target.getFullYear(), target.getMonth()))
  return toISODate(new Date(target.getFullYear(), target.getMonth(), day))
}

/**
 * The window to compare with. A range that starts on the 1st is compared month
 * for month ("last month" against the month before it, "this month so far"
 * against the same days of last month, three months against the three before);
 * any other range against the same number of days just before it.
 */
export function previousWindow(from: string, to: string): { prevFrom: string; prevTo: string } {
  if (from.endsWith('-01')) {
    const [fy, fm] = from.split('-').map(Number) as [number, number]
    const [ty, tm, td] = to.split('-').map(Number) as [number, number, number]
    const span = (ty - fy) * 12 + (tm - fm) + 1
    const toIsMonthEnd = td === lastDayOf(ty, tm - 1)
    const prevFrom = shiftMonths(from, -span)
    const prevTo = toIsMonthEnd
      ? (() => {
          const t = new Date(ty, tm - 1 - span, 1)
          return toISODate(
            new Date(t.getFullYear(), t.getMonth(), lastDayOf(t.getFullYear(), t.getMonth())),
          )
        })()
      : shiftMonths(to, -span)
    return { prevFrom, prevTo }
  }
  const length = dayCount(from, to)
  const prevTo = shift(from, -1)
  return { prevFrom: shift(prevTo, -(length - 1)), prevTo }
}

/** What one entry adds to the total: spend for spent kinds (refunds negative), amount otherwise. */
function contribution(tx: Transaction, includeAdjustments: boolean): number {
  if (tx.adjustment && includeAdjustments) return tx.amount
  if (KIND_OF[tx.kind] === 'spent') return spendDelta(tx)
  return tx.amount
}

function matches(
  tx: Transaction,
  filter: SpendFilter,
  from: string,
  to: string,
  categoriesById: Map<string, Category>,
  accountsById: Map<string, Account>,
): boolean {
  if (tx.date < from || tx.date > to) return false
  if (tx.adjustment && !filter.includeAdjustments) return false
  if (filter.extra && !filter.extra(tx)) return false
  if (!(filter.kinds ?? ['spent']).includes(KIND_OF[tx.kind])) return false
  if (
    filter.categoryIds &&
    filter.categoryIds.length > 0 &&
    !filter.categoryIds.includes(tx.categoryId)
  )
    return false
  if (
    filter.groups &&
    filter.groups.length > 0 &&
    !filter.groups.includes(categoryGroupOf(tx.categoryId, categoriesById))
  ) {
    return false
  }
  if (filter.labels && filter.labels.length > 0) {
    const wanted = filter.labels.map((label) => label.trim().toLowerCase())
    if (!(tx.labels ?? []).some((label) => wanted.includes(label.trim().toLowerCase())))
      return false
  }
  if (filter.accountIds && filter.accountIds.length > 0) {
    const hit =
      filter.accountIds.includes(tx.accountId) ||
      (tx.counterpartAccountId != null && filter.accountIds.includes(tx.counterpartAccountId))
    if (!hit) return false
  }
  const text = filter.text?.trim().toLowerCase()
  if (text) {
    const haystack = [
      tx.note,
      tx.categoryId != null ? categoriesById.get(tx.categoryId)?.name : '',
      accountsById.get(tx.accountId)?.name,
      tx.counterpartAccountId != null ? accountsById.get(tx.counterpartAccountId)?.name : '',
    ]
      .filter(Boolean)
      .join('\n')
      .toLowerCase()
    if (!haystack.includes(text)) return false
  }
  return true
}

function monthKeys(from: string, to: string): string[] {
  const keys: string[] = []
  const start = parseISODate(from)
  const end = parseISODate(to)
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1)
  while (cursor <= end) {
    keys.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`)
    cursor.setMonth(cursor.getMonth() + 1)
  }
  return keys
}

function findGaps(
  all: Transaction[],
  from: string,
  to: string,
  today: string,
): SpendResult['gaps'] {
  const end = to > today ? today : to
  if (end < from) return []
  const used = new Set(all.map((tx) => tx.date))
  const gaps: SpendResult['gaps'] = []
  let runStart: string | null = null
  let runLength = 0
  const flush = (runEnd: string) => {
    if (runStart && runLength >= 7) gaps.push({ from: runStart, to: runEnd, days: runLength })
    runStart = null
    runLength = 0
  }
  let day = from
  let last = from
  while (day <= end) {
    if (used.has(day)) flush(last)
    else {
      if (!runStart) runStart = day
      runLength += 1
    }
    last = day
    day = shift(day, 1)
  }
  flush(last)
  return gaps
}

export function spendQuery(
  all: Transaction[],
  categories: Category[],
  accounts: Account[],
  filter: SpendFilter,
  today: string = todayISODate(),
): SpendResult {
  const categoriesById = new Map(
    categories.filter((c) => c.id != null).map((c) => [c.id as string, c]),
  )
  const accountsById = new Map(accounts.filter((a) => a.id != null).map((a) => [a.id as string, a]))
  const includeAdj = Boolean(filter.includeAdjustments)

  const window = (from: string, to: string) =>
    all.filter((tx) => matches(tx, filter, from, to, categoriesById, accountsById))

  const entries = window(filter.from, filter.to).sort((a, b) =>
    a.date === b.date
      ? (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
      : b.date.localeCompare(a.date),
  )
  const sum = (rows: Transaction[]) =>
    rows.reduce((total, tx) => total + contribution(tx, includeAdj), 0)

  const { prevFrom, prevTo } = previousWindow(filter.from, filter.to)
  const prevRows = window(prevFrom, prevTo)

  const monthTotals = new Map(monthKeys(filter.from, filter.to).map((key) => [key, 0]))
  const categoryTotals = new Map<string | null, { total: number; count: number }>()
  for (const tx of entries) {
    const key = tx.date.slice(0, 7)
    monthTotals.set(key, (monthTotals.get(key) ?? 0) + contribution(tx, includeAdj))
    const row = categoryTotals.get(tx.categoryId) ?? { total: 0, count: 0 }
    row.total += contribution(tx, includeAdj)
    row.count += 1
    categoryTotals.set(tx.categoryId, row)
  }

  return {
    total: sum(entries),
    count: entries.length,
    previous: { from: prevFrom, to: prevTo, total: sum(prevRows), count: prevRows.length },
    months: [...monthTotals.entries()].map(([key, total]) => ({ key, total })),
    entries,
    gaps: findGaps(all, filter.from, filter.to, today),
    byCategory: [...categoryTotals.entries()]
      .map(([categoryId, row]) => ({ categoryId, ...row }))
      .sort((a, b) => b.total - a.total),
  }
}

export type PeriodPreset = 'this_month' | 'last_month' | 'last_60' | 'last_90' | 'three_months'

/** Date range for a preset, relative to `today`. last_60 = today-59..today; three_months = first of the month two months back..today. */
export function periodRange(
  preset: PeriodPreset,
  today: string,
): { from: string; to: string; label: string } {
  const now = parseISODate(today)
  switch (preset) {
    case 'this_month':
      return {
        from: toISODate(new Date(now.getFullYear(), now.getMonth(), 1)),
        to: today,
        label: 'This month',
      }
    case 'last_month':
      return {
        from: toISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: toISODate(new Date(now.getFullYear(), now.getMonth(), 0)),
        label: 'Last month',
      }
    case 'last_60':
      return { from: shift(today, -59), to: today, label: 'Last 60 days' }
    case 'last_90':
      return { from: shift(today, -89), to: today, label: 'Last 90 days' }
    case 'three_months':
      return {
        from: toISODate(new Date(now.getFullYear(), now.getMonth() - 2, 1)),
        to: today,
        label: 'Last 3 months',
      }
  }
}
