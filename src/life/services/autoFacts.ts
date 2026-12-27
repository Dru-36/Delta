/**
 * What the data says about a date, for habits that tick themselves, and whether an auto habit that
 * isn't done is still waiting on data or has settled as missed.
 *
 * Settling: at 1 AM after a day ends its auto habits are final. A workout or
 * a no-spend habit settles from local data. Fitbit habits (sleep, steps, protein) settle only once
 * Fitbit data for the day was fetched after that time, so a half-synced count from the evening never
 * loses the day; with no Fitbit value at all they keep waiting (until the 4 days run out).
 * Kept apart from autoTicks.ts so the day store can use it without an import cycle.
 */
import Dexie from 'dexie'
import type { HealthDay, MoneyTransaction, Profile, WorkoutSession } from '../../db/types'
import { isSettled, settleInstant } from '../data/dayRules'
import {
  autoParts,
  type Habit,
  type HabitAuto,
  type HabitAutoPart,
  type HabitLog,
} from '../features/habits/types'
import { phoneMet, phoneTimes, type PhoneTimes } from './phoneTimes'
import { isLive, lifeDb } from './store'

export const DEFAULT_SLEEP_HOURS = 7
export const DEFAULT_STEPS_GOAL = 10_000

/** Device-local meta key the health sync writes ({ okAt }), mirrored here to avoid importing it. */
const HEALTH_STATUS_KEY = 'healthSync'

/** What the data says about one date. Missing entries mean no data yet. */
export interface DayFacts {
  /** The date itself (YYYY-MM-DD). */
  date?: string
  /** A workout was finished that day. */
  workout: boolean
  asleepMinutes: number | null
  steps: number | null
  proteinG: number | null
  /** Category ids with an expense that day, plus whether any expense at all. */
  spentCategoryIds: Set<string>
  /** First unlock and last use of the phone, as far as they are known. */
  phone?: PhoneTimes
  /** When the day's Fitbit row last changed from a fetch; null with no row. */
  fitbitFetchedAt?: string | null
}

export interface AutoGoals {
  stepsGoal: number
  proteinGoal: number | null
}

/**
 * Whether the data meets the habit's rule: true, false, or null when there is no data to say
 * (a night not yet synced). No spend is always known: no expense means met. With several sources
 * every one must be met: false as soon as one says no, true only when all say yes.
 */
export function autoMet(auto: HabitAuto, facts: DayFacts, goals: AutoGoals): boolean | null {
  const results = autoParts(auto).map((part) => partMet(part, facts, goals))
  if (results.some((r) => r === false)) return false
  if (results.every((r) => r === true)) return true
  return null
}

/** Whether the data meets one source: true, false, or null with no data to say. */
export function partMet(auto: HabitAutoPart, facts: DayFacts, goals: AutoGoals): boolean | null {
  switch (auto.source) {
    case 'workout':
      return facts.workout ? true : null
    case 'sleep': {
      if (facts.asleepMinutes === null) return null
      return facts.asleepMinutes >= (auto.hours ?? DEFAULT_SLEEP_HOURS) * 60
    }
    case 'steps': {
      if (facts.steps === null) return null
      return facts.steps >= (auto.goal ?? goals.stepsGoal)
    }
    case 'protein': {
      const goal = auto.goal ?? goals.proteinGoal
      if (facts.proteinG === null || !goal) return null
      return facts.proteinG >= goal
    }
    case 'phone_times':
      return phoneMet(auto, facts.phone)
    case 'no_spend': {
      const ids = auto.categoryIds ?? []
      if (ids.length === 0) return null
      return !ids.some((id) => facts.spentCategoryIds.has(id))
    }
  }
}

/** Habits that tick themselves (boolean habits with a source, not archived). */
export const isAutoHabit = (h: Habit): boolean =>
  Boolean(h.auto) && !h.archivedAt && h.type === 'boolean'

const FITBIT_SOURCES = new Set(['sleep', 'steps', 'protein'])

export type AutoState = 'met' | 'missed' | 'waiting'

/**
 * Where an auto habit stands for a date it is due and not done:
 * - before the day settles (1 AM next morning): met if the data already says so, else waiting;
 * - after: met or missed from the data. Fitbit sources need data fetched after the settle time
 *   (`fitbitFinalAt` is the later of the row's fetch time and this device's last good sync),
 *   otherwise waiting. Phone times wait for the next morning's message, which carries the night's
 *   half. A workout with none finished is missed; no data at all is waiting.
 */
export function autoState(args: {
  auto: HabitAuto
  facts: DayFacts
  goals: AutoGoals
  date: string
  now: Date
  /** The latest moment Fitbit data is known to have been fetched (ISO), or null. */
  fitbitFinalAt: string | null
}): AutoState {
  const states = autoParts(args.auto).map((part) => partState({ ...args, part }))
  // Every source must be met: one missed misses the habit; otherwise any still waiting waits.
  if (states.includes('missed')) return 'missed'
  if (states.every((s) => s === 'met')) return 'met'
  return 'waiting'
}

/** autoState for one source. */
export function partState(args: {
  part: HabitAutoPart
  facts: DayFacts
  goals: AutoGoals
  date: string
  now: Date
  fitbitFinalAt: string | null
}): AutoState {
  const { part, facts, goals, date, now, fitbitFinalAt } = args
  const met = partMet(part, facts, goals)
  if (met === true) return 'met'
  if (!isSettled(date, now)) return 'waiting'
  if (part.source === 'workout') return 'missed'
  if (FITBIT_SOURCES.has(part.source)) {
    const settledAt = settleInstant(date).getTime()
    if (!fitbitFinalAt || Date.parse(fitbitFinalAt) < settledAt) return 'waiting'
  }
  return met === false ? 'missed' : 'waiting'
}

const localDate = (iso: string): string => {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The facts for each date (oldest to newest, contiguous or not) and the goals. */
export async function loadFacts(
  dates: string[],
): Promise<{ facts: Map<string, DayFacts>; goals: AutoGoals }> {
  const db = lifeDb()
  const sorted = [...dates].sort()
  const first = sorted[0] as string
  const last = sorted[sorted.length - 1] as string
  const [healthRows, sessions, txs, profiles, phone] = await Promise.all([
    db.health_day.where('date').between(first, last, true, true).toArray(),
    db.workout_session.toArray(),
    db.money_transaction.where('date').between(first, `${last}~`, true, true).toArray(),
    db.profile.toArray(),
    phoneTimes(),
  ])
  const health = new Map<string, HealthDay>(healthRows.filter(isLive).map((r) => [r.date, r]))
  const finished = new Set(
    sessions
      .filter((s: WorkoutSession) => isLive(s) && s.finished_at !== null)
      .map((s) => localDate(s.finished_at as string)),
  )
  const spent = new Map<string, Set<string>>()
  for (const t of txs as MoneyTransaction[]) {
    if (!isLive(t) || t.kind !== 'expense' || !t.category_id) continue
    const key = t.date.slice(0, 10)
    const set = spent.get(key) ?? new Set<string>()
    set.add(t.category_id)
    spent.set(key, set)
  }
  const facts = new Map<string, DayFacts>()
  for (const date of dates) {
    const h = health.get(date)
    facts.set(date, {
      date,
      workout: finished.has(date),
      asleepMinutes: h?.sleep_minutes_asleep ?? null,
      steps: h?.steps ?? null,
      proteinG: h?.protein_g ?? null,
      spentCategoryIds: spent.get(date) ?? new Set(),
      phone: phone[date],
      fitbitFetchedAt: h?.fetched_at ?? null,
    })
  }
  const profile = profiles.find(isLive) as Profile | undefined
  return {
    facts,
    goals: {
      stepsGoal: profile?.steps_goal ?? DEFAULT_STEPS_GOAL,
      proteinGoal: profile?.goal_protein_g ?? null,
    },
  }
}

/** When this device last synced Fitbit successfully (ISO), or null. */
let cachedSync: string | null = null

/**
 * meta is outside the repo's transactions, and awaiting a read outside the current transaction
 * lets IndexedDB commit it early (real browsers, not fake-indexeddb). So inside a transaction this
 * returns the value last read outside one; callers that score in a transaction warm it first.
 */
export async function lastFitbitSync(): Promise<string | null> {
  if (Dexie.currentTransaction) return cachedSync
  const row = await lifeDb()
    .meta.get(HEALTH_STATUS_KEY)
    .catch(() => undefined)
  cachedSync = (row?.value as { okAt?: string } | undefined)?.okAt ?? null
  return cachedSync
}

/** The later of two ISO instants (either may be null). */
const later = (a: string | null | undefined, b: string | null | undefined): string | null => {
  if (!a) return b ?? null
  if (!b) return a
  return Date.parse(a) >= Date.parse(b) ? a : b
}

/**
 * For a date: each auto habit that is due-able and not done (and not set by a tap, set aside or
 * marked missed), with where it stands. Habits outside this map are decided by the owner.
 */
export async function autoStates(
  date: string,
  habits: Habit[],
  logs: HabitLog[],
  now: Date = new Date(),
): Promise<Map<string, AutoState>> {
  const out = new Map<string, AutoState>()
  const auto = habits.filter(isAutoHabit)
  if (auto.length === 0) return out
  const [{ facts, goals }, synced] = await Promise.all([loadFacts([date]), lastFitbitSync()])
  const dayFacts = facts.get(date) as DayFacts
  const fitbitFinalAt = later(dayFacts.fitbitFetchedAt, synced)
  for (const habit of auto) {
    const log = logs.find((l) => l.habitId === habit.id && l.date === date)
    if (log?.completed || log?.excused || log?.missed || log?.setBy === 'user') continue
    out.set(
      habit.id as string,
      autoState({
        auto: habit.auto as HabitAuto,
        facts: dayFacts,
        goals,
        date,
        now,
        fitbitFinalAt,
      }),
    )
  }
  return out
}
