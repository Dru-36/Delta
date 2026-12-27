import { useState } from 'react'
import { ActionList, Sheet } from '../../components/Sheet'
import { PAUSE_KINDS, PAUSE_LABEL } from '../../life/data/dayRules'
import { pauseDay, unpauseDay } from '../../life/services/days'
import { useRounds } from '../../life/services/game'
import {
  useDay,
  useHabits,
  useSettings,
  useTodayHabits,
  useWonRun,
} from '../../life/services/queries'
import { todayISODate } from '../../life/shared/lib/money'
import { useCopy } from '../../themes/look'
import { attempt } from '../habits/HabitControls'
import { useDayOff } from '../dayoff/useDayOff'
import { bandView, holdText, shownState } from '../habits/habitView'
import { useReviewState } from '../review/useReviewState'

/**
 * What every look's day card reads and does, so a costume only draws it: today's habits as rounds,
 * the band's headline and sub-line, when the review opens, the open days to finish (`review`), and
 * pausing or resuming today. Null while loading.
 */
export function useMatchDay() {
  const today = todayISODate()
  const game = useCopy().game
  const habits = useHabits()
  const day = useDay(today)
  const rounds = useRounds(today)
  const todays = useTodayHabits(today)
  const off = useDayOff(today)
  const run = useWonRun(today)
  const settings = useSettings()
  const review = useReviewState()
  const [pausing, setPausing] = useState(false)
  if (!habits || !day || !rounds || !todays) return null
  const onHold = todays.filter((s) => s.excused && !s.completed)
  const hold = { count: onHold.length, kind: off?.on?.kind ?? onHold[0]?.excused }
  const reviewHour = settings?.reviewStartHour ?? 20
  const view = bandView({
    state: shownState(day.state, hold),
    due: day.habitsDue,
    done: day.habitsDone,
    paused: day.record?.paused ?? hold.kind,
    run: run?.run ?? 0,
  })
  return {
    today,
    game,
    habits,
    day,
    rounds,
    reviewHour,
    view,
    /** Habits paused today: shown, never counted. */
    onHold,
    holdText: day.state === 'pending' ? holdText(hold) : '',
    left: day.habitsDue - day.habitsDone,
    paused: day.state === 'paused',
    review,
    pausing,
    setPausing,
    resume: () => void attempt(() => unpauseDay(today)),
  }
}

/** The "Pause today" sheet: pick why, and today is set aside without breaking the run. */
export function PauseSheet({
  open,
  onClose,
  today,
}: {
  open: boolean
  onClose: () => void
  today: string
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Pause today">
      <p className="px-5 pb-1 text-[13px] text-muted">
        Not scored, and your run carries on. Habits not yet done today are set aside.
      </p>
      <ActionList
        actions={PAUSE_KINDS.map((kind) => ({
          label: PAUSE_LABEL[kind],
          onClick: () => {
            onClose()
            void attempt(() => pauseDay(today, kind))
          },
        }))}
      />
    </Sheet>
  )
}
