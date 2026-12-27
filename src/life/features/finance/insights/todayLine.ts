/**
 * Left to spend today
 * -------------------
 * The Money band's figure. The line is the day's spend line: the one the
 * morning plan fixed, or else the month's budget left before today, spread
 * over the days left including today. Today's own spend
 * is then taken off it, so logging an expense moves the figure, not the line.
 */

import { safeToSpendToday } from '../../../data/dayRules'
import { spendDelta, countsOnDailyLine } from '../ledger'
import type { BudgetMonth, Category, Transaction } from '../types'

export interface TodayLine {
  linePaise: number
  spentPaise: number
  leftPaise: number
  overPaise: number
  /** Share of the line spent, 0–100. */
  usedPct: number
}

export function todayLine(args: {
  today: string
  categories: Category[]
  budgetRows: BudgetMonth[]
  /** This month's transactions (any kind). */
  monthTransactions: Transaction[]
  /** The line the day was planned with, when the day was planned. */
  plannedLinePaise?: number | null
}): TodayLine {
  const [year, month, date] = args.today.split('-').map(Number) as [number, number, number]
  const byId = new Map(args.categories.filter((c) => c.id != null).map((c) => [c.id as string, c]))
  // Daily-line spend: expenses less money back; commitments and balance fixes do not count.
  const onLine = args.monthTransactions.filter((tx) => countsOnDailyLine(tx, byId))
  const spentPaise = onLine
    .filter((tx) => tx.date === args.today)
    .reduce((sum, tx) => sum + spendDelta(tx), 0)
  const beforeToday = onLine
    .filter((tx) => tx.date < args.today)
    .reduce((sum, tx) => sum + spendDelta(tx), 0)
  const linePaise =
    args.plannedLinePaise ??
    safeToSpendToday({
      categories: args.categories,
      budgetRows: args.budgetRows,
      monthExpensesPaise: beforeToday,
      year,
      monthIndex: month - 1,
      todayDate: date,
    }).perDayPaise
  return {
    linePaise,
    spentPaise,
    leftPaise: Math.max(linePaise - spentPaise, 0),
    overPaise: Math.max(spentPaise - linePaise, 0),
    usedPct:
      linePaise > 0 ? Math.min((spentPaise / linePaise) * 100, 100) : spentPaise > 0 ? 100 : 0,
  }
}
