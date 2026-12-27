import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from '../../components/Sheet'
import { SwitchMark } from '../../components/SwitchMark'
import { showToast } from '../../components/toast'
import { btn, chip } from '../../components/ui'
import {
  coversDate,
  datesBetween,
  DEFAULT_LENGTH,
  overRestLimit,
  REST_PER_WEEK,
  weekdayDate,
  type DayOff,
  type DayOffLength,
} from '../../life/data/dayOff'
import { oldestOpenDate, PAUSE_KINDS, PAUSE_LABEL, type PauseKind } from '../../life/data/dayRules'
import type { Habit } from '../../life/features/habits/types'
import {
  endDayOff,
  REST_LIMIT_TEXT,
  restDaysUsed,
  restUsedInWeek,
  saveDayOff,
  trainedDates,
} from '../../life/services/dayOffs'
import { useHabits } from '../../life/services/queries'
import { todayISODate } from '../../life/shared/lib/money'
import { attempt } from '../habits/HabitControls'
import { HabitIcon } from '../habits/HabitIcon'
import type { Picked } from './calendar'
import { DatePicker } from './DatePicker'
import { startsPaused } from './startingPauses'

export const DAY_OFF_NAME = 'Rest or time off'

/**
 * The one place a day off is set or changed: why, how long, and which habits still count. Rest starts
 * on today with its usual habits paused, so a rest day is two taps.
 */
export function DayOffSheet({
  day,
  edit,
  habit,
  onClose,
}: {
  /** The day it was opened for: today, or an earlier day still open. */
  day: string
  /** The day off being changed. */
  edit?: DayOff
  /** The habit whose menu opened it: paused too, whatever the reason. */
  habit?: Habit
  onClose: () => void
}) {
  const habits = useHabits()
  if (!habits) return null
  return (
    <Sheet open onClose={onClose} title={DAY_OFF_NAME}>
      <Form day={day} edit={edit} habit={habit} habits={habits} onClose={onClose} />
    </Sheet>
  )
}

const lengthOf = (off: DayOff, day: string): DayOffLength =>
  off.to === null ? 'open' : off.from === day && off.to === day ? 'today' : 'dates'

function Form({
  day,
  edit,
  habit,
  habits,
  onClose,
}: {
  day: string
  edit?: DayOff
  habit?: Habit
  habits: Habit[]
  onClose: () => void
}) {
  const today = todayISODate()
  const starting = (kind: PauseKind) =>
    new Set(
      habits.filter((h) => h.id === habit?.id || startsPaused(kind, h)).map((h) => h.id as string),
    )
  const [kind, setKind] = useState<PauseKind>(edit?.kind ?? 'rest')
  const [length, setLength] = useState<DayOffLength>(
    edit ? lengthOf(edit, day) : DEFAULT_LENGTH.rest,
  )
  const [picked, setPicked] = useState<Picked>({ from: edit?.from ?? null, to: edit?.to ?? null })
  const [paused, setPaused] = useState(() =>
    edit ? new Set([...edit.habits, ...(habit?.id ? [habit.id] : [])]) : starting('rest'),
  )
  const [busy, setBusy] = useState(false)

  // Ending the same time off today, or leaving it open, keeps the days it already covered.
  const goesOn = edit !== undefined && edit.from < day && edit.kind === kind
  const from = length === 'dates' ? picked.from : goesOn ? edit.from : day
  const to = length === 'open' ? null : length === 'today' ? day : (picked.to ?? picked.from)
  const rest = useLiveQuery(async () => {
    if (kind !== 'rest') return null
    const [used, trained, week] = await Promise.all([
      restDaysUsed(edit?.id),
      trainedDates(),
      restUsedInWeek(from ?? day, edit?.id),
    ])
    const dates = from && to ? datesBetween(from, to).filter((d) => !trained.has(d)) : []
    return { week, over: overRestLimit(dates, used).length > 0 }
  }, [kind, from, to, day, edit?.id])

  const choose = (next: PauseKind) => {
    if (next === kind) return
    setKind(next)
    setPaused(starting(next))
    if (!edit) setLength(DEFAULT_LENGTH[next])
    else if (next === 'rest' && length === 'open') setLength('today')
  }
  const flip = (id: string) =>
    setPaused((was) => {
      const next = new Set(was)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const active = habits.filter((h) => paused.has(h.id as string))
  const n = active.length
  const label =
    from === null
      ? 'Pick the first day'
      : habits.length === 0
        ? 'Save'
        : n === 0
          ? 'Hold workout streak only'
          : n === habits.length && n > 1
            ? 'Pause everything'
            : `Pause ${n} ${n === 1 ? 'habit' : 'habits'}`

  const save = async () => {
    if (from === null || busy) return
    setBusy(true)
    const ok = await attempt(async () => {
      const undo = await saveDayOff({
        id: edit?.id,
        kind,
        from,
        to,
        habits: active.map((h) => h.id as string),
      })
      const name = kind === 'rest' ? 'Rest day' : PAUSE_LABEL[kind]
      showToast(`${name} ${edit ? 'changed' : 'set'}`, undo)
    })
    setBusy(false)
    if (ok) onClose()
  }
  const remove = async () => {
    if (!edit) return
    const ok = await attempt(async () => {
      const undo = await endDayOff(edit.id)
      showToast('Time off removed', undo)
    })
    if (ok) onClose()
  }

  const lengths: [DayOffLength, string][] = [
    ['today', day === today ? 'Today' : weekdayDate(day)],
    ['dates', 'Pick dates'],
    // Rest is two days a week, so it always has an end.
    ...(kind === 'rest' ? [] : ([['open', "Until I'm back"]] as [DayOffLength, string][])),
  ]

  return (
    <>
      <div className="px-5 pt-1 pb-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Reason">
          {PAUSE_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === kind}
              className={chip(k === kind)}
              onClick={() => choose(k)}
            >
              {PAUSE_LABEL[k]}
            </button>
          ))}
        </div>

        <h3 className="mt-5 mb-2 text-[15px] font-semibold">How long</h3>
        <div className="flex flex-wrap gap-2" role="group" aria-label="How long">
          {lengths.map(([value, text]) => (
            <button
              key={value}
              type="button"
              aria-pressed={value === length}
              className={chip(value === length)}
              onClick={() => setLength(value)}
            >
              {text}
            </button>
          ))}
        </div>
        {length === 'dates' && (
          <DatePicker
            picked={picked}
            onPick={setPicked}
            earliest={edit && edit.from < oldestOpenDate(today) ? edit.from : oldestOpenDate(today)}
            today={today}
          />
        )}
        {rest && (
          <p
            className="tabular mt-2.5 text-[13px] text-muted"
            role={rest.over ? 'alert' : undefined}
          >
            {rest.over
              ? REST_LIMIT_TEXT
              : `${rest.week} of ${REST_PER_WEEK} rest days used ${from && !coversDate({ from: day, to: day }, from) ? 'that' : 'this'} week`}
          </p>
        )}

        {habits.length > 0 && (
          <>
            <h3 className="mt-5 text-[15px] font-semibold">What still counts</h3>
            <ul className="divide-y divide-line">
              {habits.map((h) => {
                const off = paused.has(h.id as string)
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!off}
                      aria-label={h.name}
                      onClick={() => flip(h.id as string)}
                      className="flex min-h-[58px] w-full items-center gap-3 text-left"
                    >
                      <HabitIcon habit={h} className={off ? 'icon-tile-paused' : ''} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold">{h.name}</span>
                        <span className="block text-[13px] text-muted">
                          {off ? 'Paused, streak kept' : 'Counts as usual'}
                        </span>
                      </span>
                      <SwitchMark on={!off} />
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>
      <div className="sticky bottom-0 flex flex-col gap-1 border-t border-line bg-surface px-5 pt-3 pb-4">
        <button
          type="button"
          className={`${btn.primary} w-full`}
          disabled={from === null || busy || Boolean(rest?.over)}
          onClick={() => void save()}
        >
          {label}
        </button>
        {edit && (
          <button type="button" className={btn.ghost} onClick={() => void remove()}>
            Remove this time off
          </button>
        )}
      </div>
    </>
  )
}
