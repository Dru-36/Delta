import {
  useDay,
  useHabits,
  useSettings,
  useTodayHabits,
  useWonRun,
} from '../../life/services/queries'
import { todayISODate } from '../../life/shared/lib/money'
import { useReviewState } from '../review/useReviewState'
import { useDayOff } from '../dayoff/useDayOff'
import { closesTonightLine, reviewPhase } from './dayTile'
import { bandView, holdText, shownState } from './habitView'

/**
 * What the day tile says and does in Lab's words, so each layout only draws it: today's habits, the
 * verdict's headline, the line under it, and when the review opens. Null while loading.
 */
export function useDayTile() {
  const today = todayISODate()
  const habits = useHabits()
  const day = useDay(today)
  const todays = useTodayHabits(today)
  const run = useWonRun(today)
  const settings = useSettings()
  const review = useReviewState()
  const off = useDayOff(today)
  if (!habits || !day || !todays) return null
  const onHold = todays.filter((s) => s.excused && !s.completed)
  const hold = { count: onHold.length, kind: off?.on?.kind ?? onHold[0]?.excused }
  const view = bandView({
    state: shownState(day.state, hold),
    due: day.habitsDue,
    done: day.habitsDone,
    paused: day.record?.paused ?? hold.kind,
    run: run?.run ?? 0,
  })
  const pending = day.state === 'pending'
  const left = day.habitsDue - day.habitsDone
  const phase = reviewPhase(review)
  const toGo = left === 1 ? '1 to go' : `${left} to go`
  return {
    today,
    habits,
    day,
    todays,
    run,
    review,
    view,
    pending,
    left,
    toGo,
    paused: day.state === 'paused',
    /** Habits paused today: shown, never counted. */
    onHold,
    /** The habits still to do. */
    open: todays.filter((s) => s.due && !s.completed),
    headline: pending ? `${day.habitsDone} of ${day.habitsDue} done` : view.headline,
    sub:
      pending && phase
        ? `${toGo} · review ${phase.open ? `till ${phase.till}` : `at ${phase.opens}`}${holdText(hold)}`
        : view.sub,
    warning: closesTonightLine(review),
    reviewHour: settings?.reviewStartHour,
  }
}

export type DayTile = NonNullable<ReturnType<typeof useDayTile>>
