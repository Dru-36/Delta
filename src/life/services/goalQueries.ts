/**
 * Live reads for the goal screens: useGoals (every goal with its progress, active first) and
 * useGoalProgress (one goal's progress). They re-read when goals, habits, logs, accounts or
 * transactions change, here or from sync. Undefined until the first read.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import type { GoalProgress } from '../features/goals/types'
import { todayISODate } from '../shared/lib/money'
import { accountFromRow } from '../rows'
import { liveRows } from './store'
import { allGoalProgress, getGoalProgress, type GoalWithProgress } from './goals'

export function useGoals(today: string = todayISODate()): GoalWithProgress[] | undefined {
  return useLiveQuery(() => allGoalProgress(today), [today])
}

export function useGoalProgress(
  goalId: string | undefined,
  today: string = todayISODate(),
): GoalProgress | undefined {
  return useLiveQuery(
    () => (goalId ? getGoalProgress(goalId, today) : Promise.resolve(undefined)),
    [goalId, today],
  )
}

/** Accounts a goal can follow (not archived), for the goal form's picker. */
export function useGoalAccounts(): { id: string; name: string; isCard: boolean }[] | undefined {
  return useLiveQuery(async () => {
    const rows = await liveRows('account')
    return rows
      .map(accountFromRow)
      .filter((a) => !a.archivedAt)
      .map((a) => ({ id: a.id as string, name: a.name, isCard: a.type === 'credit_card' }))
  }, [])
}
