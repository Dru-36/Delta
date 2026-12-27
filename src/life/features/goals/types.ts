/**
 * Goal data shapes
 * ----------------
 * A goal is a larger outcome. It can be a number to hit, a checklist of
 * milestones, or “keep these habits going.” Money figures for finance goals
 * are stored in paise, same as bank balances (₹1 = 100 paise).
 */

export type GoalCategory = 'health' | 'finance' | 'career' | 'learning' | 'personal'

export type GoalType = 'target' | 'milestone' | 'habit_based'

export type GoalStatus = 'active' | 'completed' | 'abandoned'

/** One checkpoint on a milestone-style goal. */
export interface Milestone {
  id: string
  name: string
  targetValue?: number
  completed: boolean
  completedAt?: string
}

/** A longer-term outcome you are working toward. */
export interface Goal {
  id?: string
  name: string
  description?: string
  /** One line on why it matters, shown in the owner's voice. */
  why?: string
  category: GoalCategory
  type: GoalType
  targetValue?: number
  currentValue?: number
  unit?: string
  linkedAccountId?: string
  deadline?: string
  targetDate?: string
  milestones?: Milestone[]
  /** @deprecated derived from habit.goalId */
  habitIds?: string[]
  status: GoalStatus
  createdAt: string
  completedAt?: string
  sample?: boolean
}

/** Fields the user fills when creating or editing a goal. */
export interface GoalInput {
  name: string
  description?: string
  /** One line on why it matters, shown in the owner's voice. */
  why?: string
  category: GoalCategory
  type: GoalType
  targetValue?: number
  currentValue?: number
  unit?: string
  linkedAccountId?: string
  deadline?: string
  targetDate?: string
  milestones?: Milestone[]
  habitIds?: string[]
  status?: GoalStatus
}

/** A change shown on the goal timeline (derived, not stored). */
export interface GoalTimelineEvent {
  at: string
  label: string
}

export interface GoalProgress {
  percent: number
  currentValue: number
  targetValue: number
  /** True when linkedAccountId was set but the account no longer exists. */
  accountMissing: boolean
}
