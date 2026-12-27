/**
 * Goal service: every goal write goes through here (screens never touch Dexie).
 * Goals: createGoal, updateGoal, setGoalStatus (complete, abandon, reopen), deleteGoal.
 * Milestones: addMilestone, toggleMilestone, removeMilestone. setGoalCurrentValue for goals you
 * tick by hand. linkHabits points habits at a goal (the link lives on habit.goalId only).
 * Progress: getGoalProgress / allGoalProgress. A money goal linked to an account reads that
 * account's balance from the ledger (opening balance plus every posting); a goal linked to a
 * credit card is a debt goal, counting what has been paid off against the starting debt. Behaviour
 * follows Arc's goalService.
 */
import { derivedBalance } from '../features/finance/ledger'
import type { Account } from '../features/finance/types'
import {
  habitContributionPercent,
  milestonePercent,
  sortActiveGoals,
  targetPercent,
  targetProgress,
} from '../features/goals/goalMetrics'
import type { Goal, GoalInput, GoalProgress, GoalStatus, Milestone } from '../features/goals/types'
import { completionRateInRange } from '../features/habits/habitMetrics'
import { accountFromRow, goalFromRow, goalToRow, transactionFromRow } from '../rows'
import { todayISODate } from '../shared/lib/money'
import { allHabits, allLogs, isLive, lifeDb, lifeRepo, liveRows, saveHabit } from './store'

/** One goal's progress with its account's name, for the screens. */
export interface GoalWithProgress {
  goal: Goal
  progress: GoalProgress
  accountName?: string
  /** True when the goal counts down a card's debt. */
  isDebt: boolean
  habitCount: number
}

export async function allGoals(): Promise<Goal[]> {
  return (await liveRows('goal')).map(goalFromRow)
}

export async function getGoal(id: string): Promise<Goal | undefined> {
  const row = await lifeDb().goal.get(id)
  return row && isLive(row) ? goalFromRow(row) : undefined
}

const clean = (text: string | undefined) => text?.trim() || undefined

export function ensureMilestoneIds(milestones: Milestone[]): Milestone[] {
  return milestones.map((row) => ({ ...row, id: row.id || crypto.randomUUID() }))
}

async function pointHabitsAt(goalId: string, habitIds: string[]): Promise<void> {
  const wanted = new Set(habitIds)
  for (const habit of await allHabits()) {
    const pointed = habit.goalId === goalId
    if (pointed && !wanted.has(habit.id as string)) await saveHabit({ ...habit, goalId: null })
    else if (!pointed && wanted.has(habit.id as string)) await saveHabit({ ...habit, goalId })
  }
}

/** Creates a goal and points the chosen habits at it. Returns its id. */
export async function createGoal(input: GoalInput): Promise<string> {
  if (!input.name.trim()) throw new Error('Give the goal a name.')
  return lifeRepo().transact(async () => {
    const deadline = input.deadline ?? input.targetDate
    const record: Goal = {
      name: input.name.trim(),
      description: clean(input.description),
      why: clean(input.why),
      category: input.category,
      type: input.type,
      targetValue: input.targetValue,
      currentValue: input.currentValue ?? 0,
      unit: input.unit,
      linkedAccountId: input.linkedAccountId,
      deadline,
      targetDate: deadline,
      milestones: ensureMilestoneIds(input.milestones ?? []),
      status: input.status ?? 'active',
      createdAt: new Date().toISOString(),
    }
    const { id: _id, ...columns } = goalToRow(record)
    const saved = await lifeRepo().insert('goal', columns)
    if (input.habitIds?.length) await pointHabitsAt(saved.id, input.habitIds)
    return saved.id
  })
}

/** Rewrites a goal's fields. Habits are re-linked when habitIds is given. */
export async function updateGoal(id: string, input: GoalInput): Promise<void> {
  if (!input.name.trim()) throw new Error('Give the goal a name.')
  await lifeRepo().transact(async () => {
    const existing = await getGoal(id)
    if (!existing) throw new Error('Goal not found.')
    const deadline = input.deadline ?? input.targetDate
    const next: Goal = {
      ...existing,
      name: input.name.trim(),
      description: clean(input.description),
      why: clean(input.why),
      category: input.category,
      type: input.type,
      targetValue: input.targetValue,
      currentValue: input.currentValue,
      unit: input.unit,
      linkedAccountId: input.linkedAccountId,
      deadline,
      targetDate: deadline,
      milestones: ensureMilestoneIds(input.milestones ?? existing.milestones ?? []),
      status: input.status ?? existing.status,
    }
    const { id: _id, ...columns } = goalToRow(next)
    await lifeRepo().update('goal', id, columns)
    if (input.habitIds) await pointHabitsAt(id, input.habitIds)
  })
}

/** Completes, abandons or reopens a goal. */
export async function setGoalStatus(id: string, status: GoalStatus): Promise<void> {
  await lifeRepo().transact(async () => {
    if (!(await getGoal(id))) throw new Error('Goal not found.')
    await lifeRepo().update('goal', id, {
      status,
      completed_at: status === 'completed' ? new Date().toISOString() : null,
    })
  })
}

/** Removes a goal (a soft delete, so sync carries it) and frees its habits. */
export async function deleteGoal(id: string): Promise<void> {
  await lifeRepo().transact(async () => {
    await pointHabitsAt(id, [])
    await lifeRepo().softDelete('goal', id)
  })
}

async function writeMilestones(id: string, change: (rows: Milestone[]) => Milestone[]) {
  await lifeRepo().transact(async () => {
    const goal = await getGoal(id)
    if (!goal) throw new Error('Goal not found.')
    const milestones = change(goal.milestones ?? [])
    await lifeRepo().update('goal', id, {
      milestones: goalToRow({ ...goal, milestones }).milestones,
    })
  })
}

export const addMilestone = (id: string, name: string, targetValue?: number) =>
  writeMilestones(id, (rows) => [
    ...rows,
    { id: crypto.randomUUID(), name: name.trim(), completed: false, targetValue },
  ])

export const removeMilestone = (id: string, milestoneId: string) =>
  writeMilestones(id, (rows) => rows.filter((row) => row.id !== milestoneId))

export const toggleMilestone = (id: string, milestoneId: string) =>
  writeMilestones(id, (rows) =>
    rows.map((row) => {
      if (row.id !== milestoneId) return row
      const completed = !row.completed
      return {
        ...row,
        completed,
        completedAt: completed ? new Date().toISOString() : undefined,
      }
    }),
  )

/** For goals you tick by hand (books read, kg lifted). */
export async function setGoalCurrentValue(id: string, currentValue: number): Promise<void> {
  await lifeRepo().transact(async () => {
    if (!(await getGoal(id))) throw new Error('Goal not found.')
    await lifeRepo().update('goal', id, { current_value: currentValue })
  })
}

/** Points exactly these habits at the goal. */
export async function linkHabits(goalId: string, habitIds: string[]): Promise<void> {
  await lifeRepo().transact(async () => {
    await pointHabitsAt(goalId, habitIds)
  })
}

async function accountWithBalance(accountId: string): Promise<Account | undefined> {
  const row = await lifeDb().account.get(accountId)
  if (!row || !isLive(row)) return undefined
  const account = accountFromRow(row)
  const txs = (await liveRows('money_transaction')).map(transactionFromRow)
  return { ...account, balance: derivedBalance(account, txs) }
}

async function progressFor(
  goal: Goal,
  today: string,
): Promise<{ progress: GoalProgress; account?: Account; habitCount: number }> {
  if (goal.type === 'milestone') {
    const milestones = goal.milestones ?? []
    return {
      progress: {
        percent: milestonePercent(milestones),
        currentValue: milestones.filter((m) => m.completed).length,
        targetValue: milestones.length,
        accountMissing: false,
      },
      habitCount: 0,
    }
  }
  const habits = (await allHabits()).filter((h) => h.goalId === goal.id)
  if (goal.type === 'habit_based') {
    const logs = await allLogs()
    const start = goal.createdAt.slice(0, 10)
    const deadline = goal.deadline?.slice(0, 10)
    const end = deadline && deadline < today ? deadline : today
    const rates = habits.map((h) =>
      completionRateInRange(
        h,
        logs.filter((l) => l.habitId === h.id),
        start,
        end,
      ),
    )
    const percent = habitContributionPercent(rates)
    return {
      progress: { percent, currentValue: percent, targetValue: 100, accountMissing: false },
      habitCount: habits.length,
    }
  }
  const account = goal.linkedAccountId ? await accountWithBalance(goal.linkedAccountId) : undefined
  if (account?.type === 'credit_card') {
    // A debt goal: targetValue is the debt when the goal was made; what is paid off counts.
    const target = goal.targetValue ?? 0
    const paid = Math.max(0, target - Math.max(0, account.balance))
    return {
      progress: {
        percent: targetPercent(paid, target),
        currentValue: paid,
        targetValue: target,
        accountMissing: false,
      },
      account,
      habitCount: habits.length,
    }
  }
  return { progress: targetProgress(goal, account), account, habitCount: habits.length }
}

/** 0–100 completion for any goal type. */
export async function getGoalProgress(
  goalId: string,
  today: string = todayISODate(),
): Promise<GoalProgress> {
  const goal = await getGoal(goalId)
  if (!goal) return { percent: 0, currentValue: 0, targetValue: 0, accountMissing: false }
  return (await progressFor(goal, today)).progress
}

/** Active goals (soonest deadline first), then the finished ones, each with its progress. */
export async function allGoalProgress(today: string = todayISODate()): Promise<GoalWithProgress[]> {
  const goals = await allGoals()
  const active = sortActiveGoals(goals.filter((g) => g.status === 'active'))
  const rest = goals.filter((g) => g.status !== 'active')
  const out: GoalWithProgress[] = []
  for (const goal of [...active, ...rest]) {
    const { progress, account, habitCount } = await progressFor(goal, today)
    out.push({
      goal,
      progress,
      accountName: account?.name,
      isDebt: account?.type === 'credit_card',
      habitCount,
    })
  }
  return out
}
