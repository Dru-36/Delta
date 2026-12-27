/**
 * Insights calculations
 * ---------------------
 * These functions turn raw transactions into monthly answers like:
 * "Where did most of my money go?" and "Am I over budget?"
 *
 * Keeping math here (not in the chart components) makes it easier to test
 * and reuse on the Today page or a future mobile screen.
 */

import type { Account, BudgetMonth, Category, Transaction } from '../types'
import { categoryGroupOf, isEarnings, planForMonth, spendDelta } from '../ledger'
import { daysInMonth, monthDateRange } from '../../../shared/lib/money'
import { UNCATEGORIZED_COLOR } from '../../../shared/lib/palette'

/** One slice of the "spend by category" chart. */
export interface CategorySpendSlice {
  categoryId: string | null
  name: string
  color: string
  spent: number
  budget: number
}

/** Summary numbers for the Insights header. */
export interface MonthInsightSummary {
  /** Spent = expenses minus money back, balance fixes left out. */
  totalExpense: number
  /** Earnings only (salary etc.); reimbursements and balance fixes are not income. */
  totalIncome: number
  /** Income that is not earnings (reimbursement-type categories). */
  nonEarningsIncome: number
  /** Spend in commitments-group "Invest…" categories (see setAsideOf). */
  setAside: number
  /** Total plan excluding commitments: the base of the daily line. */
  lineBudget: number
  creditCardExpense: number
  normalExpense: number
  totalBudget: number
  daysElapsed: number
  daysInMonth: number
}

/**
 * Builds a map for quick account lookup by id (avoids searching the array every time).
 */
export function indexAccounts(accounts: Account[]): Map<string, Account> {
  const map = new Map<string, Account>()
  for (const account of accounts) {
    if (account.id != null) map.set(account.id, account)
  }
  return map
}

/**
 * Builds a map for quick category lookup by id.
 */
export function indexCategories(categories: Category[]): Map<string, Category> {
  const map = new Map<string, Category>()
  for (const category of categories) {
    if (category.id != null) map.set(category.id, category)
  }
  return map
}

/**
 * Money "set aside" rather than lost: spend in expense categories of the
 * commitments group whose name includes "invest" (case-insensitive). This is a
 * naming heuristic: there is no explicit "investment" flag on categories.
 */
export function setAsideOf(tx: Transaction, categoriesById: Map<string, Category>): number {
  const category = tx.categoryId == null ? undefined : categoriesById.get(tx.categoryId)
  if (!category || category.kind === 'income') return 0
  if (categoryGroupOf(category.id, categoriesById) !== 'commitments') return 0
  return /invest/i.test(category.name) ? spendDelta(tx) : 0
}

/**
 * Share of earnings kept, in percent: (earnings - spent + setAside) / earnings.
 * Money set aside (investing) counts as kept, not as spending. Null with no earnings.
 */
export function savingsRate(earnings: number, spent: number, setAside: number): number | null {
  if (earnings <= 0) return null
  return ((earnings - spent + setAside) / earnings) * 100
}

/** Spend per category id for these entries (uncategorized under null), via spendDelta. */
export function spentByCategory(transactions: Transaction[]): Map<string | null, number> {
  const map = new Map<string | null, number>()
  for (const tx of transactions) {
    const delta = spendDelta(tx)
    if (delta === 0) continue
    map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + delta)
  }
  return map
}

/**
 * Calculates high-level totals for a month, splitting credit card vs normal spend.
 * `prevSpent` (last month's spend per category id) lets rollover categories carry unspent plan.
 */
export function summarizeMonth(
  transactions: Transaction[],
  accountsById: Map<string, Account>,
  categories: Category[],
  year: number,
  monthIndex: number,
  budgetRows: BudgetMonth[],
  today: Date = new Date(),
  prevSpent?: Map<string | null, number>,
): MonthInsightSummary {
  const byId = indexCategories(categories)
  let totalExpense = 0
  let totalIncome = 0
  let nonEarningsIncome = 0
  let setAside = 0
  let creditCardExpense = 0
  let normalExpense = 0

  for (const tx of transactions) {
    if (tx.kind === 'income' && !tx.adjustment) {
      if (isEarnings(tx, byId)) totalIncome += tx.amount
      else nonEarningsIncome += tx.amount
      continue
    }
    // Spending = expenses less money back. Card payments and transfers are not spending.
    const delta = spendDelta(tx)
    if (delta === 0) continue

    totalExpense += delta
    setAside += setAsideOf(tx, byId)
    const account = accountsById.get(tx.accountId)
    if (account?.type === 'credit_card') {
      creditCardExpense += delta
    } else {
      normalExpense += delta
    }
  }

  let totalBudget = 0
  let lineBudget = 0
  for (const category of categories) {
    if (category.id == null) continue
    const plan = planForMonth(category, year, monthIndex, budgetRows, {
      prevMonthSpent: prevSpent ? (prevSpent.get(category.id) ?? 0) : undefined,
    })
    totalBudget += plan
    if (categoryGroupOf(category.id, byId) !== 'commitments') lineBudget += plan
  }
  const dim = daysInMonth(year, monthIndex)

  // Days elapsed in this month (capped if viewing a past/future month).
  let daysElapsed = dim
  if (today.getFullYear() === year && today.getMonth() === monthIndex) {
    daysElapsed = today.getDate()
  } else if (today < new Date(year, monthIndex, 1)) {
    daysElapsed = 0
  }

  return {
    totalExpense,
    totalIncome,
    nonEarningsIncome,
    setAside,
    lineBudget,
    creditCardExpense,
    normalExpense,
    totalBudget,
    daysElapsed,
    daysInMonth: dim,
  }
}

/**
 * Groups expense totals by category for charts and "top spending" lists.
 */
export function spendByCategory(
  transactions: Transaction[],
  categories: Category[],
  year: number,
  monthIndex: number,
  budgetRows: BudgetMonth[],
  prevSpent?: Map<string | null, number>,
): CategorySpendSlice[] {
  // Map of categoryId -> net spend (expenses less money back) for this month.
  const spentMap = spentByCategory(transactions)

  const slices: CategorySpendSlice[] = categories
    .filter((category) => category.kind !== 'income')
    .map((category) => {
      const id = category.id ?? null
      return {
        categoryId: id,
        name: category.name,
        color: category.color,
        // Look up spend for this category id; default to 0 if nothing spent yet.
        spent: id == null ? 0 : (spentMap.get(id) ?? 0),
        budget:
          id == null
            ? 0
            : planForMonth(category, year, monthIndex, budgetRows, {
                prevMonthSpent: prevSpent ? (prevSpent.get(id) ?? 0) : undefined,
              }),
      }
    })

  // Include uncategorized spend if any exists.
  const uncategorized = spentMap.get(null) ?? 0
  if (uncategorized !== 0) {
    slices.push({
      categoryId: null,
      name: 'Uncategorized',
      color: UNCATEGORIZED_COLOR,
      spent: uncategorized,
      budget: 0,
    })
  }

  // Biggest spenders first — answers "where is most money going?"
  return slices.sort((a, b) => b.spent - a.spent)
}

/**
 * Convenience: ISO start/end for the month currently being inspected.
 */
export function rangeForMonth(year: number, monthIndex: number) {
  return monthDateRange(year, monthIndex)
}

/** One day of spending for trend charts on the monthly dashboard. */
export interface DailySpendPoint {
  /** Day number in the month (1–31). */
  day: number
  /** YYYY-MM-DD for tooltips. */
  date: string
  /** Total expenses that day. */
  spent: number
}

/**
 * Builds a day-by-day expense series for a month (including zero-spend days).
 * Used by the Dashboard spend-trend chart.
 */
export function dailySpendSeries(
  transactions: Transaction[],
  year: number,
  monthIndex: number,
): DailySpendPoint[] {
  const dim = daysInMonth(year, monthIndex)
  // Bucket spend by calendar day number.
  const byDay = new Map<number, number>()

  for (const tx of transactions) {
    const delta = spendDelta(tx)
    if (delta === 0) continue
    // date is YYYY-MM-DD — take the day portion.
    const day = Number(tx.date.slice(8, 10))
    if (!Number.isFinite(day)) continue
    byDay.set(day, (byDay.get(day) ?? 0) + delta)
  }

  const points: DailySpendPoint[] = []
  for (let day = 1; day <= dim; day++) {
    const month = String(monthIndex + 1).padStart(2, '0')
    const dayStr = String(day).padStart(2, '0')
    points.push({
      day,
      date: `${year}-${month}-${dayStr}`,
      spent: byDay.get(day) ?? 0,
    })
  }
  return points
}
