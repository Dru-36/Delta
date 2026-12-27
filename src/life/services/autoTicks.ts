/**
 * Auto ticks: habits that tick themselves from data. A habit's `auto` names the source: a finished
 * workout, last night's Fitbit sleep, steps, protein from the food log, the phone's first unlock and
 * last use, or no spend in chosen money categories. evaluateAutoHabits(date) works each one out for a date and writes the log through the
 * habit service with setBy 'auto'.
 *
 * Rules: a tap always wins (a log set by 'user' is never touched); only today and the days still in
 * grace are looked at; data can tick a day late (Fitbit syncing next morning) and can win a day that
 * was closed as lost; only no-spend unticks, and only while the day is open (not reviewed).
 *
 * startAutoTicks() runs it for the open days now, when the app comes back to the foreground, and
 * after any local write (a finished workout, a health sync, a money entry), debounced.
 */
import { onLocalWrite } from '../../db/repo'
import { canLogDate, oldestOpenDate } from '../data/dayRules'
import { isDueOnDate, indexLogsByDate } from '../features/habits/habitMetrics'
import { autoParts, type HabitAuto, type HabitLog } from '../features/habits/types'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate, toISODate } from '../shared/lib/money'
import { autoMet, isAutoHabit, loadFacts, partMet, type DayFacts } from './autoFacts'
import { applyDayOffs } from './dayOffs'
import { scoreFinishedDays } from './days'
import { upsertHabitLog } from './habits'
import { captureSnapshot, refreshCapture } from './moneyCapture'
import { onPhoneTimes, phoneTimes } from './phoneTimes'
import { phoneUse } from './phoneUse'
import { getSettings } from './settings'
import { allHabits, allLogs, getDay, isLive, lifeDb } from './store'

export {
  autoMet,
  DEFAULT_SLEEP_HOURS,
  DEFAULT_STEPS_GOAL,
  type AutoGoals,
  type DayFacts,
} from './autoFacts'

/** The weekdays (0 = Sunday) of the active routines, sorted: the default for a workout habit. */
export function weekdaysOf(routines: { weekdays: number[] }[]): number[] {
  return [...new Set(routines.flatMap((r) => r.weekdays))].sort((a, b) => a - b)
}

/** Train days: the union of the active routines' weekdays. Empty when no routine has any. */
export async function trainDays(): Promise<number[]> {
  const routines = (await lifeDb().synced('routine').toArray()).filter(
    (r) => isLive(r) && !r.archived,
  )
  return weekdaysOf(routines)
}

/** Today and the days still in grace, oldest first. */
export function openDates(today: string = todayISODate()): string[] {
  const out: string[] = []
  for (let d = oldestOpenDate(today); d <= today; d = shiftISODate(d, 1)) out.push(d)
  return out
}

/**
 * Works out every auto habit for one date (default: today and each open day) and writes the ticks
 * the data supports. Idempotent: nothing is written when the log already says the same.
 * @returns the number of logs written
 */
export async function evaluateAutoHabits(
  date?: string,
  today: string = todayISODate(),
): Promise<number> {
  const dates = (date ? [date] : openDates(today)).filter((d) => canLogDate(d, today))
  if (dates.length === 0) return 0
  // A paused habit is marked before the data is looked at, so Fitbit can't tick or lose it.
  await applyDayOffs(today)
  const habits = (await allHabits()).filter(isAutoHabit)
  if (habits.length === 0) return 0
  const [logs, { facts, goals }] = await Promise.all([allLogs(), loadFacts(dates)])
  let written = 0
  for (const habit of habits) {
    const own: HabitLog[] = logs.filter((l) => l.habitId === habit.id)
    const byDate = indexLogsByDate(own)
    for (const d of dates) {
      const log = byDate.get(d)
      if (log?.setBy === 'user' || log?.excused) continue
      // A missed mark is the user's (the review); data does not undo it.
      if (log?.missed) continue
      const met = autoMet(habit.auto as HabitAuto, facts.get(d) as DayFacts, goals)
      if (met === true) {
        if (log?.completed) continue
        if (!isDueOnDate(habit, d, byDate)) continue
        await upsertHabitLog(habit.id as string, d, { completed: true, setBy: 'auto' })
        written += 1
      } else if (
        met === false &&
        log?.completed &&
        // Only a no-spend source can turn false after a tick (an expense logged later).
        autoParts(habit.auto).some(
          (part) =>
            part.source === 'no_spend' && partMet(part, facts.get(d) as DayFacts, goals) === false,
        )
      ) {
        // An expense came in after the tick: take it back, while the day is still open.
        if ((await getDay(d))?.reviewAt) continue
        await upsertHabitLog(habit.id as string, d, { completed: false, setBy: 'auto' })
        written += 1
      }
    }
  }
  return written
}

let started = false
let running = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

async function runNow(): Promise<void> {
  if (running) {
    again = true
    return
  }
  running = true
  try {
    await evaluateAutoHabits()
  } catch {
    // Signed out, or a day closed under us: the next write or foreground tries again.
  } finally {
    running = false
  }
  if (again) {
    again = false
    schedule()
  }
}

function schedule(delayMs = 800): void {
  clearTimeout(timer)
  timer = setTimeout(() => void runNow(), delayMs)
}

/** The phone's day starts here: MacroDroid reports the first unlock from 04:00. */
const PHONE_DAY_HOUR = 4
/** While this morning's message is missing and the app is open, look again this often. */
const PHONE_RETRY_MS = 2 * 60_000
let phoneTimer: ReturnType<typeof setTimeout> | undefined

const usesPhoneTimes = async () =>
  (await allHabits()).some(
    (h) => isAutoHabit(h) && autoParts(h.auto).some((part) => part.source === 'phone_times'),
  )

/**
 * Collects this morning's phone times from the inbox when a habit needs them and they aren't here
 * yet. Resolves with whether they are still missing.
 */
export async function collectPhoneTimes(
  now: Date = new Date(),
  refresh: (url: string) => Promise<unknown> = refreshCapture,
): Promise<boolean> {
  if (now.getHours() < PHONE_DAY_HOUR) return false
  if (!(await usesPhoneTimes())) return false
  const today = toISODate(now)
  if ((await phoneTimes())[today]?.up !== undefined) return false
  const url = (await getSettings()).captureUrl?.trim()
  if (!url) return false
  await refresh(url)
  return (await phoneTimes())[today]?.up === undefined
}

/** The phone sends its use once in each clock hour, on an unlock; until it's here, ask this often. */
const PHONE_USE_EVERY_MS = 2 * 60_000
let phoneUseTimer: ReturnType<typeof setTimeout> | undefined

/**
 * Collects the phone's use for the Phone card, once the phone sends it or a habit uses phone times.
 * Resolves with whether it is worth looking again while the app stays open.
 */
export async function collectPhoneUse(
  now: Date = new Date(),
  refresh: (url: string) => Promise<unknown> = refreshCapture,
): Promise<boolean> {
  const url = (await getSettings()).captureUrl?.trim()
  if (!url) return false
  const { asOf } = await phoneUse()
  if (asOf === null && !(await usesPhoneTimes())) return false
  const hour = (at: Date) => new Date(at).setMinutes(0, 0, 0)
  const here = asOf !== null && hour(new Date(asOf)) >= hour(now)
  const justAsked = now.getTime() - captureSnapshot().fetchedAt < PHONE_USE_EVERY_MS / 2
  if (!here && !justAsked) await refresh(url)
  return true
}

function watchPhoneUse(): void {
  clearTimeout(phoneUseTimer)
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  const again = () => {
    phoneUseTimer = setTimeout(watchPhoneUse, PHONE_USE_EVERY_MS)
  }
  collectPhoneUse().then((more) => more && again(), again)
}

/** The morning's times first: when they are fetched, the phone's use comes with them. */
function watchPhone(): void {
  watchPhoneTimes().finally(watchPhoneUse)
}

function watchPhoneTimes(): Promise<void> {
  clearTimeout(phoneTimer)
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden')
    return Promise.resolve()
  const again = () => {
    phoneTimer = setTimeout(() => void watchPhoneTimes(), PHONE_RETRY_MS)
  }
  // Offline or signed out: look again later.
  return collectPhoneTimes().then((missing) => {
    if (missing) again()
  }, again)
}

/** New phone times can finish yesterday, or settle it as missed. */
async function phoneTimesArrived(): Promise<void> {
  await evaluateAutoHabits()
  await scoreFinishedDays()
}

/**
 * Starts the engine once: now, on each return to the foreground and after every local write
 * (finishing a workout, a health sync, a money entry). Its own writes re-run it once more, which
 * finds nothing to do.
 */
export function startAutoTicks(): void {
  if (started) return
  started = true
  schedule(0)
  onLocalWrite(() => schedule())
  onPhoneTimes(() => void phoneTimesArrived().catch(() => undefined))
  watchPhone()
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return
      schedule(0)
      watchPhone()
    })
}
