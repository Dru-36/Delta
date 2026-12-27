import { isCheckinHabit } from '../../life/features/habits/checkins'
import type { TodayHabitStatus } from '../../life/features/habits/types'
import { PAUSE_LABEL } from '../../life/data/dayRules'
import { AutoTick, CheckinChips, Tick } from './HabitControls'
import { HabitIcon } from './HabitIcon'

/** "6 days in a row". */
export const inARow = (n: number) =>
  n === 0 ? 'Starts today' : `${n} ${n === 1 ? 'day' : 'days'} in a row`

/** Today's habits with their ticks, for a layout of Today that keeps them in the open. */
export function HabitRows({ habits, date }: { habits: TodayHabitStatus[]; date: string }) {
  return (
    <ul className="flex flex-col">
      {habits.map((s) => (
        <li key={s.habit.id} className="flex flex-col">
          <div className="flex min-h-14 items-center gap-3">
            <HabitIcon habit={s.habit} size={32} className={s.excused ? 'icon-tile-paused' : ''} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{s.habit.name}</span>
              <span className="tabular block text-[13px] text-muted">
                {s.excused ? `On hold · ${PAUSE_LABEL[s.excused]}` : inARow(s.streak)}
              </span>
            </span>
            {s.excused ? null : s.habit.auto ? (
              <AutoTick done={s.completed} />
            ) : (
              <Tick status={s} date={date} />
            )}
          </div>
          {isCheckinHabit(s.habit) && !s.excused && (
            <div className="pb-2">
              <CheckinChips status={s} date={date} />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
