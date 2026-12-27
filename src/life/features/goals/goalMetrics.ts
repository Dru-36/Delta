/**
 * Goal math (no database)
 * -----------------------
 * Turns a goal row plus related balances/habit rates into a percentage.
 * Missing accounts and empty targets fail closed (0% / keep stored value)
 * instead of throwing — the screen should still open.
 */

import type { Account } from '../finance/types'
import type { Goal, GoalProgress, Milestone } from './types'
import { parseISODate } from '../../shared/lib/money'

/**
 * Progress for a numeric target. Caps at 100%. Missing/zero target → 0%.
 */
export function targetPercent(current: number, target: number): number {
  if (!Number.isFinite(target) || target <= 0) return 0
  if (!Number.isFinite(current) || current <= 0) return 0
  return Math.min(100, Math.max(0, (current / target) * 100))
}

/**
 * Share of milestones marked done. Empty list → 0%.
 */
export function milestonePercent(milestones: Milestone[] | undefined): number {
  if (!milestones || milestones.length === 0) return 0
  const done = milestones.filter((row) => row.completed).length
  return (done / milestones.length) * 100
}

/**
 * Resolves current value for a target goal. Linked account balance wins when
 * the account still exists; otherwise stored currentValue is used.
 */
export function resolveTargetCurrent(
  goal: Goal,
  account: Account | undefined,
): { current: number; accountMissing: boolean } {
  if (goal.linkedAccountId != null) {
    if (!account) {
      return { current: goal.currentValue ?? 0, accountMissing: true }
    }
    return { current: account.balance, accountMissing: false }
  }
  return { current: goal.currentValue ?? 0, accountMissing: false }
}

export function targetProgress(goal: Goal, account: Account | undefined): GoalProgress {
  const { current, accountMissing } = resolveTargetCurrent(goal, account)
  const targetValue = goal.targetValue ?? 0
  return {
    percent: targetPercent(current, targetValue),
    currentValue: current,
    targetValue,
    accountMissing,
  }
}

/**
 * Whole calendar days from today (local midnight) to the deadline date.
 * No deadline → null. Past deadlines are negative.
 */
export function daysRemaining(
  deadline: string | undefined,
  today: Date = new Date(),
): number | null {
  if (!deadline) return null
  const end = parseISODate(deadline.slice(0, 10))
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((end.getTime() - start.getTime()) / 86400000)
}

/**
 * Average of linked habit completion rates (already 0–1). Empty → 0.
 */
export function habitContributionPercent(rates: number[]): number {
  if (rates.length === 0) return 0
  const sum = rates.reduce((total, rate) => total + rate, 0)
  return (sum / rates.length) * 100
}

export function sortActiveGoals<T extends { deadline?: string }>(goals: T[]): T[] {
  return [...goals].sort((a, b) => {
    if (!a.deadline && !b.deadline) return 0
    if (!a.deadline) return 1
    if (!b.deadline) return -1
    return a.deadline.localeCompare(b.deadline)
  })
}
