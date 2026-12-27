import { useState, type ReactNode } from 'react'
import { resolvedTheme } from '../../app/theme'
import { Stepper } from '../../components/PageHeader'
import { Sheet } from '../../components/Sheet'
import { addDays, parseLocalDate, toLocalDate, type LocalDate } from '../../domain/dates'
import { clockText } from '../../life/services/phoneTimes'
import { phoneDay } from '../../life/services/phoneUse'
import { formatDate, formatMinutes } from '../workout/format'
import { PhoneClock } from './PhoneClock'
import {
  phoneRecord,
  phoneSentence,
  USUAL_DAYS,
  type PhoneLimits,
  type PhoneRow,
  type PhoneView,
} from './phoneView'
import { usePhone, type Phone } from './usePhone'

type Tone = 'good' | 'bad' | 'plain'
const TONE: Record<Tone, string> = {
  good: 'font-semibold text-beat',
  bad: 'font-semibold text-warn',
  plain: 'text-muted',
}

function Key({ items }: { items: [color: string, label: string][] }) {
  return (
    <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[13px] text-muted">
      {items.map(([color, label]) => (
        <span key={label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <i aria-hidden="true" className={`size-2.5 rounded-[3px] ${color}`} />
          {label}
        </span>
      ))}
    </div>
  )
}

function Reading({
  label,
  value,
  sub,
  note,
  tone = 'good',
}: {
  label: string
  value: ReactNode
  sub?: string | null
  note?: string | null
  tone?: Tone
}) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-0.5 border-t border-line py-3 first:border-0">
      <dt className="text-[15px] font-semibold">{label}</dt>
      <dd className="figure text-right text-[22px] whitespace-nowrap">{value}</dd>
      <dd className="tabular text-[13px] text-muted">{sub}</dd>
      <dd className={`tabular text-right text-[13px] whitespace-nowrap ${TONE[tone]}`}>{note}</dd>
    </div>
  )
}

/** First use against "no phone before": any time from then on keeps it. */
function morning(minutes: number, limit: number): { note: string; tone: Tone } {
  return minutes < limit
    ? { note: `${formatMinutes(limit - minutes)} early`, tone: 'bad' }
    : { note: 'Kept', tone: 'good' }
}

/** Phone down against its set time: "18 min early", "On time" or "12 min late". */
function against(minutes: number, limit: number): { note: string; tone: Tone } {
  if (minutes === limit) return { note: 'On time', tone: 'good' }
  return minutes < limit
    ? { note: `${formatMinutes(limit - minutes)} early`, tone: 'good' }
    : { note: `${formatMinutes(minutes - limit)} late`, tone: 'bad' }
}

/** Phone down: the time once the night is over, until then how long is left. */
function phoneDown(view: PhoneView, limit: PhoneLimits, now: Date) {
  if (view.down !== null) return { value: clockText(view.down), ...against(view.down, limit.down) }
  if (!view.live) return { value: '–', note: null, tone: 'plain' as const }
  if (view.date !== phoneDay(now))
    return { value: '–', note: 'Waiting for your phone', tone: 'plain' as const }
  const passed = (now.getTime() - parseLocalDate(view.date).getTime()) / 60_000
  const left = Math.round(limit.down - passed)
  return {
    value: 'Not yet',
    note: left > 0 ? `${formatMinutes(left)} left` : `Past ${clockText(limit.down)}`,
    tone: left > 0 ? ('plain' as const) : ('bad' as const),
  }
}

function Readings({ view, limit, now }: Phone) {
  const byNow = view.live ? ' by now' : ''
  const more = view.usual && view.screenMin !== null ? view.screenMin - view.usual.screenMin : null
  return (
    <dl className="border-t border-line py-2">
      <Reading
        label="First use"
        value={view.first === null ? '–' : clockText(view.first)}
        sub={`Not before ${clockText(limit.up)}`}
        {...(view.first === null ? {} : morning(view.first, limit.up))}
      />
      <Reading
        label="Phone down"
        sub={`Set for ${clockText(limit.down)}`}
        {...phoneDown(view, limit, now)}
      />
      <Reading
        label="Screen time"
        value={view.screenMin === null ? '–' : formatMinutes(view.screenMin)}
        sub={view.usual ? `Usually ${formatMinutes(view.usual.screenMin)}${byNow}` : null}
        note={
          more === null
            ? null
            : more === 0
              ? 'As usual'
              : `${formatMinutes(Math.abs(more))} ${more > 0 ? 'more' : 'less'}`
        }
        tone={more !== null && more > 0 ? 'bad' : 'good'}
      />
      <Reading
        label="Longest break"
        value={view.gap ? formatMinutes(view.gap.to - view.gap.from) : '–'}
        sub={view.gap ? `${clockText(view.gap.from)} to ${clockText(view.gap.to)}` : null}
      />
    </dl>
  )
}

/** A row per day from first to last use, against the two set times. */
function Rhythm({ rows, limit }: { rows: PhoneRow[]; limit: PhoneLimits }) {
  const ups = rows.flatMap((r) => (r.up === null ? [] : [r.up]))
  const downs = rows.flatMap((r) => (r.down === null ? [] : [r.down]))
  const from = Math.floor((Math.min(480, limit.up, ...ups) - 30) / 60) * 60
  const to = Math.ceil((Math.max(1500, limit.down, ...downs) + 30) / 60) * 60
  const at = (minutes: number) => `${((minutes - from) / (to - from)) * 100}%`
  const dot = (minutes: number, kept: boolean) => (
    <span
      className={`absolute top-1/2 size-[9px] -translate-1/2 rounded-full ${kept ? 'bg-fg' : 'bg-warn'}`}
      style={{ left: at(minutes) }}
    />
  )
  const label = 'tabular absolute -translate-x-1/2 text-[11px] font-medium text-muted'
  return (
    <div aria-hidden="true" className="relative">
      <div className="absolute inset-y-0 right-0 left-13">
        {[limit.up, limit.down].map((m) => (
          <span key={m}>
            <span className={label} style={{ left: at(m) }}>
              {clockText(m)}
            </span>
            <span
              className="absolute top-5 bottom-6 border-l-[1.5px] border-dashed border-muted"
              style={{ left: at(m) }}
            />
          </span>
        ))}
        {[480, 720, 960, 1200, 1440].map((m) => (
          <span key={m} className={`${label} bottom-0`} style={{ left: at(m) }}>
            {clockText(m).slice(0, 2)}
          </span>
        ))}
      </div>
      <div className="relative pt-5 pb-6">
        {rows.map((r) => (
          <div key={r.date} className="flex h-[21px] items-center">
            <span className="tabular w-13 shrink-0 text-[11px] font-medium whitespace-nowrap text-muted">
              {formatDate(parseLocalDate(r.date)).split(' ').slice(0, 2).join(' ')}
            </span>
            <span className="relative h-[11px] flex-1">
              {r.up !== null && r.down !== null && (
                <span
                  className="absolute inset-y-0 rounded-full bg-stone"
                  style={{ left: at(r.up), width: `${((r.down - r.up) / (to - from)) * 100}%` }}
                />
              )}
              {r.up !== null && dot(r.up, r.up >= limit.up)}
              {r.down !== null && dot(r.down, r.down <= limit.down)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TwoWeeks({ view, limit }: { view: PhoneView; limit: PhoneLimits }) {
  const record = phoneRecord(view.rows, limit)
  if (record.nights === 0) return null
  return (
    <section
      aria-label="The last two weeks"
      className="flex flex-col gap-4 border-t border-line py-5"
    >
      <div>
        <p className="flex items-baseline gap-2">
          <span className="figure text-[44px] whitespace-nowrap">
            {record.nightsMet} of {record.nights}
          </span>
          <span className="text-[15px] text-muted">
            {record.nights === 1 ? 'night' : 'nights'} down by {clockText(limit.down)}
          </span>
        </p>
        <p className="tabular mt-1.5 text-[13px] text-muted">
          No phone before {clockText(limit.up)} on {record.morningsMet}. Both on {record.bothMet}.
        </p>
      </div>
      <Rhythm rows={view.rows} limit={limit} />
      <Key
        items={[
          ['bg-fg', 'Kept'],
          ['bg-warn', 'Missed'],
        ]}
      />
    </section>
  )
}

function Unlocks({ view }: { view: PhoneView }) {
  const { last, before } = view.week
  if (last === null) return null
  const max = Math.max(1, ...view.unlocksByDay.map((n) => n ?? 0))
  const change = before === null ? null : last - before
  return (
    <section aria-label="Unlocks a day" className="flex flex-col gap-3 border-t border-line py-5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="whitespace-nowrap">
          <span className="figure text-[30px]">{last}</span>{' '}
          <span className="text-[15px] text-muted">unlocks a day</span>
        </p>
        {change !== null && (
          <span
            className={`tabular text-[13px] whitespace-nowrap ${TONE[change > 0 ? 'bad' : 'good']}`}
          >
            {change === 0
              ? 'Same as before'
              : `${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than before`}
          </span>
        )}
      </div>
      <div aria-hidden="true">
        <div className="grid h-[60px] grid-cols-14 items-end gap-1.5">
          {view.unlocksByDay.map((n, i) => (
            <span
              key={i}
              className={`rounded ${n === null ? 'bg-surface-2' : i < 7 ? 'bg-stone' : 'bg-fg'}`}
              style={{ height: n === null ? 3 : `${Math.max(5, (n / max) * 100)}%` }}
            />
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[11px] font-medium text-muted">
          <span>7 days before</span>
          <span>Last 7 days</span>
        </div>
      </div>
    </section>
  )
}

function Body(phone: Phone) {
  const { view, limit } = phone
  const more = view.usual && view.unlocks !== null ? view.unlocks - view.usual.unlocks : null
  const byNow = view.live ? ' by now' : ''
  const sentence = phoneSentence(view, limit, clockText, formatMinutes)
  return (
    <div className="px-5 pb-7">
      <div className="flex flex-col items-center gap-3.5 pt-2.5 pb-5">
        <PhoneClock view={view} limit={limit} />
        <p className={`text-[15px] ${TONE[more === null ? 'plain' : more > 0 ? 'bad' : 'good']}`}>
          {view.unlocks === null
            ? 'Nothing from your phone for this day'
            : more === null
              ? `Your usual shows after ${USUAL_DAYS} full days`
              : more === 0
                ? `As many as usual${byNow}`
                : `${Math.abs(more)} ${more > 0 ? 'more' : 'fewer'} than usual${byNow}`}
        </p>
        <Key
          items={[
            ['bg-fg', 'In use'],
            ['bg-sage', 'Down for the night'],
            ['bg-accent', 'Set times'],
          ]}
        />
      </div>
      <Readings {...phone} />
      <TwoWeeks view={view} limit={limit} />
      <Unlocks view={view} />
      {sentence && (
        <p className="rounded-r-2xl rounded-l border-l-4 border-accent bg-surface-2 px-4 py-3.5 text-[15px] leading-snug font-semibold">
          {sentence}
        </p>
      )}
    </div>
  )
}

/**
 * The Phone card's pop-up, always dark: the day on a 24-hour clock, its readings against the set
 * times and the usual, then two weeks of first and last use and unlocks. Steps back a day at a time.
 */
export function PhoneSheet({ date: opened, onClose }: { date: LocalDate; onClose: () => void }) {
  const [date, setDate] = useState(opened)
  const phone = usePhone(date)
  const today = toLocalDate()
  return (
    <Sheet
      open
      onClose={onClose}
      title="Phone"
      // The Chase and Lab Night are dark already and keep their own colours.
      dark={resolvedTheme() !== 'dark'}
      actions={
        <Stepper
          label={date === today ? 'Today' : formatDate(parseLocalDate(date))}
          onPrev={() => setDate(addDays(date, -1))}
          onNext={() => setDate(addDays(date, 1))}
          canNext={date < today}
        />
      }
    >
      {phone && <Body {...phone} />}
    </Sheet>
  )
}
