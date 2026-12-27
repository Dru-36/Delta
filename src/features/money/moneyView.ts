/**
 * What the Money screens show, worked out from the ledger (pure, tested): the month card (left to
 * spend, pace, per day, income, saved), budgets with their warn state, account lines and net worth,
 * recent entries, the Today card and the "Spotted" cross-insight. Money is integer paise.
 */
import type { IconName } from '../../components/Icon'
import { addDays, daysBetween } from '../../domain/dates'
import { daysInMonth, formatWholeINR } from '../../life/shared/lib/money'
import {
  countsOnDailyLine,
  netPosition,
  planForMonth,
  spendDelta,
} from '../../life/features/finance/ledger'
import { byId, monthHeader, worthKnowing } from '../../life/features/finance/insights/moneyOverview'
import { isMarkedUnnecessary } from '../../life/features/finance/labels'
import { todayLine } from '../../life/features/finance/insights/todayLine'
import type { Account, BudgetMonth, Category, Transaction } from '../../life/features/finance/types'
import { entryIcon } from './categoryIcon'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FULL = [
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
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export interface Ledger {
  accounts: Account[]
  categories: Category[]
  budgetRows: BudgetMonth[]
  transactions: Transaction[]
}

const parts = (today: string) => {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number]
  return { year: y, monthIndex: m - 1, date: d }
}
const monthPrefix = (year: number, monthIndex: number) =>
  `${year}-${String(monthIndex + 1).padStart(2, '0')}`

/** "−₹340", "+₹1,299", "₹0". */
export const signedINR = (paise: number): string =>
  paise < 0 ? `−${formatWholeINR(-paise)}` : formatWholeINR(paise)

export const shortMonth = (today: string) => MONTHS[parts(today).monthIndex]!
export const fullMonth = (today: string) => `${FULL[parts(today).monthIndex]} ${parts(today).year}`

/** "4 Jan". */
export const dayMonth = (iso: string) =>
  `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`

/** Expense categories that count as spending (not income, not tracked apart). */
const spendCategories = (categories: Category[]) =>
  categories.filter((c) => c.id != null && c.kind !== 'income' && !c.apart)

/** Each spending category's spend in a month (expenses less money back, no balance fixes). */
function spentByCategory(txs: Transaction[], prefix: string): Map<string | null, number> {
  const map = new Map<string | null, number>()
  for (const tx of txs) {
    if (!tx.date.startsWith(prefix)) continue
    const delta = spendDelta(tx)
    if (delta === 0) continue
    map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + delta)
  }
  return map
}

/** A category's plan this month, with rollover from last month's leftover. */
function planOf(c: Category, ledger: Ledger, year: number, monthIndex: number): number {
  const prev = new Date(year, monthIndex - 1, 1)
  const prevSpent = c.rollover
    ? (spentByCategory(ledger.transactions, monthPrefix(prev.getFullYear(), prev.getMonth())).get(
        c.id!,
      ) ?? 0)
    : undefined
  return planForMonth(c, year, monthIndex, ledger.budgetRows, { prevMonthSpent: prevSpent })
}

export type PaceTone = 'good' | 'even' | 'warn' | 'over'
export interface Pace {
  word: string
  tone: PaceTone
}

/** How spending sits against the share of the month gone. */
export function paceOf(usedPct: number, monthPct: number, over: boolean): Pace {
  if (over) return { word: 'over budget', tone: 'over' }
  const gap = usedPct - monthPct
  if (gap > 15) return { word: 'well ahead of pace', tone: 'warn' }
  if (gap > 5) return { word: 'a little ahead of pace', tone: 'warn' }
  if (gap < -5) return { word: 'under pace', tone: 'good' }
  return { word: 'on pace', tone: 'even' }
}

export interface MonthCard {
  plan: number
  spent: number
  left: number
  over: number
  /** 0–100, spend against plan. */
  usedPct: number
  /** 0–100, days gone including today. */
  monthPct: number
  pace: Pace
  /** Today's spend line: the month left before today spread over the days left (or the planned line). */
  perDay: number
  income: number
  saved: number
}

/** The Money tab's "Left to spend this month" card. */
export function monthCard(ledger: Ledger, today: string, plannedLine?: number | null): MonthCard {
  const { year, monthIndex, date } = parts(today)
  const prefix = monthPrefix(year, monthIndex)
  const plan = spendCategories(ledger.categories).reduce(
    (sum, c) => sum + planOf(c, ledger, year, monthIndex),
    0,
  )
  const header = monthHeader(ledger.transactions, byId(ledger.categories), year, monthIndex)
  const spent = header.spent
  const usedPct = plan > 0 ? Math.min(100, (spent / plan) * 100) : spent > 0 ? 100 : 0
  const monthPct = (date / daysInMonth(year, monthIndex)) * 100
  const line = todayLine({
    today,
    categories: ledger.categories,
    budgetRows: ledger.budgetRows,
    monthTransactions: ledger.transactions.filter((t) => t.date.startsWith(prefix)),
    plannedLinePaise: plannedLine ?? null,
  })
  return {
    plan,
    spent,
    left: Math.max(0, plan - spent),
    over: Math.max(0, spent - plan),
    usedPct,
    monthPct,
    pace: paceOf(usedPct, monthPct, plan > 0 && spent > plan),
    perDay: line.linePaise,
    income: header.earned,
    saved: header.saved,
  }
}

export interface BudgetRow {
  id: string
  name: string
  color: string
  plan: number
  spent: number
  /** 0–100 of the plan used. */
  pct: number
  /** Over the plan. */
  over: boolean
  /** 80 % or more used, not over yet. */
  warn: boolean
  /** "₹3,400 left", "₹200 over", "No plan · ₹500 spent". */
  text: string
}

/** Each spending category this month, biggest plan first. */
export function budgetList(ledger: Ledger, today: string): BudgetRow[] {
  const { year, monthIndex } = parts(today)
  const spent = spentByCategory(ledger.transactions, monthPrefix(year, monthIndex))
  return spendCategories(ledger.categories)
    .map((c) => {
      const plan = planOf(c, ledger, year, monthIndex)
      const s = spent.get(c.id!) ?? 0
      const pct = plan > 0 ? Math.min(100, (s / plan) * 100) : s > 0 ? 100 : 0
      const over = plan > 0 ? s > plan : false
      return {
        id: c.id!,
        name: c.name,
        color: c.color,
        plan,
        spent: s,
        pct,
        over,
        warn: !over && plan > 0 && pct >= 80,
        text:
          plan === 0
            ? s > 0
              ? `No plan · ${formatWholeINR(s)} spent`
              : 'No plan'
            : over
              ? `${formatWholeINR(s - plan)} over`
              : `${formatWholeINR(plan - s)} left`,
      }
    })
    .sort((a, b) => b.plan - a.plan || a.name.localeCompare(b.name))
}

export const ACCOUNT_TYPE_LABEL: Record<Account['type'], string> = {
  cash: 'Cash',
  bank: 'Bank',
  credit_card: 'Credit card',
  receivable: 'Owed to me',
}

/** The day a card bill is next due, from its due day. */
function nextDue(dueDay: number, today: string): string {
  const { year, monthIndex, date } = parts(today)
  const at = (y: number, m: number) => {
    const d = new Date(y, m, 1)
    const day = Math.min(dueDay, daysInMonth(d.getFullYear(), d.getMonth()))
    return `${monthPrefix(d.getFullYear(), d.getMonth())}-${String(day).padStart(2, '0')}`
  }
  return date <= Math.min(dueDay, daysInMonth(year, monthIndex))
    ? at(year, monthIndex)
    : at(year, monthIndex + 1)
}

export interface AccountLine {
  id: string
  name: string
  kind: string
  /** Signed for net worth: a card's dues are negative. */
  value: number
  negative: boolean
}

export function accountLine(a: Account, today: string): AccountLine {
  const card = a.type === 'credit_card'
  let kind = ACCOUNT_TYPE_LABEL[a.type]
  if (card && a.dueDayOfMonth) kind += ` · due ${dayMonth(nextDue(a.dueDayOfMonth, today))}`
  if (a.type === 'receivable' && a.dueBack) kind += ` · back by ${dayMonth(a.dueBack)}`
  const value = card ? -a.balance : a.balance
  return { id: a.id!, name: a.name, kind, value, negative: value < 0 }
}

export const netWorth = (accounts: Account[]): number => netPosition(accounts).net

export interface RecentRow {
  id: string
  /** "13:10" today; a weekday before. */
  when: string
  what: string
  sub: string
  /** The category's icon, or the kind of move it is. */
  icon: IconName
  amount: string
  tone: 'out' | 'in' | 'move'
  /** A payment that can be marked avoidable: whether it is. Null for anything else. */
  avoidable: boolean | null
}

export const KIND_LABEL: Record<Transaction['kind'], string> = {
  expense: 'Spent',
  income: 'Money in',
  payment: 'Card payment',
  transfer: 'Transfer',
  refund: 'Money back',
}

/** One entry as a list row. */
export function entryRow(tx: Transaction, ledger: Ledger, today: string): RecentRow {
  const accounts = new Map(ledger.accounts.map((a) => [a.id, a]))
  const categories = byId(ledger.categories)
  const cat = tx.categoryId ? categories.get(tx.categoryId)?.name : undefined
  const from = accounts.get(tx.accountId)?.name ?? 'Account gone'
  const to = tx.counterpartAccountId ? accounts.get(tx.counterpartAccountId)?.name : undefined
  const move = tx.kind === 'payment' || tx.kind === 'transfer'
  const sub = move
    ? `${KIND_LABEL[tx.kind]} · ${from} → ${to ?? '?'}`
    : [cat ?? (tx.kind === 'expense' ? 'No category' : KIND_LABEL[tx.kind]), from].join(' · ')
  const sign = move ? '' : spendDelta(tx) > 0 ? '−' : '+'
  const local = new Date(tx.createdAt)
  const when =
    tx.date === today
      ? `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`
      : daysBetween(tx.date, today) < 7
        ? WEEKDAYS[new Date(`${tx.date}T12:00:00`).getDay()]!
        : dayMonth(tx.date)
  return {
    id: tx.id!,
    when,
    what: tx.note || cat || KIND_LABEL[tx.kind],
    sub,
    icon: entryIcon(tx.kind, cat),
    amount: `${sign}${formatWholeINR(tx.amount)}`,
    tone: move ? 'move' : sign === '−' ? 'out' : 'in',
    avoidable: tx.kind === 'expense' && !tx.adjustment ? isMarkedUnnecessary(tx) : null,
  }
}

const newestFirst = (a: Transaction, b: Transaction) =>
  a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)

/** Today's and yesterday's entries, newest first. */
export function recentRows(ledger: Ledger, today: string, yesterday: string): RecentRow[] {
  return ledger.transactions
    .filter((t) => t.date === today || t.date === yesterday)
    .sort(newestFirst)
    .map((t) => entryRow(t, ledger, today))
}

/** All entries of a month, newest first, grouped by date. */
export function entriesByDate(
  ledger: Ledger,
  prefix: string,
  today: string,
): { date: string; rows: RecentRow[] }[] {
  const groups = new Map<string, RecentRow[]>()
  for (const tx of ledger.transactions.filter((t) => t.date.startsWith(prefix)).sort(newestFirst)) {
    const rows = groups.get(tx.date) ?? []
    rows.push(entryRow(tx, ledger, today))
    groups.set(tx.date, rows)
  }
  return [...groups.entries()].map(([date, rows]) => ({ date, rows }))
}

/** Money is set up when there is an account and something planned to spend against. */
export function moneySetUp(ledger: Pick<Ledger, 'accounts' | 'categories'>): boolean {
  return ledger.accounts.length > 0 && spendCategories(ledger.categories).length > 0
}

export interface TodayMoney {
  /** Today's line less today's spend. */
  safe: number
  spentToday: number
  overToday: number
  monthLeft: number
  monthOver: number
  /** Spent so far this month (what the month card counts). */
  monthSpent: number
  /** Day of the month, 1-based, and the month's length: a look can phrase the budget as a rate. */
  day: number
  daysInMonth: number
  usedPct: number
  monthPct: number
  pace: Pace
  monthName: string
}

/** The Today card, or null when money is not set up. */
export function todayMoney(
  ledger: Ledger,
  today: string,
  plannedLine?: number | null,
): TodayMoney | null {
  if (!moneySetUp(ledger)) return null
  const { year, monthIndex, date } = parts(today)
  const prefix = monthPrefix(year, monthIndex)
  const line = todayLine({
    today,
    categories: ledger.categories,
    budgetRows: ledger.budgetRows,
    monthTransactions: ledger.transactions.filter((t) => t.date.startsWith(prefix)),
    plannedLinePaise: plannedLine ?? null,
  })
  const month = monthCard(ledger, today, plannedLine)
  return {
    safe: line.leftPaise,
    spentToday: line.spentPaise,
    overToday: line.overPaise,
    monthLeft: month.left,
    monthOver: month.over,
    monthSpent: month.spent,
    day: date,
    daysInMonth: daysInMonth(year, monthIndex),
    usedPct: month.usedPct,
    monthPct: month.monthPct,
    pace: month.pace,
    monthName: shortMonth(today),
  }
}

/**
 * The "Spotted" line: this month's daily spend on days with a workout against days without (days
 * before today, at least three of each, a gap of a fifth or more). Else the first of Arc's
 * worth-knowing notes, else nothing.
 */
export function spotted(ledger: Ledger, today: string, trainingDates: Set<string>): string | null {
  const { year, monthIndex, date } = parts(today)
  const prefix = monthPrefix(year, monthIndex)
  const lookup = byId(ledger.categories)
  const byDay = new Map<string, number>()
  for (const tx of ledger.transactions) {
    if (!tx.date.startsWith(prefix) || tx.date >= today || !countsOnDailyLine(tx, lookup)) continue
    byDay.set(tx.date, (byDay.get(tx.date) ?? 0) + spendDelta(tx))
  }
  let trainSum = 0
  let trainDays = 0
  let restSum = 0
  let restDays = 0
  for (let d = 1; d < date; d++) {
    const iso = `${prefix}-${String(d).padStart(2, '0')}`
    if (trainingDates.has(iso)) {
      trainSum += byDay.get(iso) ?? 0
      trainDays += 1
    } else {
      restSum += byDay.get(iso) ?? 0
      restDays += 1
    }
  }
  if (trainDays >= 3 && restDays >= 3 && trainSum + restSum > 0) {
    const train = Math.round(trainSum / trainDays)
    const rest = Math.round(restSum / restDays)
    const hi = Math.max(train, rest)
    if (hi > 0 && Math.abs(train - rest) * 5 >= hi)
      return `On the ${restDays} days you didn't train this month, you spent ${formatWholeINR(rest)} a day. On training days, ${formatWholeINR(train)}.`
  }
  const note = worthKnowing(
    ledger.transactions,
    ledger.categories,
    ledger.budgetRows,
    year,
    monthIndex,
  )[0]
  return note?.text ?? null
}

/** A category's plan for the month, saying when it comes from a yearly figure. */
export const formatPlan = (c: Pick<Category, 'period'>, monthPlan: number): string =>
  c.period === 'year' ? `${formatWholeINR(monthPlan)} (yearly)` : formatWholeINR(monthPlan)

/* ---- The Money home's rings ---- */

/** 0–1: how much of a ring to fill. No plan fills it only when something was spent. */
export const ringFill = (spent: number, plan: number): number =>
  plan > 0 ? Math.min(1, Math.max(0, spent / plan)) : spent > 0 ? 1 : 0

/** Degrees clockwise from the top for today's place in its month (day over days in the month). */
export function tickAngle(today: string): number {
  const { year, monthIndex, date } = parts(today)
  return (date / daysInMonth(year, monthIndex)) * 360
}

export interface MonthRing {
  /** 0–1 of the ring filled: spent over planned. */
  fill: number
  over: boolean
  /** Today's tick, degrees clockwise from the top. */
  tick: number
  left: number
  overBy: number
  perDay: number
  /** Days left in the month, today included (the span the per-day line is spread over). */
  daysLeft: number
  income: number
  saved: number
}

/** The big month ring, from the month card (its left, per day, income and saved are used as they are). */
export function monthRing(card: MonthCard, today: string): MonthRing {
  const { year, monthIndex, date } = parts(today)
  return {
    fill: ringFill(card.spent, card.plan),
    over: card.over > 0,
    tick: tickAngle(today),
    left: card.left,
    overBy: card.over,
    perDay: card.perDay,
    daysLeft: daysInMonth(year, monthIndex) - date + 1,
    income: card.income,
    saved: card.saved,
  }
}

export interface CategoryRing {
  id: string
  name: string
  /** 0–1 of the ring filled. */
  fill: number
  /** Whole percent of the plan spent (can pass 100). */
  pct: number
  over: boolean
  /** "₹3,400 left" or "₹200 over". */
  text: string
}

/** A ring per category that has a plan this month, biggest plan first; the rest are named apart. */
export function categoryRings(
  ledger: Ledger,
  today: string,
): { rings: CategoryRing[]; unplanned: { id: string; name: string; spent: number }[] } {
  const rows = budgetList(ledger, today)
  return {
    rings: rows
      .filter((b) => b.plan > 0)
      .map((b) => ({
        id: b.id,
        name: b.name,
        fill: ringFill(b.spent, b.plan),
        pct: Math.round((b.spent / b.plan) * 100),
        over: b.over,
        text: b.text,
      })),
    unplanned: rows
      .filter((b) => b.plan === 0 && b.spent > 0)
      .map((b) => ({ id: b.id, name: b.name, spent: b.spent })),
  }
}

export interface DayGroup {
  date: string
  /** "Today", "Yesterday", else "4 Dec". */
  label: string
  /** What the day's entries net to as spending: "−₹340", "+₹500", or '' when only money moved. */
  total: string
  rows: RecentRow[]
}

/** The latest `limit` entries, newest first, grouped by day with each day's net spend. */
export function recentGroups(ledger: Ledger, today: string, limit = 8): DayGroup[] {
  const yesterday = addDays(today, -1)
  const groups = new Map<string, { rows: RecentRow[]; net: number; counted: boolean }>()
  for (const tx of [...ledger.transactions].sort(newestFirst).slice(0, limit)) {
    const g = groups.get(tx.date) ?? { rows: [], net: 0, counted: false }
    g.rows.push(entryRow(tx, ledger, today))
    const delta = spendDelta(tx)
    if (delta !== 0) {
      g.net += delta
      g.counted = true
    }
    groups.set(tx.date, g)
  }
  return [...groups.entries()].map(([date, g]) => ({
    date,
    label: date === today ? 'Today' : date === yesterday ? 'Yesterday' : dayMonth(date),
    total:
      g.counted && g.net !== 0 ? `${g.net > 0 ? '−' : '+'}${formatWholeINR(Math.abs(g.net))}` : '',
    rows: g.rows,
  }))
}
