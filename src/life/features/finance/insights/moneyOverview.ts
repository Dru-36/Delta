/**
 * Money overview
 * --------------
 * Pure rules behind the one-page Money screen. Everything is integer paise.
 * "Spent" follows the ledger: expenses minus money back, no balance fixes.
 */

import { isEarnings, planForMonth, spendDelta } from '../ledger'
import { entryLabel, isMarkedUnnecessary } from '../labels'
import { loanLeft } from '../loans'
import { formatWholeINR } from '../../../shared/lib/money'
import type { Account, AppSettings, BudgetMonth, Category, Transaction } from '../types'

type Tx = Transaction

const pad = (n: number) => String(n).padStart(2, '0')
export const monthKey = (year: number, monthIndex: number): string => {
  const d = new Date(year, monthIndex, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
const inMonth = (tx: Pick<Tx, 'date'>, key: string) => tx.date.slice(0, 7) === key
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1]
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export const byId = (categories: Category[]): Map<string, Category> =>
  new Map(categories.filter((c) => c.id != null).map((c) => [c.id as string, c]))

// --- Month header -----------------------------------------------------------

export interface MonthHeader {
  spent: number
  earned: number
  saved: number
  /** saved / earned as a whole percent, null when nothing earned. */
  savedPct: number | null
}

export function monthHeader(
  txs: Tx[],
  categoriesById: Map<string, Category>,
  year: number,
  monthIndex: number,
): MonthHeader {
  const key = monthKey(year, monthIndex)
  let spent = 0
  let earned = 0
  for (const tx of txs) {
    if (!inMonth(tx, key)) continue
    // Money tracked apart (Loan EMI, Investments, Money lent) is not spending.
    if (!isApartTx(tx, categoriesById)) spent += spendDelta(tx)
    if (isEarnings(tx, categoriesById)) earned += tx.amount
  }
  const saved = earned - spent
  return { spent, earned, saved, savedPct: earned > 0 ? Math.round((saved / earned) * 100) : null }
}

// --- Every month ------------------------------------------------------------

export interface EveryMonthCell {
  key: string
  total: number
  /** Last column only: nothing this month but spend in both earlier months. */
  notLogged: boolean
}
export interface EveryMonthRow {
  categoryId: string
  categoryName: string
  /** null = unlabelled spend (shown as the category name). */
  label: string | null
  months: EveryMonthCell[]
}
export interface EveryMonth {
  /** The three month keys, oldest first. */
  keys: string[]
  rows: EveryMonthRow[]
  totals: { key: string; total: number }[]
}

const isNamed = (c: Category, name: string) => c.name.trim().toLowerCase() === name

/** True when the entry's category is tracked apart from spending. */
export function isApartTx(
  tx: Pick<Tx, 'categoryId'>,
  categoriesById: Map<string, Category>,
): boolean {
  return tx.categoryId != null && categoriesById.get(tx.categoryId)?.apart === true
}

/**
 * The categories flagged Every month. Data not yet on the spending map has no flags:
 * then the old Commitments and Subscriptions (or group "commitments") are used.
 */
export function everyMonthCategories(categories: Category[]): Category[] {
  const flagged = categories.filter((c) => c.id != null && c.everyMonth)
  if (flagged.length > 0) return flagged
  const named = categories.filter(
    (c) => c.id != null && (isNamed(c, 'commitments') || isNamed(c, 'subscriptions')),
  )
  if (named.some((c) => isNamed(c, 'commitments'))) return named
  const grouped = categories.filter(
    (c) => c.id != null && c.group === 'commitments' && !named.includes(c),
  )
  return [...grouped, ...named]
}

export function everyMonth(
  txs: Tx[],
  categories: Category[],
  year: number,
  monthIndex: number,
  _settings?: Pick<AppSettings, 'moneyLabels'>,
): EveryMonth {
  const keys = [-2, -1, 0].map((d) => monthKey(year, monthIndex + d))
  const cats = everyMonthCategories(categories)
  const catIds = new Set(cats.map((c) => c.id as string))
  const rows = new Map<string, EveryMonthRow>()
  const totals = keys.map((key) => ({ key, total: 0 }))
  for (const tx of txs) {
    const col = keys.indexOf(tx.date.slice(0, 7))
    const delta = spendDelta(tx)
    if (col < 0 || delta === 0 || tx.categoryId == null || !catIds.has(tx.categoryId)) continue
    const label = entryLabel(tx)
    const rowKey = `${tx.categoryId}|${label?.toLowerCase() ?? ''}`
    let row = rows.get(rowKey)
    if (!row) {
      const cat = cats.find((c) => c.id === tx.categoryId)!
      row = {
        categoryId: tx.categoryId,
        categoryName: cat.name,
        label,
        months: keys.map((key) => ({ key, total: 0, notLogged: false })),
      }
      rows.set(rowKey, row)
    }
    row.months[col]!.total += delta
    totals[col]!.total += delta
  }
  const out = [...rows.values()]
  for (const row of out) {
    const [a, b, c] = row.months
    c!.notLogged = c!.total === 0 && a!.total > 0 && b!.total > 0
  }
  out.sort(
    (x, y) =>
      y.months[2]!.total + y.months[1]!.total - (x.months[2]!.total + x.months[1]!.total) ||
      x.categoryName.localeCompare(y.categoryName) ||
      (x.label ?? '').localeCompare(y.label ?? ''),
  )
  return { keys, rows: out, totals }
}

/** The "Not logged" category's name, or the old "Untracked" one on data not yet on the spending map. */
export function notLoggedName(categories: Category[]): string {
  return (
    categories.find((c) => isNamed(c, 'not logged'))?.name ??
    categories.find((c) => isNamed(c, 'untracked'))?.name ??
    'Untracked'
  )
}

// --- Set aside and Avoidable ------------------------------------------------

export interface SetAsideRow {
  categoryId: string
  name: string
  total: number
}

/** The month's totals for the categories tracked apart from spending (nonzero only, biggest first). */
export function setAside(
  txs: Tx[],
  categories: Category[],
  year: number,
  monthIndex: number,
): SetAsideRow[] {
  const key = monthKey(year, monthIndex)
  const rows = categories
    .filter((c) => c.id != null && c.apart)
    .map((c) => ({ categoryId: c.id as string, name: c.name, total: 0 }))
  for (const tx of txs) {
    if (!inMonth(tx, key) || tx.categoryId == null) continue
    const row = rows.find((r) => r.categoryId === tx.categoryId)
    if (row) row.total += spendDelta(tx)
  }
  return rows.filter((r) => r.total !== 0).sort((a, b) => b.total - a.total)
}

export interface AvoidableCard {
  paise: number
  count: number
  /** Top 3 categories holding it, biggest first. */
  byCategory: { name: string; paise: number }[]
}

/** Entries the owner marked Avoidable this month; categories tracked apart and balance fixes excluded. */
export function avoidableCard(
  txs: Tx[],
  categories: Category[],
  year: number,
  monthIndex: number,
): AvoidableCard {
  const key = monthKey(year, monthIndex)
  const lookup = byId(categories)
  const by = new Map<string, number>()
  let paise = 0
  let count = 0
  for (const tx of txs) {
    if (
      !inMonth(tx, key) ||
      tx.kind !== 'expense' ||
      tx.adjustment ||
      !isMarkedUnnecessary(tx) ||
      isApartTx(tx, lookup)
    )
      continue
    paise += tx.amount
    count += 1
    const name = (tx.categoryId && lookup.get(tx.categoryId)?.name) || notLoggedName(categories)
    by.set(name, (by.get(name) ?? 0) + tx.amount)
  }
  const byCategory = [...by.entries()]
    .map(([name, p]) => ({ name, paise: p }))
    .sort((a, b) => b.paise - a.paise)
    .slice(0, 3)
  return { paise, count, byCategory }
}

/** Categories over their monthly plan, from the rows "Where the rest went" works out. */
export function overPlanOf(rest: RestRow[]): { count: number; names: string[] } {
  const names = rest.filter((r) => r.over).map((r) => r.name)
  return { count: names.length, names }
}

// --- Where the rest went ----------------------------------------------------

export interface RestRow {
  categoryId: string | null
  name: string
  spent: number
  /** 0 = no plan. */
  plan: number
  over: boolean
}

/** Every other expense category (not Every month, not tracked apart) with spend that month, biggest first. */
export function whereTheRestWent(
  txs: Tx[],
  categories: Category[],
  budgetRows: BudgetMonth[],
  year: number,
  monthIndex: number,
): RestRow[] {
  const key = monthKey(year, monthIndex)
  const skip = new Set(
    [...everyMonthCategories(categories), ...categories.filter((c) => c.apart)].map((c) => c.id),
  )
  const byCat = new Map<string | null, number>()
  for (const tx of txs) {
    const delta = spendDelta(tx)
    if (!inMonth(tx, key) || delta === 0) continue
    const cat = tx.categoryId ?? null
    if (cat != null && skip.has(cat)) continue
    byCat.set(cat, (byCat.get(cat) ?? 0) + delta)
  }
  const lookup = byId(categories)
  const rows: RestRow[] = []
  for (const [categoryId, spent] of byCat) {
    if (spent === 0) continue
    const cat = categoryId == null ? undefined : lookup.get(categoryId)
    if (categoryId != null && (!cat || cat.kind === 'income')) continue
    const plan = cat
      ? planForMonth(cat as Category & { id: string }, year, monthIndex, budgetRows)
      : 0
    rows.push({
      categoryId,
      name: cat?.name ?? notLoggedName(categories),
      spent,
      plan,
      over: plan > 0 && spent > plan,
    })
  }
  return rows.sort((a, b) => b.spent - a.spent)
}

// --- Cards and debt ---------------------------------------------------------

export interface CardRow {
  id: string
  name: string
  /** Balance as owed; negative = in credit. */
  owed: number
  inCredit: boolean
  limit: number | null
  dueDate: string | null
}
export interface LoanRow {
  id: string
  name: string
  left: number
  emi: number | null
}
export interface CardsAndDebt {
  cards: CardRow[]
  loans: LoanRow[]
  totalOwed: number
}

function nextDueDate(dueDay: number | null | undefined, today: string): string | null {
  if (!dueDay) return null
  const [y, m] = today.split('-').map(Number) as [number, number]
  const at = (yy: number, mm: number) => {
    const t = new Date(yy, mm, 1)
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()
    return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(Math.min(dueDay, last))}`
  }
  const thisMonth = at(y, m - 1)
  return thisMonth >= today ? thisMonth : at(y, m)
}

export function cardsAndDebt(
  accounts: Account[],
  txs: Tx[],
  settings: Pick<AppSettings, 'loans'> | undefined,
  today: string,
): CardsAndDebt {
  const cards: CardRow[] = accounts
    .filter((a) => a.type === 'credit_card' && a.id != null && !a.archivedAt)
    .map((a) => ({
      id: a.id as string,
      name: a.name,
      owed: a.balance,
      inCredit: a.balance < 0,
      limit: a.creditLimit,
      dueDate: nextDueDate(a.dueDayOfMonth, today),
    }))
  const loans: LoanRow[] = (settings?.loans ?? []).map((loan) => ({
    id: loan.id,
    name: loan.name,
    left: loanLeft(loan, txs),
    emi: loan.emiPaise ?? null,
  }))
  const totalOwed =
    cards.reduce((s, c) => s + Math.max(0, c.owed), 0) + loans.reduce((s, l) => s + l.left, 0)
  return { cards, loans, totalOwed }
}

// --- Accounts total ---------------------------------------------------------

export function accountsTotal(accounts: Account[]): { total: number; accounts: Account[] } {
  const list = accounts.filter((a) => (a.type === 'cash' || a.type === 'bank') && !a.archivedAt)
  return { total: list.reduce((s, a) => s + a.balance, 0), accounts: list }
}

// --- Worth knowing ----------------------------------------------------------

export interface Note {
  tone: 'warn' | 'info'
  text: string
}

export function worthKnowing(
  txs: Tx[],
  categories: Category[],
  budgetRows: BudgetMonth[],
  year: number,
  monthIndex: number,
  _today?: string,
): Note[] {
  const notes: Note[] = []
  const key = monthKey(year, monthIndex)
  const lookup = byId(categories)

  // (a) every-month items that were not logged
  const em = everyMonth(txs, categories, year, monthIndex)
  for (const row of em.rows) {
    if (!row.months[2]!.notLogged) continue
    const [a, b] = row.months as [EveryMonthCell, EveryMonthCell]
    const name = row.label ?? row.categoryName
    const same = a.total === b.total
    const amounts = same
      ? `${formatWholeINR(a.total)} in ${monthName(a.key)} and ${monthName(b.key)}`
      : `${formatWholeINR(a.total)} in ${monthName(a.key)}, ${formatWholeINR(b.total)} in ${monthName(b.key)}`
    notes.push({ tone: 'warn', text: `${name} · ${amounts} · not logged in ${monthName(key)}` })
  }

  // month spend by category and the biggest single entry in each
  const spend = new Map<string | null, { total: number; count: number; top?: Tx }>()
  for (const tx of txs) {
    const delta = spendDelta(tx)
    if (!inMonth(tx, key) || delta === 0) continue
    const cat = tx.categoryId ?? null
    if (cat != null && lookup.get(cat)?.apart) continue
    const row = spend.get(cat) ?? { total: 0, count: 0 }
    row.total += delta
    if (tx.kind === 'expense') {
      row.count += 1
      if (!row.top || tx.amount > row.top.amount) row.top = tx
    }
    spend.set(cat, row)
  }
  const lostName = notLoggedName(categories)
  const nameOf = (cat: string | null) =>
    cat == null ? lostName : (lookup.get(cat)?.name ?? lostName)
  const isLost = (cat: string | null) =>
    cat == null || /^(untracked|not logged)$/i.test(lookup.get(cat)?.name ?? '')

  // (b) one buy dominating its category
  const dominant = [...spend.entries()]
    .filter(
      ([cat, r]) =>
        cat != null &&
        !isLost(cat) &&
        r.top &&
        r.top.amount > 500_000 &&
        r.top.amount * 2 > r.total,
    )
    .sort((x, y) => y[1].top!.amount - x[1].top!.amount)
  for (const [cat, r] of dominant) {
    const what = (r.top!.note || '').trim()
    notes.push({
      tone: 'info',
      text: `${nameOf(cat)} was ${formatWholeINR(r.total)}, mostly one buy${what ? `: ${what}` : ''}`,
    })
  }

  // (c) over plan, biggest overspend first
  const over = whereTheRestWent(txs, categories, budgetRows, year, monthIndex)
    .filter((r) => r.over)
    .sort((x, y) => y.spent - y.plan - (x.spent - x.plan))
  for (const r of over) {
    const count = spend.get(r.categoryId)?.count ?? 0
    const times = Math.round((r.spent / r.plan) * 10) / 10
    notes.push({
      tone: 'warn',
      text: `${r.name}: ${count} ${count === 1 ? 'entry' : 'entries'}, ${formatWholeINR(r.spent)} — ${times}× your ${formatWholeINR(r.plan)} plan`,
    })
  }

  // (d) untracked share
  const header = monthHeader(txs, lookup, year, monthIndex)
  const hasNotLogged = categories.some((c) => isNamed(c, 'not logged'))
  let untracked = 0
  for (const [cat, r] of spend) if (isLost(cat)) untracked += r.total
  if (header.spent > 0 && untracked * 10 > header.spent) {
    const pct = Math.round((untracked / header.spent) * 100)
    notes.push({
      tone: 'info',
      text: `${formatWholeINR(untracked)} (${pct}%) of ${FULL_MONTHS[new Date(year, monthIndex, 1).getMonth()]}'s spending is ${hasNotLogged ? 'not logged' : 'untracked'}`,
    })
  }
  return notes.slice(0, 3)
}
