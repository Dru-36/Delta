/**
 * Day service: the day record (life_day) and its verdict. A day is won when every habit it
 * committed to is done, lost when not, unscored when nothing was due, and open for GRACE_DAYS after
 * it ends so habits can be logged late. Public: ensureDay / getDay (the record), startDay,
 * closeDayReview (the evening review), setNonNegotiableDone, scoreFinishedDays and applyVerdictRule
 * (stamp finished days from habit logs), rescoreDay / rescoreOpenDays / daysToFinish / habitScore
 * (re-decide after a late change), pauseDay / unpauseDay (set a whole day aside), dayNumber,
 * lateDayLine, monthRecord. Every write goes through the repo. Behaviour follows Arc's dayService.
 * Not carried over: the finance-bound parts (computeSafeToSpend, saveDayPlanItems, ensurePlanned).
 */
import {
  canLogDate,
  GRACE_DAYS,
  isInGrace,
  MAX_NON_NEGOTIABLES,
  rescoredVerdict,
  SETTLE_HOUR,
  stampVerdict,
  wonRun,
  type DayRecord,
  type NonNegotiable,
  type PauseKind,
} from '../data/dayRules'
import { isBucket, isBucketMiss } from '../data/missBuckets'
import { isExactMiss, isMissCause } from '../data/missReasons'
import { todayStatusFromRows } from '../features/habits/habitMetrics'
import { formatShortDate, shiftISODate } from '../shared/lib/dates'
import { monthDateRange, todayISODate } from '../shared/lib/money'
import { lastFitbitSync } from './autoFacts'
import { applyDayOffs, endDayOff, wholeDayOff } from './dayOffs'
import { daysToFinish, habitScore, rescoreDay, rescoreOpenDays, scoreFrom } from './dayStore'
import { setHabitExcused } from './habits'
import { phoneTimes } from './phoneTimes'
import { ensureSettings, updateSettings } from './settings'
import { allBlocks, allDays, allHabits, allLogs, getDay, lifeRepo, saveDay } from './store'

export { daysToFinish, getDay, habitScore, rescoreDay, rescoreOpenDays }
export type { DayToFinish } from './dayStore'

/** A blank day record for a date. */
const blankDay = (date: string): DayRecord => ({
  date,
  nonNegotiables: [],
  safeToSpendPaise: 0,
  misses: [],
})

/** The day record for a date, created blank when there is none. */
export async function ensureDay(date: string): Promise<DayRecord> {
  return lifeRepo().transact(async () => (await getDay(date)) ?? saveDay(blankDay(date)))
}

/** Starts a day: saves its written non-negotiables and the money line it opens on. */
export async function startDay(args: {
  date: string
  nonNegotiables: NonNegotiable[]
  safeToSpendPaise: number
}): Promise<void> {
  // Habits due that day are non-negotiables too, so a day may start with no written ones.
  if (args.nonNegotiables.length > MAX_NON_NEGOTIABLES)
    throw new Error(`At most ${MAX_NON_NEGOTIABLES} non-negotiables.`)
  await lifeRepo().transact(async () => {
    const existing = await getDay(args.date)
    await saveDay({
      ...existing,
      date: args.date,
      planAt: new Date().toISOString(),
      nonNegotiables: args.nonNegotiables
        .map((item) => ({ ...item, text: item.text.trim() }))
        .filter((item) => item.text),
      safeToSpendPaise: args.safeToSpendPaise,
      misses: existing?.misses ?? [],
    })
  })
}

/**
 * Closes the day from the evening review: every miss needs a reason (a bucket with one of its
 * reasons; the older cause + exact reason shape is still accepted). The verdict follows the habits
 * due and done passed in: won when all are done; still pending when all that is left is auto habits
 * waiting on data (they settle at 1 AM); otherwise lost.
 */
export async function closeDayReview(args: {
  date: string
  nonNegotiables: NonNegotiable[]
  misses: DayRecord['misses']
  habitsDue: number
  habitsDone: number
  /** Auto habits left on Wait. */
  autoWaiting?: number
  /** Auto habits that already settled as missed. */
  autoMissed?: number
}): Promise<DayRecord> {
  const untagged = args.nonNegotiables.filter(
    (item) => !item.done && !args.misses.some((miss) => miss.refId === item.id),
  )
  if (untagged.length) throw new Error('Tag a reason for every miss.')
  // New misses use the bucket list: a bucket plus one of its reasons.
  if (args.misses.some((miss) => isBucket(miss.reason) && !isBucketMiss(miss)))
    throw new Error('Pick a reason for every miss.')
  if (args.misses.some((miss) => isMissCause(miss.reason) && !isExactMiss(miss)))
    throw new Error('Pick the exact reason for every miss.')
  return lifeRepo().transact(async () => {
    const existing = (await getDay(args.date)) ?? {
      ...blankDay(args.date),
      nonNegotiables: args.nonNegotiables,
    }
    const reviewAt = new Date().toISOString()
    const next = rescoredVerdict(
      { reviewAt },
      {
        due: args.habitsDue,
        done: args.habitsDone,
        autoWaiting: args.autoWaiting,
        autoMissed: args.autoMissed,
      },
    )
    return saveDay({
      ...existing,
      date: args.date,
      nonNegotiables: args.nonNegotiables,
      reviewAt,
      misses: args.misses,
      verdict: next?.verdict,
      verdictReason: next?.verdictReason,
      unscored: next?.unscored,
    })
  })
}

/**
 * The verdict rule's version. 2 = habits alone decide the day (6 Nov 2026). When the synced
 * settings row is behind, every past day is re-scored once.
 */
export const VERDICT_RULE_VERSION = 2

/**
 * Re-scores every finished, unpaused day by the current rule, from its habit logs. Returns how
 * many verdicts changed. Days with no record are left as they are (the daily scoring fills the
 * last two weeks).
 */
export async function rescoreAllDays(today: string = todayISODate()): Promise<number> {
  return lifeRepo().transact(async () => {
    const [days, habits, logs, blocks] = await Promise.all([
      allDays(),
      allHabits(),
      allLogs(),
      allBlocks(),
    ])
    let changed = 0
    for (const day of days) {
      if (day.date >= today || day.paused) continue
      const score = scoreFrom(
        habits,
        logs,
        blocks.filter((block) => block.date === day.date),
        day.date,
      )
      const stamped = stampVerdict(score.due, score.done)
      if (day.verdict === stamped.verdict && Boolean(day.unscored) === Boolean(stamped.unscored))
        continue
      await saveDay({
        ...day,
        verdict: stamped.verdict,
        verdictReason: stamped.reason,
        unscored: stamped.unscored,
        priorVerdict: { verdict: day.verdict, reason: day.verdictReason },
      })
      changed += 1
    }
    return changed
  })
}

let ruleRun: Promise<number> | null = null

/**
 * Brings past verdicts up to the current rule (once per account: the version is saved in the
 * synced settings), then scores any finished day still without a verdict. Call it only once synced
 * data has arrived. Returns how many past verdicts the one-time rescore changed (0 when it didn't
 * run).
 */
export function applyVerdictRule(today: string = todayISODate()): Promise<number> {
  ruleRun ??= (async () => {
    let changed = 0
    const settings = await ensureSettings()
    if ((settings.verdictRule ?? 1) < VERDICT_RULE_VERSION) {
      changed = await rescoreAllDays(today)
      await updateSettings({ verdictRule: VERDICT_RULE_VERSION })
    }
    // Days still in grace: auto-stamped losses go back to pending, synced late logs are picked up.
    await rescoreOpenDays(today)
    await scoreFinishedDays(today)
    return changed
  })().finally(() => {
    ruleRun = null
  })
  return ruleRun
}

/** How far back a launch looks for finished days that were never scored. */
const SCORE_LOOKBACK_DAYS = 14

/**
 * Scores every finished day that has no verdict yet, from its habit logs: ticking the habits is
 * the review. From 1 AM the next morning (SETTLE_HOUR) a complete day is stamped won (or unscored
 * when nothing was due), and a day whose auto habit settled as missed is stamped lost. Otherwise
 * an incomplete day stays pending while it is in grace (GRACE_DAYS), so it can still be logged
 * late; once the grace window closes it is stamped from whatever was logged. Paused and
 * already-scored days are left alone, as is everything before the first day this device has a
 * record of (a new, not-yet-synced device must not stamp days the cloud already holds).
 */
export async function scoreFinishedDays(
  today: string = todayISODate(),
  now: Date = new Date(),
): Promise<void> {
  // Days off first: a day the app was not opened on is scored with its habits paused.
  await applyDayOffs(today)
  if (now.getHours() < SETTLE_HOUR) return
  // Read outside the transaction below (see lastFitbitSync).
  await Promise.all([lastFitbitSync(), phoneTimes()])
  await lifeRepo().transact(async () => {
    const first = (await allDays()).map((day) => day.date).sort()[0]
    if (!first) return
    for (let back = SCORE_LOOKBACK_DAYS; back >= 1; back -= 1) {
      const date = shiftISODate(today, -back)
      if (date < first) continue
      const day = await getDay(date)
      if (day?.verdict || day?.paused || day?.unscored) continue
      const score = await habitScore(date, now)
      const stamped = isInGrace(date, today)
        ? (() => {
            const next = rescoredVerdict(day, score)
            return { verdict: next?.verdict, reason: next?.verdictReason, unscored: next?.unscored }
          })()
        : stampVerdict(score.due, score.done)
      if (!stamped.verdict && !stamped.unscored) continue
      await saveDay({
        ...day,
        date,
        nonNegotiables: day?.nonNegotiables ?? [],
        safeToSpendPaise: day?.safeToSpendPaise ?? 0,
        misses: day?.misses ?? [],
        verdict: stamped.verdict,
        verdictReason: stamped.reason,
        unscored: stamped.unscored,
      })
    }
  })
}

/** Habits can be logged for today and any day still in grace. */
export function canEditDate(iso: string, today: string = todayISODate()): boolean {
  return canLogDate(iso, today)
}

/** The days recorded in a month, with how many were won and lost. */
export async function monthRecord(
  year: number,
  monthIndex: number,
): Promise<{ won: number; lost: number; days: DayRecord[] }> {
  const { start, end } = monthDateRange(year, monthIndex)
  const days = (await allDays()).filter((row) => row.date >= start && row.date <= end)
  return {
    won: days.filter((row) => row.verdict === 'won').length,
    lost: days.filter((row) => row.verdict === 'lost').length,
    days,
  }
}

/** Ticks a non-negotiable on a day's plan. */
export async function setNonNegotiableDone(
  date: string,
  itemId: string,
  done: boolean,
): Promise<void> {
  await lifeRepo().transact(async () => {
    const day = await getDay(date)
    if (!day) return
    await saveDay({
      ...day,
      nonNegotiables: day.nonNegotiables.map((item) =>
        item.id === itemId ? { ...item, done } : item,
      ),
    })
  })
}

/**
 * Day number in the owner's story: days since the first day they actually planned or reviewed,
 * plus one. Auto-lost days alone do not start the count.
 */
export async function dayNumber(today: string = todayISODate()): Promise<number> {
  const first = (await allDays())
    .filter((row) => row.planAt || row.reviewAt)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  if (!first || first.date > today) return 1
  const ms = Date.parse(`${today}T12:00:00`) - Date.parse(`${first.date}T12:00:00`)
  return Math.round(ms / 86400000) + 1
}

/**
 * Pauses a whole day (rest, sick, travel): no verdict, the won-day run steps over it, and every
 * habit due that day and not yet done is excused.
 */
export async function pauseDay(date: string, kind: PauseKind): Promise<void> {
  await lifeRepo().transact(async () => {
    const existing = await getDay(date)
    await saveDay({
      ...existing,
      date,
      nonNegotiables: existing?.nonNegotiables ?? [],
      safeToSpendPaise: existing?.safeToSpendPaise ?? 0,
      misses: [],
      paused: kind,
      verdict: undefined,
      verdictReason: undefined,
      unscored: undefined,
      reviewAt: undefined,
    })
    const [habits, logs] = await Promise.all([allHabits(), allLogs()])
    for (const row of todayStatusFromRows(habits, logs, date)) {
      if (row.due && !row.completed && row.habit.id) await setHabitExcused(row.habit.id, date, kind)
    }
  })
}

/**
 * Takes a pause back: the day is open again and its habits are due again. A day a day off paused
 * whole ends that day off ("I'm back"); habits a day off pauses on their own stay paused.
 */
export async function unpauseDay(date: string): Promise<void> {
  const off = await wholeDayOff(date)
  if (off) {
    await endDayOff(off.id, date)
    return
  }
  await lifeRepo().transact(async () => {
    const existing = await getDay(date)
    if (existing) await saveDay({ ...existing, paused: undefined })
    for (const log of (await allLogs()).filter((row) => row.date === date)) {
      if (log.excused) await setHabitExcused(log.habitId, date, null)
    }
    await rescoreDay(date)
  })
  await applyDayOffs()
}

/**
 * One line on where a day stands after a late log, for the toast:
 * "Wed 25 Nov is won. Run: 13 days." or "Wed 25 Nov: 2 of 4 done. Open until Sun 29 Nov."
 */
export async function lateDayLine(date: string, today: string = todayISODate()): Promise<string> {
  const [day, score, days] = await Promise.all([getDay(date), habitScore(date), allDays()])
  const label = formatShortDate(date)
  if (day?.verdict === 'won') {
    const run = wonRun(days, today)
    return `${label} is won. Run: ${run} ${run === 1 ? 'day' : 'days'}.`
  }
  if (day?.verdict === 'lost') return `${label} stays lost: ${score.done} of ${score.due} done.`
  if (day?.paused || day?.unscored || score.due === 0) return `${label} saved.`
  const last = shiftISODate(date, GRACE_DAYS)
  return `${label}: ${score.done} of ${score.due} done. Open until ${formatShortDate(last)}.`
}

/** Saves the owner's one-sentence standard. */
export async function saveCreed(creed: string): Promise<void> {
  await updateSettings({ creed: creed.trim() })
}
