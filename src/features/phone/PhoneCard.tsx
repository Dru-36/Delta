import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight } from '../../components/icons'
import { card } from '../../components/ui'
import { toLocalDate, type LocalDate } from '../../domain/dates'
import { clockText } from '../../life/services/phoneTimes'
import type { PhoneSession } from '../../life/services/phoneUse'
import { formatMinutes } from '../workout/format'
import { PhoneSheet } from './PhoneSheet'
import { usePhone } from './usePhone'

/** "2 h 13" where the label already says it is time; under an hour keeps its unit. */
const short = (minutes: number) => formatMinutes(minutes).replace(/(h \d+) min$/, '$1')

/** The day from 06:00 to midnight, with a mark for each time the phone was in use. */
function DayLine({ sessions }: { sessions: PhoneSession[] }) {
  // It stretches only for a day that starts before six or runs past midnight.
  const from = Math.min(360, sessions[0]?.[0] ?? 360)
  const to = Math.max(1440, ...sessions.map(([start, end]) => end ?? start))
  const at = (minutes: number) => `${((minutes - from) / (to - from)) * 100}%`
  return (
    <div aria-hidden="true">
      <div className="relative h-8 overflow-hidden rounded-lg bg-surface-2">
        {sessions.map(([start, end], i) => (
          <span
            key={i}
            className="absolute inset-y-0 min-w-[2px] rounded-[1px] bg-fg"
            style={{ left: at(start), width: `${(((end ?? start) - start) / (to - from)) * 100}%` }}
          />
        ))}
      </div>
      <div className="tabular relative mt-1.5 h-4 text-[11px] font-medium text-muted">
        {[360, 720, 1080, 1440].map((m) => (
          <span
            key={m}
            className="absolute"
            style={{
              left: at(m),
              transform: `translateX(${m === from ? 0 : m === to ? -100 : -50}%)`,
            }}
          >
            {clockText(m).slice(0, 2)}
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * Today, under Activity: first use, unlocks and screen time over a line of the day. Its arrow opens
 * the pop-up with the rest. Shown once the phone sends its use (docs/09-auto-capture.md); a past day
 * with nothing collected has no card.
 */
export function PhoneCard({ date }: { date: LocalDate }) {
  const [open, setOpen] = useState(false)
  const phone = usePhone(date)
  const today = toLocalDate()
  if (!phone || date > today) return null
  const { view } = phone
  if (date !== today && view.first === null) return null
  const facts = [
    ['First use', view.first === null ? '–' : clockText(view.first)],
    ['Unlocks', view.unlocks ?? '–'],
    ['Screen time', view.screenMin === null ? '–' : short(view.screenMin)],
  ] as const
  return (
    <section aria-label="Phone" className={`${card} flex flex-col gap-4`}>
      <div className="-my-2 -mr-2.5 flex items-center gap-1">
        <h2 className="min-w-0 flex-1 text-[17px] font-semibold">Phone</h2>
        {date === today && view.unlocks !== null && view.asOf !== null && (
          <span className="tabular text-[13px] whitespace-nowrap text-muted">
            As of {clockText(view.asOf)}
          </span>
        )}
        <button
          type="button"
          aria-label="Open phone details"
          aria-haspopup="dialog"
          className="press grid size-11 shrink-0 place-items-center rounded-xl text-accent"
          onClick={() => setOpen(true)}
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <dl className="flex justify-between gap-3">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse gap-1.5">
            <dt className="text-[13px] leading-tight whitespace-nowrap text-muted">{label}</dt>
            <dd className="figure text-[30px] leading-none whitespace-nowrap">{value}</dd>
          </div>
        ))}
      </dl>
      <DayLine sessions={view.sessions} />
      {/* Outside the page, so a drag in the pop-up never pulls Today down to refresh. */}
      {open &&
        createPortal(<PhoneSheet date={date} onClose={() => setOpen(false)} />, document.body)}
    </section>
  )
}
