import { useState } from 'react'
import { showToast } from '../../components/toast'
import { btn, card } from '../../components/ui'
import { daysIn, dayOffTitle, pausedNames, untilText, type DayOff } from '../../life/data/dayOff'
import { endDayOff } from '../../life/services/dayOffs'
import { useHabits } from '../../life/services/queries'
import { formatShortDate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import { attempt } from '../habits/HabitControls'
import { DAY_OFF_NAME, DayOffSheet } from './DayOffSheet'
import { useDayOff } from './useDayOff'

/** Today shows a day off ahead once it is this close; the Habits screen always does. */
const SOON_DAYS = 7

/**
 * The day off a date falls in: what it is, what it pauses and until when, with the way out of it
 * ("I'm back", or Undo for a single day). One still ahead says when it starts, with Change. A tap on
 * the words opens it to change.
 */
export function DayOffBanner({ date, ahead = 'soon' }: { date: string; ahead?: 'soon' | 'any' }) {
  const today = todayISODate()
  const off = useDayOff(date)
  const habits = useHabits()
  const [editing, setEditing] = useState<DayOff | null>(null)
  if (!off || !habits) return null
  const { on, next } = off
  const showNext =
    !on && date === today && next && (ahead === 'any' || daysIn(today, next.from) <= SOON_DAYS + 1)
  const shown = on ?? (showNext ? next : undefined)

  const end = (row: DayOff, single: boolean) =>
    void attempt(async () => {
      const undo = await endDayOff(row.id)
      showToast(single ? 'Taken back. Today counts.' : 'Welcome back. Today counts again.', undo)
    })

  const line = (row: DayOff) => {
    const names = habits.filter((h) => row.habits.includes(h.id as string)).map((h) => h.name)
    const what = pausedNames(names, habits.length)
    if (row !== on) {
      const span =
        row.to === null || row.to === row.from
          ? formatShortDate(row.from)
          : `${formatShortDate(row.from)} to ${formatShortDate(row.to)}`
      return `${what} paused ${row.to === null ? 'from' : row.to === row.from ? 'on' : ''} ${span}`.replace(
        / +/g,
        ' ',
      )
    }
    return `${what} paused ${untilText(row, date, today)}`
  }

  return (
    <>
      {shown && (
        <section
          aria-label="Time off"
          className={`${card} day-off flex items-center gap-2 !py-2 !pr-2`}
        >
          <button
            type="button"
            aria-label={`Change ${dayOffTitle(shown, date)}`}
            className="press min-h-11 min-w-0 flex-1 text-left"
            onClick={() => setEditing(shown)}
          >
            <span className="tabular block text-[15px] font-semibold">
              {dayOffTitle(shown, date)}
            </span>
            <span className="tabular block text-[13px] text-muted">{line(shown)}</span>
          </button>
          {shown === on && date === today ? (
            <button
              type="button"
              className={`${btn.ghost} shrink-0`}
              onClick={() => end(shown, shown.from === shown.to)}
            >
              {shown.from === shown.to ? 'Undo' : "I'm back"}
            </button>
          ) : (
            <button
              type="button"
              className={`${btn.ghost} shrink-0`}
              onClick={() => setEditing(shown)}
            >
              Change
            </button>
          )}
        </section>
      )}
      {editing && <DayOffSheet day={date} edit={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

/** "Rest or time off": opens the sheet for a date. Not shown on a day that already has one. */
export function DayOffButton({ date, className }: { date: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const off = useDayOff(date)
  if (!off) return null
  return (
    <>
      {!off.on && (
        <button
          type="button"
          className={className ?? `${btn.secondary} w-full`}
          onClick={() => setOpen(true)}
        >
          {DAY_OFF_NAME}
        </button>
      )}
      {open && <DayOffSheet day={date} onClose={() => setOpen(false)} />}
    </>
  )
}
