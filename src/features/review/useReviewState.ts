/**
 * What the evening review shows outside its own screen, in one hook all three looks read: whether
 * the review button is on (window open, today pending), how many habits need the owner and how many
 * are still syncing, every open day to finish (not just the newest), the Settled overnight line
 * and the badge count. It re-runs when habits, logs, days, health data or the clock minute change.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { REVIEW_WINDOW_HOURS, reviewWindowOpen } from '../../life/data/dayRules'
import { isAutoHabit, loadFacts } from '../../life/services/autoFacts'
import { daysToFinish, habitScore } from '../../life/services/days'
import { getSettings } from '../../life/services/settings'
import { allHabits, getDay } from '../../life/services/store'
import { shiftISODate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import {
  badgeCount,
  dayLabel,
  liveValue,
  overnightDetail,
  overnightShows,
  partRows,
  partsLine,
  partsSub,
  reviewBandLine,
  type FinishRow,
} from './reviewView'

/** The current time, refreshed each minute. */
export function useMinute(): number {
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 60_000))
  useEffect(() => {
    const id = setInterval(() => setTick(Math.floor(Date.now() / 60_000)), 60_000)
    return () => clearInterval(id)
  }, [])
  return tick
}

export interface ReviewState {
  today: string
  startHour: number
  /** The window is open and today is pending: the review button shows. */
  windowOpen: boolean
  /** The review button shows: the window is open and the day still needs the owner (or a close). */
  showReview: boolean
  needs: number
  syncing: number
  /** The button's label and the band's sub line while the window is open. */
  button: string
  sub: string
  /** Open days to finish, oldest first, today last once its window has closed. */
  openDays: FinishRow[]
  overnight: { date: string; label: string; verdict: 'won' | 'lost'; detail: string } | null
  /** The Habits tab's badge. */
  badge: number
  /** Today's live progress for each auto habit with data: "Workout ✓ · 6,240 / 7,500". */
  autoLines: Record<string, AutoLine>
}

/** How Today shows an auto habit's progress. */
export interface AutoLine {
  text: string
  /** 0 to 1, for the bar. */
  ratio: number
  /** "1 of 2 parts met · 1,260 steps to go", for a habit with several sources. */
  sub?: string
}

export function useReviewState(): ReviewState | undefined {
  const tick = useMinute()
  return useLiveQuery(async (): Promise<ReviewState> => {
    const now = new Date()
    const hour = now.getHours()
    const today = todayISODate()
    const settings = await getSettings()
    const startHour = settings.reviewStartHour ?? 20
    const windowEnd = startHour + REVIEW_WINDOW_HOURS
    const [day, score] = await Promise.all([getDay(today), habitScore(today, now)])
    const pending = !day?.paused && !day?.verdict && !day?.unscored && score.due > 0
    const includeToday = pending && hour >= windowEnd && score.toDecide > 0
    const days = await daysToFinish(today, { includeToday, now })
    const openDays: FinishRow[] = days.map((d) => ({
      date: d.date,
      toDecide: d.toDecide,
      lost: d.lost,
      closesTonight: d.closesTonight,
      isToday: d.date === today,
    }))
    const line = reviewBandLine(score.toDecide, score.autoWaiting)

    let overnight: ReviewState['overnight'] = null
    if (overnightShows(hour)) {
      const yesterday = shiftISODate(today, -1)
      const [yDay, habits] = await Promise.all([getDay(yesterday), allHabits()])
      const auto = habits.filter(isAutoHabit)
      if ((yDay?.verdict === 'won' || yDay?.verdict === 'lost') && auto.length > 0) {
        const { facts, goals } = await loadFacts([yesterday])
        overnight = {
          date: yesterday,
          label: dayLabel(yesterday),
          verdict: yDay.verdict,
          detail: facts.has(yesterday) ? overnightDetail(auto, facts.get(yesterday)!, goals) : '',
        }
      }
    }
    const autoLines: Record<string, AutoLine> = {}
    const autoHabits = (await allHabits()).filter(isAutoHabit)
    if (autoHabits.length > 0) {
      const { facts, goals } = await loadFacts([today])
      const f = facts.get(today)
      for (const habit of f ? autoHabits : []) {
        const rows = partRows(habit, f!, goals)
        if (rows) {
          autoLines[habit.id as string] = {
            text: partsLine(rows),
            ratio: rows.filter((r) => r.met).length / rows.length,
            sub: partsSub(rows),
          }
          continue
        }
        const live = liveValue(habit, f!, goals)
        if (live)
          autoLines[habit.id as string] = {
            text: `${live.value} / ${live.goal}`,
            ratio: live.ratio,
          }
      }
    }
    return {
      autoLines,
      today,
      startHour,
      windowOpen: pending && reviewWindowOpen(hour, startHour),
      showReview:
        pending && reviewWindowOpen(hour, startHour) && (score.toDecide > 0 || !day?.reviewAt),
      needs: score.toDecide,
      syncing: score.autoWaiting,
      button: line.button,
      sub: line.sub,
      openDays,
      overnight,
      badge: badgeCount({
        openDays,
        todayToDecide: pending ? score.toDecide : 0,
        hour,
        startHour,
        todayInList: includeToday,
      }),
    }
  }, [tick])
}
