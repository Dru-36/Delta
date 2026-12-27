import { useState } from 'react'
import { ChevronLeft, ChevronRight } from '../../components/icons'
import { daysIn, weekdayDate } from '../../life/data/dayOff'
import { formatShortDate } from '../../life/shared/lib/dates'
import { pageDates, tapDate, type Picked } from './calendar'

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const arrow =
  'press grid size-11 shrink-0 place-items-center rounded-xl text-fg disabled:opacity-35'

/** A stretch of dates in two taps: the first day, then the last. Five weeks a page. */
export function DatePicker({
  picked,
  onPick,
  earliest,
  today,
}: {
  picked: Picked
  onPick: (picked: Picked) => void
  /** Days before this can't be picked. */
  earliest: string
  today: string
}) {
  const anchor = picked.from && picked.from < earliest ? picked.from : earliest
  const [page, setPage] = useState(0)
  const dates = pageDates(anchor, page)
  const { from, to } = picked
  const line =
    from === null
      ? 'Tap the first day, then the last.'
      : to === null
        ? `From ${weekdayDate(from)}. Now tap the last day.`
        : `${weekdayDate(from)} to ${weekdayDate(to)} · ${daysIn(from, to)} ${from === to ? 'day' : 'days'}`
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between">
        <button
          type="button"
          className={`${arrow} -ml-3`}
          aria-label="Earlier weeks"
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft className="size-5" />
        </button>
        <p className="tabular text-[13px] font-semibold text-muted" aria-live="polite">
          {formatShortDate(dates[0]!)} – {formatShortDate(dates.at(-1)!)}
        </p>
        <button
          type="button"
          className={`${arrow} -mr-3`}
          aria-label="Later weeks"
          disabled={page >= 10}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center" role="group" aria-label="Dates">
        {LETTERS.map((letter, i) => (
          <span key={i} aria-hidden="true" className="text-[12px] font-semibold text-muted">
            {letter}
          </span>
        ))}
        {dates.map((date) => {
          const last = to ?? from
          const isStart = date === from
          const isEnd = date === last
          const inside = from !== null && last !== null && date > from && date < last
          const n = Number(date.slice(-2))
          return (
            <button
              key={date}
              type="button"
              aria-label={weekdayDate(date)}
              aria-pressed={isStart || isEnd || inside}
              aria-current={date === today ? 'date' : undefined}
              disabled={date < earliest}
              onClick={() => onPick(tapDate(picked, date))}
              className={`tabular grid h-11 place-items-center text-[15px] font-semibold focus-visible:z-10 disabled:opacity-35 ${
                isStart || isEnd
                  ? `bg-accent text-accent-fg ${isStart ? 'rounded-l-xl' : ''} ${isEnd ? 'rounded-r-xl' : ''}`
                  : inside
                    ? 'bg-[color-mix(in_oklab,var(--accent)_22%,var(--surface))] text-fg'
                    : 'text-fg'
              }`}
            >
              <span
                className={`flex flex-col items-center leading-none ${
                  date === today ? 'underline decoration-2 underline-offset-[5px]' : ''
                }`}
              >
                {n === 1 && (
                  <span className="mb-0.5 text-[11px] font-semibold">
                    {formatShortDate(date).replace(/^\d+ /, '')}
                  </span>
                )}
                {n}
              </span>
            </button>
          )
        })}
      </div>
      <p className="tabular mt-2 text-[13px] text-muted" aria-live="polite">
        {line}
      </p>
    </div>
  )
}
