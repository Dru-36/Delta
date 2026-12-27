import { useState } from 'react'
import type { TodayHabitStatus } from '../../life/features/habits/types'
import { toggleBooleanLog } from '../../life/services/habits'
import { Icon } from '../../components/Icon'
import { AmountSheet, attempt } from './HabitControls'
import { habitIcon } from './habitIcons'

const face = 'flex min-h-13 items-center gap-2.5 px-2.5 py-1.5 text-left text-[15px] font-semibold'

/**
 * A habit as one large button (One number's day): filled when done. A tap ticks a yes/no or check-in
 * habit and opens the amount sheet for a quantity or timer; an auto habit only shows its state.
 */
export function HabitTile({ status, date }: { status: TodayHabitStatus; date: string }) {
  const [amount, setAmount] = useState(false)
  const { habit, completed, excused } = status
  const isAmount = habit.type === 'quantity' || habit.type === 'timer'
  const body = (
    <>
      <Icon name={habitIcon(habit)} size={20} className="shrink-0" />
      <span className="min-w-0 leading-tight">
        <span className="line-clamp-2">{habit.name}</span>
        {excused && <span className="block text-[13px] font-medium">On hold</span>}
      </span>
    </>
  )
  if (excused) return <div className={`nm-habit nm-habit-paused ${face}`}>{body}</div>
  if (habit.auto)
    return (
      <div className={`nm-habit nm-habit-auto ${face}`} data-done={completed}>
        {body}
        <span className="sr-only">{completed ? ', done' : ', ticks itself'}</span>
      </div>
    )
  return (
    <>
      <button
        type="button"
        data-done={completed}
        aria-pressed={isAmount ? undefined : completed}
        aria-label={
          completed
            ? `${habit.name}, done. Undo`
            : isAmount
              ? `${habit.name}, log an amount`
              : `${habit.name}, mark done`
        }
        onClick={() =>
          isAmount ? setAmount(true) : void attempt(() => toggleBooleanLog(habit.id!, date, 'user'))
        }
        className={`press nm-habit ${face}`}
      >
        {body}
      </button>
      {amount && <AmountSheet status={status} date={date} onClose={() => setAmount(false)} />}
    </>
  )
}
