/**
 * Live reads for the game layer (src/life/features/game): the day's rounds, the career and run, the
 * week's challenge and, for the trophy room, every badge. Nothing new is stored; each hook is a
 * useLiveQuery over the rows the rest of Delta already keeps, so it follows sync and late logs.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { loadPrData } from '../../features/workout/prData'
import { bestWonRun, wonRun, type DayRecord } from '../data/dayRules'
import { planHabits } from '../data/dayPlan'
import { categoryGroupOf, dailyLineSpend, planForMonth } from '../features/finance/ledger'
import { computeBadges, type Badge, type MoneyWeek } from '../features/game/badges'
import {
  careerWins,
  rankFor,
  season,
  recentLoss,
  type Rank,
  type SeasonDay,
} from '../features/game/career'
import { challengeHistory, weeklyChallenge, type Challenge } from '../features/game/challenge'
import { localDateHour, mondayOf, mondaysBetween, weekDates } from '../features/game/dates'
import { todayStatusFromRows } from '../features/habits/habitMetrics'
import type { TodayHabitStatus } from '../features/habits/types'
import { daysInMonth } from '../shared/lib/money'
import { allGoalProgress } from './goals'
import { allBudgetRows, allCategories, allTransactions } from './moneyData'
import { allBlocks, allDays, allHabits, allLogs } from './store'

export interface Round {
  /** 1-based, in list order. */
  n: number
  status: TodayHabitStatus
  done: boolean
  /** When the day's log was last written (the time a round was won). */
  loggedAt?: string
}

/** The habits a date counts toward its verdict (the same rule as its score), as rounds in list order. */
export function useRounds(date: string): Round[] | undefined {
  return useLiveQuery(async () => {
    const [habits, logs, blocks] = await Promise.all([allHabits(), allLogs(), allBlocks()])
    const counted = planHabits(
      habits,
      logs,
      date,
      blocks.filter((b) => b.date === date),
    ).filter((row) => row.counts)
    const statuses = new Map(todayStatusFromRows(habits, logs, date).map((s) => [s.habit.id, s]))
    const logged = new Map(logs.filter((l) => l.date === date).map((l) => [l.habitId, l.loggedAt]))
    return counted.map((row, i) => {
      const status: TodayHabitStatus = statuses.get(row.habit.id) ?? {
        habit: row.habit,
        due: true,
        completed: row.done,
        streak: 0,
        best: 0,
        progress: row.done ? 1 : 0,
      }
      const loggedAt = logged.get(row.habit.id as string)
      return { n: i + 1, status, done: row.done, ...(loggedAt ? { loggedAt } : {}) }
    })
  }, [date])
}

export interface Career {
  run: number
  best: number
  wins: number
  rank: Rank
  /** The latest scored day before today, when it was lost and is still recent. */
  recentLoss: Pick<DayRecord, 'date' | 'verdict'> | null
  everLost: boolean
}

/** The won-day run, best run, career won days and rank. */
export function useCareer(today: string): Career | undefined {
  return useLiveQuery(async () => {
    const days = await allDays()
    const wins = careerWins(days)
    return {
      run: wonRun(days, today),
      best: bestWonRun(days, today),
      wins,
      rank: rankFor(wins),
      recentLoss: recentLoss(days, today),
      everLost: days.some((d) => d.verdict === 'lost'),
    }
  }, [today])
}

/** This week's challenge (Monday to Sunday), or null when no habit qualifies. */
export function useWeeklyChallenge(today: string): Challenge | null | undefined {
  return useLiveQuery(async () => {
    const [habits, logs] = await Promise.all([allHabits(), allLogs()])
    return weeklyChallenge(habits, logs, mondayOf(today), today)
  }, [today])
}

/** Each finished-or-current week's day-to-day spend against its share of the month's budget. */
async function moneyWeeks(today: string): Promise<MoneyWeek[]> {
  const [categories, budgetRows, transactions] = await Promise.all([
    allCategories(),
    allBudgetRows(),
    allTransactions(),
  ])
  const first = transactions.map((t) => t.date).sort()[0]
  if (!first) return []
  const byId = new Map(categories.filter((c) => c.id != null).map((c) => [c.id as string, c]))
  const dayToDay = categories.filter(
    (c) => c.id != null && !c.apart && categoryGroupOf(c.id, byId) !== 'commitments',
  )
  const perDay = new Map<string, number>()
  const allowanceOn = (date: string) => {
    const key = date.slice(0, 7)
    if (!perDay.has(key)) {
      const year = Number(date.slice(0, 4))
      const monthIndex = Number(date.slice(5, 7)) - 1
      const month = dayToDay.reduce(
        (sum, c) => sum + planForMonth(c, year, monthIndex, budgetRows),
        0,
      )
      perDay.set(key, month / daysInMonth(year, monthIndex))
    }
    return perDay.get(key) ?? 0
  }
  return mondaysBetween(first, today).map((monday) => {
    const dates = weekDates(monday)
    const txs = transactions.filter((t) => t.date >= monday && t.date <= dates[6]!)
    const counted = txs.filter((t) => dailyLineSpend([t], byId) !== 0)
    return {
      monday,
      spentPaise: dailyLineSpend(txs, byId),
      allowancePaise: Math.round(dates.reduce((sum, d) => sum + allowanceOn(d), 0)),
      entries: counted.length,
    }
  })
}

/** Local dates of finished workouts that set at least one personal record. */
async function recordDates(): Promise<string[]> {
  const { perSession } = await loadPrData()
  const ids = [...perSession.entries()].filter(([, n]) => n > 0).map(([id]) => id)
  if (ids.length === 0) return []
  const sessions = await db.workout_session.bulkGet(ids)
  return sessions
    .filter((s) => s && s.deleted_at === null && s.finished_at !== null)
    .map((s) => localDateHour(s!.started_at)?.date)
    .filter((d): d is string => Boolean(d))
}

export interface TrophyRoom extends Career {
  season: { days: SeasonDay[]; won: number; lost: number }
  badges: Badge[]
}

/** Everything the trophy room shows. */
export function useTrophyRoom(today: string): TrophyRoom | undefined {
  return useLiveQuery(async () => {
    const [days, habits, logs, health, goals, weeks, records] = await Promise.all([
      allDays(),
      allHabits(),
      allLogs(),
      db.health_day.filter((r) => r.deleted_at === null).toArray(),
      allGoalProgress(today),
      moneyWeeks(today),
      recordDates(),
    ])
    const firstLog = logs.map((l) => l.date).sort()[0]
    const challenges = firstLog ? challengeHistory(habits, logs, firstLog, today) : []
    const wins = careerWins(days)
    const badges = computeBadges({
      today,
      days,
      logs,
      challenges,
      recordDates: records,
      moneyWeeks: weeks,
      steps: new Map(health.map((h) => [h.date, h.steps])),
      savings: goals
        .filter((g) => g.goal.category === 'finance' && g.goal.status !== 'abandoned' && !g.isDebt)
        .map((g) => ({ name: g.goal.name, percent: g.progress.percent })),
    })
    return {
      run: wonRun(days, today),
      best: bestWonRun(days, today),
      wins,
      rank: rankFor(wins),
      recentLoss: recentLoss(days, today),
      everLost: days.some((d) => d.verdict === 'lost'),
      season: season(days, today),
      badges,
    }
  }, [today])
}

/** Steps for each of the given dates (the watch's day total); a date with no reading is absent or null. */
export function useStepsByDate(dates: string[]): Map<string, number | null> | undefined {
  const first = dates[0]
  const last = dates.at(-1)
  return useLiveQuery(async () => {
    if (!first || !last) return new Map()
    const rows = await db.health_day
      .where('date')
      .between(first, last, true, true)
      .filter((r) => r.deleted_at === null)
      .toArray()
    return new Map(rows.map((r) => [r.date, r.steps ?? null]))
  }, [first, last])
}
