import type { DayOff } from '../../life/data/dayOff'
import { autoParts } from '../../life/features/habits/types'
import { useHabits } from '../../life/services/queries'
import { todayISODate } from '../../life/shared/lib/money'
import { useActivityDay } from '../health/useTodayHealth'
import { habitArea } from './startingPauses'

/** In the training card on a day off: the streak on hold, what is paused, and that steps can't hurt. */
export function OnHoldTraining({
  off,
  date,
  streak,
}: {
  off: DayOff
  date: string
  streak: number
}) {
  const habits = useHabits()
  const steps = useActivityDay(date)?.a.steps
  if (!habits) return null
  const training = habits.filter(
    (h) => off.habits.includes(h.id as string) && habitArea(h) === 'move',
  )
  const names = training.map((h) => h.name)
  const byFitbit = training.some((h) => autoParts(h.auto).some((p) => p.source === 'steps'))
  const isToday = date === todayISODate()
  return (
    <div className="pb-1">
      <p className="text-[15px] font-semibold">
        {names.length === 0
          ? 'Training is on hold'
          : `${names.join(' and ')} ${names.length === 1 ? 'is' : 'are'} paused`}
      </p>
      <p className="tabular text-[13px] text-muted">
        {steps != null && `${steps.toLocaleString('en-GB')} steps${isToday ? ' so far' : ''}. `}
        {byFitbit && "Fitbit won't count them against you. "}
        {streak > 0 && `Workout streak ${streak}, on hold.`}
      </p>
    </div>
  )
}
