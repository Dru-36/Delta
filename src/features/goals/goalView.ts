/**
 * What a goal card says (no React). Turns a goal, its progress and today's date into the pace label
 * ("Behind · 0.3 kg", "On pace", "Ahead"), the bar fill and expected mark, and the detail line.
 */
import type { GoalCategory, GoalType } from '../../life/features/goals/types'
import {
  expectedPercent,
  ageDays,
  paceStatus,
  type PaceStatus,
} from '../../life/features/goals/goalPace'
import type { GoalWithProgress } from '../../life/services/goals'
import { formatWholeINR } from '../../life/shared/lib/money'

export const CATEGORY_LABEL: Record<GoalCategory, string> = {
  health: 'Body',
  finance: 'Money',
  career: 'Career',
  learning: 'Reading and learning',
  personal: 'Personal',
}

export const TYPE_LABEL: Record<GoalType, string> = {
  target: 'A number to hit',
  milestone: 'Milestones',
  habit_based: 'Habits',
}

export interface GoalCardView {
  id: string
  name: string
  status: PaceStatus
  /** "Behind · 0.3 kg", "On pace", "Ahead", or "" when there is no deadline. */
  label: string
  /** Bar fill, 0–100. */
  percent: number
  /** Expected mark, 0–100, or null. */
  expected: number | null
  detail: string
  /** Gap to the expected mark in the goal's own unit (0 unless behind). */
  gap: number
}

/** "₹38k", "12 books", "72.5 kg". Paise for ₹ goals. */
export function amount(value: number, unit: string | undefined): string {
  if (unit === '₹') return formatWholeINR(value)
  const n = Math.round(value * 10) / 10
  return unit ? `${n} ${unit}` : String(n)
}

function monthYear(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
}

export function paceLabel(status: PaceStatus, gap: number, unit: string | undefined): string {
  if (status === 'behind') return gap > 0 ? `Behind · ${amount(gap, unit)}` : 'Behind'
  if (status === 'ahead') return 'Ahead'
  if (status === 'on_pace') return 'On pace'
  return ''
}

function detailLine(item: GoalWithProgress): string {
  const { goal, progress, accountName, isDebt, habitCount } = item
  const unit = goal.unit
  const by = goal.deadline ? ` · by ${monthYear(goal.deadline)}` : ''
  if (goal.type === 'milestone') {
    return `${progress.currentValue} of ${progress.targetValue} milestones${by}`
  }
  if (goal.type === 'habit_based') {
    return habitCount === 0
      ? 'Link habits to track this'
      : `From ${habitCount} ${habitCount === 1 ? 'habit' : 'habits'}${by}`
  }
  if (goal.linkedAccountId && progress.accountMissing) return 'The linked account is gone'
  if (isDebt) {
    const left = Math.max(0, progress.targetValue - progress.currentValue)
    return `${amount(left, '₹')} left on ${accountName ?? 'the card'}${by}`
  }
  if (accountName) return `From your ${accountName} balance${by}`
  return `${amount(progress.currentValue, unit)} of ${amount(progress.targetValue, unit)}${by}`
}

export function goalCardView(item: GoalWithProgress, today: string): GoalCardView {
  const { goal, progress } = item
  const expected = expectedPercent(goal, today)
  const status = paceStatus(progress.percent, expected, ageDays(goal, today))
  const gap =
    status === 'behind' &&
    expected != null &&
    progress.targetValue > 0 &&
    goal.type !== 'habit_based'
      ? ((expected - progress.percent) / 100) * progress.targetValue
      : 0
  const unit = goal.type === 'milestone' ? 'milestones' : goal.unit
  return {
    id: goal.id as string,
    name: goal.name,
    status,
    label: paceLabel(status, gap, unit),
    percent: progress.percent,
    expected,
    detail: detailLine(item),
    gap,
  }
}

/** Active goals as cards, behind ones first. */
export function activeCards(items: GoalWithProgress[], today: string): GoalCardView[] {
  const cards = items.filter((i) => i.goal.status === 'active').map((i) => goalCardView(i, today))
  return [
    ...cards.filter((c) => c.status === 'behind'),
    ...cards.filter((c) => c.status !== 'behind'),
  ]
}

/** The Today card: only the goals that are behind, then one line for the rest. */
export function todayGoalsView(
  items: GoalWithProgress[],
  today: string,
): { behind: GoalCardView[]; restLine: string; total: number } | null {
  const cards = activeCards(items, today)
  if (cards.length === 0) return null
  const behind = cards.filter((c) => c.status === 'behind')
  const rest = cards.length - behind.length
  let restLine = ''
  if (behind.length === 0)
    restLine =
      cards.length === 1
        ? 'Your goal is on pace or ahead.'
        : `All ${cards.length} are on pace or ahead.`
  else if (rest === 1) restLine = 'The other one is on pace or ahead.'
  else if (rest > 1) restLine = `The other ${rest} are on pace or ahead.`
  return { behind, restLine, total: cards.length }
}
