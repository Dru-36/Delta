/**
 * Balances overview
 * -----------------
 * Pure rules behind the balances card and the "Left" card at the top of Money.
 * No database; everything is integer paise. It reuses moneyOverview's
 * accountsTotal, cardsAndDebt and everyMonth, and the capture balance checks.
 */

import { isEarnings } from '../ledger'
import type { BalanceCheck } from '../capture/balanceCheck'
import type { Account, AppSettings, BalanceTally, Category, Transaction } from '../types'
import {
  accountsTotal,
  byId,
  cardsAndDebt,
  everyMonth,
  monthKey,
  type CardRow,
} from './moneyOverview'

export type PeriodView = 'month' | 'year'

/** Gaps under a rupee are rounding, not missing money. */
export const MATCH_TOLERANCE = 100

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
const DAY_MS = 86_400_000

// --- Dates ------------------------------------------------------------------

function parts(today: string) {
  const [year, month, day] = today.split('-').map(Number)
  return { year: year!, monthIndex: month! - 1, day: day! }
}

/** Last day of the current month, ISO. */
export function monthEnd(today: string): string {
  const { year, monthIndex } = parts(today)
  const last = new Date(year, monthIndex + 1, 0).getDate()
  return `${monthKey(year, monthIndex)}-${String(last).padStart(2, '0')}`
}

/** 31 Mar of the current Indian financial year (Apr to Dec: next year's; Jan to Mar: this year's). */
export function financialYearEnd(today: string): string {
  const { year, monthIndex } = parts(today)
  return `${monthIndex >= 3 ? year + 1 : year}-03-31`
}

/** Whole months after the current one up to and including March (Dec: Jan, Feb, Mar = 3). */
export function monthsToMarch(today: string): number {
  const { monthIndex } = parts(today)
  return monthIndex >= 3 ? 11 - monthIndex + 3 : 2 - monthIndex
}

/** Days from today to `end`, counting both. */
export function daysLeft(today: string, end: string): number {
  const a = parts(today)
  const b = parts(end)
  const diff = Date.UTC(b.year, b.monthIndex, b.day) - Date.UTC(a.year, a.monthIndex, a.day)
  return Math.max(0, Math.round(diff / DAY_MS) + 1)
}

// --- Bank accounts ----------------------------------------------------------

export interface BankRow {
  id: string
  name: string
  balance: number
  /** Date of the newest entry touching the account (as account or counterpart), or null. */
  lastEntry: string | null
}

export interface BankOverview {
  total: number
  rows: BankRow[]
}

export function bankOverview(accounts: Account[], txs: Transaction[]): BankOverview {
  const held = accountsTotal(accounts)
  const last = new Map<string, string>()
  for (const tx of txs) {
    for (const id of [tx.accountId, tx.counterpartAccountId]) {
      if (id && tx.date > (last.get(id) ?? '')) last.set(id, tx.date)
    }
  }
  const rows = held.accounts
    .filter((a) => a.id != null)
    .map((a) => ({
      id: a.id as string,
      name: a.name,
      balance: a.balance,
      lastEntry: last.get(a.id as string) ?? null,
    }))
  return { total: held.total, rows }
}

// --- Card bills -------------------------------------------------------------

export interface CardBill {
  id: string
  name: string
  owed: number
  dueDate: string | null
}

export interface CardBills {
  /** What every card owes now: the KPI. */
  totalOwed: number
  /** The cards that count against the period. */
  inPeriod: CardBill[]
  inPeriodTotal: number
}

export function cardBills(cards: CardRow[], view: PeriodView, today: string): CardBills {
  const owing = cards.filter((c) => c.owed > 0)
  const end = monthEnd(today)
  const counted =
    view === 'year' ? owing : owing.filter((c) => c.dueDate != null && c.dueDate <= end)
  const toBill = (c: CardRow): CardBill => ({
    id: c.id,
    name: c.name,
    owed: c.owed,
    dueDate: c.dueDate,
  })
  return {
    totalOwed: owing.reduce((s, c) => s + c.owed, 0),
    inPeriod: counted.map(toBill),
    inPeriodTotal: counted.reduce((s, c) => s + c.owed, 0),
  }
}

// --- Fixed costs still to come ----------------------------------------------

export interface FixedItem {
  key: string
  /** Label, or the category name for unlabelled spend. */
  name: string
  /** What is still to come in the period. */
  amount: number
  typical: number
  /** Already logged this month. */
  logged: number
  /** Whole months after this one that are counted (Year view). */
  extraMonths: number
}

const rowKey = (categoryId: string, label: string | null) =>
  `${categoryId}|${label?.toLowerCase() ?? ''}`

export function fixedStillToCome(
  txs: Transaction[],
  categories: Category[],
  today: string,
  view: PeriodView,
): FixedItem[] {
  const { year, monthIndex } = parts(today)
  const before = everyMonth(txs, categories, year, monthIndex - 1)
  const now = everyMonth(txs, categories, year, monthIndex)
  const loggedNow = new Map(
    now.rows.map((r) => [rowKey(r.categoryId, r.label), r.months[2]!.total]),
  )
  const extraMonths = view === 'year' ? monthsToMarch(today) : 0
  const items: FixedItem[] = []
  for (const row of before.rows) {
    const spent = row.months.map((m) => m.total).filter((t) => t > 0)
    if (spent.length < 2) continue
    const typical = Math.round(spent.reduce((s, t) => s + t, 0) / spent.length)
    const key = rowKey(row.categoryId, row.label)
    const logged = loggedNow.get(key) ?? 0
    const amount = Math.max(0, typical - logged) + typical * extraMonths
    if (amount <= 0) continue
    items.push({ key, name: row.label ?? row.categoryName, amount, typical, logged, extraMonths })
  }
  return items.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
}

// --- Expected earnings (Year view) ------------------------------------------

export interface ExpectedEarnings {
  /** Average of the last 3 complete months. */
  monthlyAverage: number
  earnedThisMonth: number
  /** Still expected this month. */
  thisMonth: number
  monthsAfter: number
  /** thisMonth plus the average for each month to March. */
  total: number
}

export function expectedEarnings(
  txs: Transaction[],
  categories: Category[],
  today: string,
): ExpectedEarnings {
  const { year, monthIndex } = parts(today)
  const lookup = byId(categories)
  const prior = [1, 2, 3].map((d) => monthKey(year, monthIndex - d))
  const current = monthKey(year, monthIndex)
  let priorTotal = 0
  let earnedThisMonth = 0
  for (const tx of txs) {
    if (!isEarnings(tx, lookup)) continue
    const key = tx.date.slice(0, 7)
    if (key === current) earnedThisMonth += tx.amount
    else if (prior.includes(key)) priorTotal += tx.amount
  }
  const monthlyAverage = Math.round(priorTotal / 3)
  const monthsAfter = monthsToMarch(today)
  const thisMonth = Math.max(0, monthlyAverage - earnedThisMonth)
  return {
    monthlyAverage,
    earnedThisMonth,
    thisMonth,
    monthsAfter,
    total: thisMonth + monthlyAverage * monthsAfter,
  }
}

// --- Left to spend ----------------------------------------------------------

export interface LeftToSpend {
  view: PeriodView
  bankTotal: number
  cards: CardBill[]
  cardsTotal: number
  fixed: FixedItem[]
  fixedTotal: number
  /** Year view only. */
  earnings: ExpectedEarnings | null
  left: number
  endDate: string
  /** "December" or "31 Mar". */
  periodName: string
  daysLeft: number
  /** Paise a day, 0 when nothing is left. */
  perDay: number
}

export function leftToSpend(
  view: PeriodView,
  accounts: Account[],
  txs: Transaction[],
  categories: Category[],
  settings: Pick<AppSettings, 'loans'> | undefined,
  today: string,
): LeftToSpend {
  const bank = accountsTotal(accounts).total
  const bills = cardBills(cardsAndDebt(accounts, txs, settings, today).cards, view, today)
  const fixed = fixedStillToCome(txs, categories, today, view)
  const fixedTotal = fixed.reduce((s, f) => s + f.amount, 0)
  const earnings = view === 'year' ? expectedEarnings(txs, categories, today) : null
  const left = bank - bills.inPeriodTotal - fixedTotal + (earnings?.total ?? 0)
  const endDate = view === 'year' ? financialYearEnd(today) : monthEnd(today)
  const days = daysLeft(today, endDate)
  return {
    view,
    bankTotal: bank,
    cards: bills.inPeriod,
    cardsTotal: bills.inPeriodTotal,
    fixed,
    fixedTotal,
    earnings,
    left,
    endDate,
    periodName: view === 'year' ? '31 Mar' : FULL_MONTHS[parts(today).monthIndex]!,
    daysLeft: days,
    perDay: left > 0 && days > 0 ? Math.round(left / days) : 0,
  }
}

// --- Bank check status ------------------------------------------------------

export type BankStatus =
  | { kind: 'match'; source: 'sms' | 'tally'; at: string; bankPaise: number }
  /** gapPaise = Arc - bank: positive = spending not logged, negative = money in not logged. */
  | { kind: 'gap'; source: 'sms' | 'tally'; at: string; bankPaise: number; gapPaise: number }
  | { kind: 'stale_tally'; at: string }
  | { kind: 'none' }

function judge(
  source: 'sms' | 'tally',
  at: string,
  bankPaise: number,
  gapPaise: number,
): BankStatus {
  return Math.abs(gapPaise) < MATCH_TOLERANCE
    ? { kind: 'match', source, at, bankPaise }
    : { kind: 'gap', source, at, bankPaise, gapPaise }
}

/** The newest of the bank's SMS balance and a saved tally decides. */
export function bankStatus(
  account: Pick<BankRow, 'id' | 'balance'>,
  checks: BalanceCheck[],
  tallies: Record<string, BalanceTally> | undefined,
): BankStatus {
  const check = checks.find((c) => c.accountId === account.id && c.kind === 'bank')
  const tally = tallies?.[account.id]
  if (tally && (check == null || Date.parse(tally.at) >= Date.parse(check.asOf))) {
    if (tally.arcPaise !== account.balance) return { kind: 'stale_tally', at: tally.at }
    return judge('tally', tally.at, tally.bankPaise, tally.arcPaise - tally.bankPaise)
  }
  if (check) return judge('sms', check.asOf, check.bankFigure, check.difference)
  return { kind: 'none' }
}

/** The live result while typing a tally: Arc's balance against what the bank app says. */
export function tallyResult(
  arcPaise: number,
  bankPaise: number,
): { kind: 'match' } | { kind: 'gap'; gapPaise: number } {
  const gapPaise = arcPaise - bankPaise
  return Math.abs(gapPaise) < MATCH_TOLERANCE ? { kind: 'match' } : { kind: 'gap', gapPaise }
}

/** "1,584" or "₹1,584.50" to paise; null when it is not a number. */
export function parseTallyInput(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null
  return Math.round(Number(clean) * 100)
}

/** The tallies with one account's replaced. */
export function withTally(
  tallies: Record<string, BalanceTally> | undefined,
  accountId: string,
  tally: BalanceTally,
): Record<string, BalanceTally> {
  return { ...(tallies ?? {}), [accountId]: tally }
}
