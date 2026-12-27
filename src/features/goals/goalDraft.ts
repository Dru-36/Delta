/**
 * The goal form's draft (no React): text fields as typed, turned into a GoalInput or a problem.
 * Money goals are typed in rupees and saved in paise.
 */
import type {
  Goal,
  GoalCategory,
  GoalInput,
  GoalType,
  Milestone,
} from '../../life/features/goals/types'
import { paiseInputValue, rupeesToPaise } from '../../life/features/finance/ledger'

export interface GoalDraft {
  name: string
  why: string
  category: GoalCategory
  type: GoalType
  /** Rupees for money goals, else the plain number. */
  target: string
  current: string
  unit: string
  accountId: string
  deadline: string
  habitIds: string[]
  milestones: Milestone[]
}

export const emptyDraft = (): GoalDraft => ({
  name: '',
  why: '',
  category: 'health',
  type: 'target',
  target: '',
  current: '',
  unit: '',
  accountId: '',
  deadline: '',
  habitIds: [],
  milestones: [],
})

export const isMoney = (d: Pick<GoalDraft, 'category' | 'type'>) =>
  d.category === 'finance' && d.type === 'target'

const num = (text: string): number | undefined => {
  const n = Number(text.replace(/,/g, '').trim())
  return text.trim() !== '' && Number.isFinite(n) ? n : undefined
}

export function draftFromGoal(goal: Goal, habitIds: string[]): GoalDraft {
  const money = goal.unit === '₹'
  const text = (v: number | undefined) => (v == null ? '' : money ? paiseInputValue(v) : String(v))
  return {
    name: goal.name,
    why: goal.why ?? '',
    category: goal.category,
    type: goal.type,
    target: text(goal.targetValue),
    current: text(goal.currentValue),
    unit: money ? '' : (goal.unit ?? ''),
    accountId: goal.linkedAccountId ?? '',
    deadline: goal.deadline?.slice(0, 10) ?? '',
    habitIds,
    milestones: goal.milestones ?? [],
  }
}

/** The first thing wrong with the draft, or null. */
export function draftProblem(d: GoalDraft): string | null {
  if (!d.name.trim()) return 'Give the goal a name.'
  if (d.type === 'target') {
    const t = num(d.target)
    if (t == null || t <= 0) return 'Set a target above zero.'
    if (d.current.trim() !== '' && (num(d.current) ?? -1) < 0) return 'Current must be a number.'
  }
  if (d.type === 'milestone' && d.milestones.filter((m) => m.name.trim()).length === 0)
    return 'Add at least one milestone.'
  if (d.type === 'habit_based' && d.habitIds.length === 0) return 'Pick at least one habit.'
  return null
}

export function draftToInput(d: GoalDraft): GoalInput {
  const money = isMoney(d)
  const scale = (v: number | undefined) => (v == null ? undefined : money ? rupeesToPaise(v) : v)
  const input: GoalInput = {
    name: d.name.trim(),
    why: d.why.trim() || undefined,
    category: d.category,
    type: d.type,
    deadline: d.deadline || undefined,
    habitIds: d.habitIds,
  }
  if (d.type === 'target') {
    input.targetValue = scale(num(d.target))
    input.unit = money ? '₹' : d.unit.trim() || undefined
    if (money && d.accountId) input.linkedAccountId = d.accountId
    else input.currentValue = scale(num(d.current)) ?? 0
  }
  if (d.type === 'milestone') {
    input.milestones = d.milestones
      .filter((m) => m.name.trim())
      .map((m) => ({ ...m, name: m.name.trim() }))
  }
  return input
}
