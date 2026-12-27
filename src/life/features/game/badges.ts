/**
 * Badges, worked out (never stored) from what actually happened: won days, habit logs, workout
 * records, money and goals. Nothing can be farmed: each one needs a won day, a record or a goal
 * really hit. A theme names them and says how each is earned (src/themes/<theme>/copy.ts).
 */
import type { DayRecord } from '../../data/dayRules'
import type { HabitLog } from '../habits/types'
import type { Challenge } from './challenge'
import { EARLY_FINISH_HOUR, SAVINGS_MILESTONES, STEPS_ALL_WEEK } from './config'
import { localDateHour, mondaysBetween, weekDates } from './dates'

export const BADGE_IDS = [
  'special',
  'comeback',
  'stepsWeek',
  'early',
  'trainRecord',
  'underBudget',
  'perfectWeek',
  'fundHalf',
  'fundFull',
] as const

export type BadgeId = (typeof BADGE_IDS)[number]

export interface Badge {
  id: BadgeId
  earned: boolean
  /** How many times it was earned (goal badges: 1 once reached). */
  count: number
  /** The most recent date it was earned, when it has one. */
  lastOn?: string
  /** A goal badge: the goal that earned it. */
  goalName?: string
}

type Day = Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>

/** A won day straight after a lost one (paused and nothing-due days in between are stepped over). */
export function comebackDates(days: Day[]): string[] {
  const scored = days
    .filter((d) => !d.paused && (d.verdict === 'won' || d.verdict === 'lost'))
    .sort((a, b) => a.date.localeCompare(b.date))
  const out: string[] = []
  scored.forEach((d, i) => {
    if (i > 0 && d.verdict === 'won' && scored[i - 1]!.verdict === 'lost') out.push(d.date)
  })
  return out
}

/**
 * Won days where every habit done that day was logged that same day before EARLY_FINISH_HOUR. A day
 * finished by late logging the next morning does not count.
 */
export function earlyFinishDates(
  days: Day[],
  logs: Pick<HabitLog, 'date' | 'completed' | 'loggedAt'>[],
): string[] {
  const doneByDate = new Map<string, string[]>()
  for (const log of logs) {
    if (!log.completed) continue
    doneByDate.set(log.date, [...(doneByDate.get(log.date) ?? []), log.loggedAt])
  }
  return days
    .filter((d) => d.verdict === 'won' && !d.paused)
    .filter((d) => {
      const times = doneByDate.get(d.date) ?? []
      if (times.length === 0) return false
      return times.every((at) => {
        const local = localDateHour(at)
        return local !== null && local.date === d.date && local.hour < EARLY_FINISH_HOUR
      })
    })
    .map((d) => d.date)
    .sort()
}

/** Mondays of weeks (Monday to Sunday, Sunday on or before today) where all seven days were won. */
export function perfectWeeks(days: Day[], today: string): string[] {
  const won = new Set(days.filter((d) => d.verdict === 'won' && !d.paused).map((d) => d.date))
  const dates = [...won].sort()
  if (dates.length < 7) return []
  return mondaysBetween(dates[0]!, today).filter((monday) => {
    const week = weekDates(monday)
    return week[6]! <= today && week.every((d) => won.has(d))
  })
}

/** Mondays of finished weeks with every day at or over STEPS_ALL_WEEK steps. */
export function stepsWeeks(steps: Map<string, number | null>, today: string): string[] {
  const dates = [...steps.keys()].sort()
  if (dates.length < 7) return []
  return mondaysBetween(dates[0]!, today).filter((monday) => {
    const week = weekDates(monday)
    return week[6]! < today && week.every((d) => (steps.get(d) ?? 0) >= STEPS_ALL_WEEK)
  })
}

export interface MoneyWeek {
  monday: string
  /** Day-to-day spend in the week (commitments left out), paise. */
  spentPaise: number
  /** The week's share of the month's day-to-day budget, paise. */
  allowancePaise: number
  /** Spend entries logged in the week: a week with none proves nothing. */
  entries: number
}

/** Finished weeks that came in at or under their share of the budget, with spending logged. */
export function underBudgetWeeks(weeks: MoneyWeek[], today: string): string[] {
  return weeks
    .filter((w) => weekDates(w.monday)[6]! < today)
    .filter((w) => w.entries > 0 && w.allowancePaise > 0 && w.spentPaise <= w.allowancePaise)
    .map((w) => w.monday)
}

export interface BadgeInput {
  today: string
  days: Day[]
  logs: Pick<HabitLog, 'date' | 'completed' | 'loggedAt'>[]
  /** Every week's challenge so far (challengeHistory). */
  challenges: Challenge[]
  /** Dates of workouts that set at least one personal record. */
  recordDates: string[]
  moneyWeeks: MoneyWeek[]
  /** Steps by date. */
  steps: Map<string, number | null>
  /** Finance goals and how far along each is, 0..100. */
  savings: { name: string; percent: number }[]
}

const badge = (id: BadgeId, dates: string[]): Badge => ({
  id,
  earned: dates.length > 0,
  count: dates.length,
  ...(dates.length ? { lastOn: [...dates].sort().at(-1) } : {}),
})

const goalBadge = (id: BadgeId, savings: BadgeInput['savings'], at: number): Badge => {
  const hit = savings.filter((g) => g.percent >= at).sort((a, b) => b.percent - a.percent)[0]
  return { id, earned: Boolean(hit), count: hit ? 1 : 0, ...(hit ? { goalName: hit.name } : {}) }
}

/** Every badge, earned or not, in BADGE_IDS order. */
export function computeBadges(input: BadgeInput): Badge[] {
  const { today, days } = input
  const byId: Record<BadgeId, Badge> = {
    special: badge(
      'special',
      input.challenges.filter((c) => c.won).map((c) => c.monday),
    ),
    comeback: badge('comeback', comebackDates(days)),
    stepsWeek: badge('stepsWeek', stepsWeeks(input.steps, today)),
    early: badge('early', earlyFinishDates(days, input.logs)),
    trainRecord: badge('trainRecord', input.recordDates),
    underBudget: badge('underBudget', underBudgetWeeks(input.moneyWeeks, today)),
    perfectWeek: badge('perfectWeek', perfectWeeks(days, today)),
    fundHalf: goalBadge('fundHalf', input.savings, SAVINGS_MILESTONES[0]),
    fundFull: goalBadge('fundFull', input.savings, SAVINGS_MILESTONES[1]),
  }
  return BADGE_IDS.map((id) => byId[id])
}
