import type { TodayHabitStatus } from '../../life/features/habits/types'
import { HabitIcon } from './HabitIcon'

/** "On hold: A, B", at the end of the sheet a day card opens. */
export function OnHoldLine({ habits }: { habits: TodayHabitStatus[] }) {
  if (habits.length === 0) return null
  return (
    <p className="text-[13px] text-muted">
      On hold: {habits.map((s) => s.habit.name).join(', ')}. They don't count today.
    </p>
  )
}

/**
 * The habits still to do today, as a row of icons on the day card. Named in one label for screen
 * readers; the sheet the card opens lists them in full.
 */
export function DayHabits({
  open,
  paused = [],
  onOpen,
  tile,
}: {
  open: TodayHabitStatus[]
  /** Habits paused today: outlined, after the rest. */
  paused?: TodayHabitStatus[]
  /** A tap opens the same sheet as the card, whose own button serves the keyboard. Left out where that button
   *  lies over the whole card. */
  onOpen?: () => void
  /** Extra classes for the tiles (a panel that is always dark). */
  tile?: string
}) {
  if (open.length + paused.length === 0) return null
  const names = (list: TodayHabitStatus[]) => list.map((s) => s.habit.name).join(', ')
  const said = [
    open.length > 0 && `To do: ${names(open)}`,
    paused.length > 0 && `Paused: ${names(paused)}`,
  ].filter(Boolean)
  return (
    <div
      role="img"
      aria-label={said.join('. ')}
      className={`flex min-h-8 flex-wrap gap-2 ${onOpen ? 'cursor-pointer' : ''}`}
      onClick={onOpen}
    >
      {open.map((s) => (
        <HabitIcon key={s.habit.id} habit={s.habit} size={32} className={tile} />
      ))}
      {paused.map((s) => (
        <HabitIcon
          key={s.habit.id}
          habit={s.habit}
          size={32}
          className={`${tile ?? ''} icon-tile-paused`}
        />
      ))}
    </div>
  )
}
