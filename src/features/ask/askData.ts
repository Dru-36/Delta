/**
 * Ask: everything an answer is counted from, read once from this device's database.
 *
 * Money, habits, days, plan and goals keep Arc's domain types (src/life); training, health, food
 * and body are trimmed to the few fields Ask counts. Nothing here leaves the device.
 */
import { datesBetween } from '../../life/data/dayOff'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { BaseRow, HealthDay } from '../../db/types'
import { toLocalDate } from '../../domain/dates'
import { setVolume } from '../../domain/workout/volume'
import type { DayBlock } from '../../life/data/dayPlan'
import type { DayRecord } from '../../life/data/dayRules'
import {
  expectedPercent,
  paceStatus,
  ageDays,
  type PaceStatus,
} from '../../life/features/goals/goalPace'
import type {
  Account,
  AppSettings,
  BudgetMonth,
  Category,
  Transaction,
} from '../../life/features/finance/types'
import type { Habit, HabitLog } from '../../life/features/habits/types'
import { allGoalProgress } from '../../life/services/goals'
import {
  allAccounts,
  allBudgetRows,
  allCategories,
  allTransactions,
  withBalances,
} from '../../life/services/moneyData'
import { getSettings } from '../../life/services/settings'
import { allBlocks, allDays, allHabits, allLogs } from '../../life/services/store'
import { todayISODate } from '../../life/shared/lib/money'
import { loadPrData } from '../workout/prData'
import { loadWeighIns } from '../body/ops'

export interface AskGoal {
  name: string
  status: string
  /** 0–100. */
  percent: number
  /** Where it should be today, 0–100, or null without a deadline. */
  expected: number | null
  pace: PaceStatus
  deadline: string | null
  /** True when it follows an account: its target and current would reveal a balance. */
  linked: boolean
}

export interface AskSession {
  /** Local date it started on. */
  date: string
  gym: string | null
  routine: string | null
  /** kg × reps, warm-ups left out. */
  volume: number
  sets: number
  prs: number
  minutes: number
}

export interface AskData {
  categories: Category[]
  /** With ledger balances. */
  accounts: Account[]
  budgetRows: BudgetMonth[]
  transactions: Transaction[]
  settings: Pick<AppSettings, 'moneyLabels' | 'moneyTags'> | undefined
  habits: Habit[]
  habitLogs: HabitLog[]
  days: DayRecord[]
  blocks: DayBlock[]
  goals: AskGoal[]
  sessions: AskSession[]
  /** Fitbit workouts not hidden: date and name only. */
  fitbitWorkouts: { date: string; name: string; minutes: number | null }[]
  /** Active routines and the weekdays they're planned for (0 = Sunday). */
  routines: { name: string; weekdays: number[] }[]
  health: HealthDay[]
  weighIns: { date: string; kg: number }[]
  /** Dates marked as planned rest days. */
  restDays: string[]
  /** Daily goals from the profile. */
  goalsDaily: { steps: number; kcal: number | null; protein: number | null }
  /** Delta's own food diary, totalled per date. */
  diary: { date: string; kcal: number; protein: number }[]
}

const live = <T extends BaseRow>(r: T | undefined): r is T => !!r && r.deleted_at === null

/** Every row Ask counts from, read from this device. */
export async function loadAskData(today: string = todayISODate()): Promise<AskData> {
  const [
    categories,
    accounts,
    budgetRows,
    transactions,
    settings,
    habits,
    habitLogs,
    days,
    blocks,
  ] = await Promise.all([
    allCategories(),
    allAccounts(),
    allBudgetRows(),
    allTransactions(),
    getSettings(),
    allHabits(),
    allLogs(),
    allDays(),
    allBlocks(),
  ])
  const goalRows = await allGoalProgress(today)
  const goals: AskGoal[] = goalRows.map(({ goal, progress }) => {
    const expected = expectedPercent(goal, today)
    return {
      name: goal.name,
      status: goal.status,
      percent: Math.round(progress.percent),
      expected: expected == null ? null : Math.round(expected),
      pace: paceStatus(progress.percent, expected, ageDays(goal, today)),
      deadline: goal.deadline ?? goal.targetDate ?? null,
      linked: Boolean(goal.linkedAccountId),
    }
  })

  const sessionRows = (await db.workout_session.toArray()).filter(
    (s) => live(s) && s.finished_at !== null,
  )
  const ses = (await db.session_exercise.toArray()).filter(live)
  const sets = (await db.session_set.toArray()).filter((s) => live(s) && s.completed_at !== null)
  const exercises = new Map((await db.exercise.toArray()).map((e) => [e.id, e]))
  const routineRows = (await db.routine.toArray()).filter(live)
  const routineName = new Map(routineRows.map((r) => [r.id, r.name]))
  const gymName = new Map((await db.gym.toArray()).map((g) => [g.id, g.name]))
  const { perSession } = await loadPrData()
  const seBySession = new Map<string, typeof ses>()
  for (const se of ses)
    seBySession.set(se.session_id, [...(seBySession.get(se.session_id) ?? []), se])
  const setsBySe = new Map<string, typeof sets>()
  for (const s of sets)
    setsBySe.set(s.session_exercise_id, [...(setsBySe.get(s.session_exercise_id) ?? []), s])
  const sessions: AskSession[] = sessionRows.map((s) => {
    let volume = 0
    let count = 0
    for (const se of seBySession.get(s.id) ?? []) {
      const tracking = exercises.get(se.exercise_id)?.tracking_type ?? 'weight_reps'
      for (const set of setsBySe.get(se.id) ?? []) {
        volume += setVolume(set, tracking)
        count += 1
      }
    }
    return {
      date: toLocalDate(new Date(s.started_at)),
      gym: (s.gym_id && gymName.get(s.gym_id)) || null,
      routine: (s.routine_id && routineName.get(s.routine_id)) || null,
      volume,
      sets: count,
      prs: perSession.get(s.id) ?? 0,
      minutes: Math.round((Date.parse(s.finished_at!) - Date.parse(s.started_at)) / 60000),
    }
  })

  const fitbitWorkouts = (await db.fitbit_workout.toArray())
    .filter((w) => live(w) && !w.hidden)
    .map((w) => ({ date: w.date, name: w.name, minutes: w.active_min }))
  const health = (await db.health_day.toArray()).filter(live)
  const dayLogs = (await db.day_log.toArray()).filter(live)
  const profile = (await db.profile.toArray()).find(live)
  const diaryTotals = new Map<string, { kcal: number; protein: number }>()
  for (const e of (await db.diary_entry.toArray()).filter(live)) {
    const t = diaryTotals.get(e.date) ?? { kcal: 0, protein: 0 }
    t.kcal += e.kcal
    t.protein += e.protein_g
    diaryTotals.set(e.date, t)
  }

  return {
    categories,
    accounts: withBalances(accounts, transactions),
    budgetRows,
    transactions,
    settings,
    habits,
    habitLogs,
    days,
    blocks,
    goals,
    sessions,
    fitbitWorkouts,
    routines: routineRows
      .filter((r) => !r.archived)
      .map((r) => ({ name: r.name, weekdays: r.weekdays })),
    health,
    weighIns: (await loadWeighIns()).map((w) => ({ date: w.date, kg: w.kg })),
    restDays: [
      ...dayLogs.filter((d) => d.rest_day).map((d) => d.date),
      ...(settings.dayOffs ?? []).flatMap((off) =>
        off.kind === 'rest' && off.to ? datesBetween(off.from, off.to) : [],
      ),
    ],
    goalsDaily: {
      steps: profile?.steps_goal ?? 10_000,
      kcal: profile?.goal_kcal ?? null,
      protein: profile?.goal_protein_g ?? null,
    },
    diary: [...diaryTotals.entries()].map(([date, t]) => ({ date, ...t })),
  }
}

/** The data, live: it re-reads when anything changes (here or from sync). */
export function useAskData(enabled: boolean): AskData | undefined {
  return useLiveQuery(() => (enabled ? loadAskData() : undefined), [enabled])
}
