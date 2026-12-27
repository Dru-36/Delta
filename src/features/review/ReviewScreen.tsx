import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CheckIcon, ChevronLeft, CloseIcon, MoreIcon } from '../../components/icons'
import { btn, card } from '../../components/ui'
import { PAUSE_KINDS, PAUSE_LABEL, type DayMiss, type PauseKind } from '../../life/data/dayRules'
import {
  BUCKET_LABEL,
  MISS_BUCKETS,
  REASON_LABEL,
  REASON_SAY,
  type BucketReason,
} from '../../life/data/missBuckets'
import type { Habit, TodayHabitStatus } from '../../life/features/habits/types'
import {
  chipReasons,
  missGuess,
  missedNames,
  mostUsedReasons,
} from '../../life/features/home/missGuess'
import {
  reasonMiss,
  usualReasonForAll,
  verdictTopReason,
} from '../../life/features/home/reviewMiss'
import { closeDayReview, habitScore } from '../../life/services/days'
import { markHabitMissed, setHabitExcused, upsertHabitLog } from '../../life/services/habits'
import {
  useDay,
  useDays,
  useSettings,
  useTodayHabits,
  useWonRun,
} from '../../life/services/queries'
import { formatLongDate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import { OFF_HEADING } from '../../life/data/dayOff'
import { countAsDone } from '../../life/services/dayOffs'
import { DayOffButton } from '../dayoff/DayOffBanner'
import { habitArea } from '../dayoff/startingPauses'
import { useDayOff } from '../dayoff/useDayOff'
import { attempt } from '../habits/HabitControls'
import { HabitIcon } from '../habits/HabitIcon'
import '../habits/focus.css'
import './review.css'
import {
  alsoPausedLine,
  amountStep,
  closeLabel,
  dayLabel,
  effectiveMarks,
  finishRowView,
  isAmountHabit,
  isFitbitHabit,
  isPhoneHabit,
  liveValue,
  longDayLabel,
  partRows,
  phoneNote,
  type PartRow,
  reviewComplete,
  reviewGate,
  reviewGroups,
  reviewSubLine,
  settledLeft,
  settledLine,
  settlesLine,
  stampLine,
  stepAmount,
  syncedLine,
  trainedLine,
  undecidedCount,
  waitingLeft,
  waitingOutcome,
  waitingPhrase,
  waitingTitle,
  type Mark,
} from './reviewView'
import { ReviewMoney } from './ReviewMoney'
import { useEarlierOpenDays, useReviewData } from './useReviewData'
import { useMinute } from './useReviewState'

const ISO = /^\d{4}-\d{2}-\d{2}$/

/** The verdict stamp: Today's band language (lime for won, ember for lost) at full size. */
function Stamp({ date, closedNow }: { date: string; closedNow: boolean }) {
  const today = todayISODate()
  const day = useDay(date)
  const run = useWonRun(today)
  const days = useDays('2000-01-01', '2999-12-31')
  if (!day || !days) return null
  const verdict = day.record?.verdict
  if (!verdict && day.state === 'pending' && day.record?.reviewAt) {
    return <WaitingStamp date={date} />
  }
  if (!verdict) {
    return (
      <section className={`${card} flex flex-col gap-2`} aria-label="Day verdict">
        <h2 className="serif text-[28px] leading-none font-extrabold uppercase">Not scored</h2>
        <p className="text-[15px] text-muted">
          {day.state === 'paused'
            ? 'This day was set aside.'
            : 'Nothing was due. Your run carries on.'}
        </p>
        <Link to="/" className={`${btn.secondary} grid place-items-center`}>
          Back to Today
        </Link>
      </section>
    )
  }
  const won = verdict === 'won'
  const line = stampLine({
    won,
    done: day.habitsDone,
    due: day.habitsDue,
    run: run?.run ?? 0,
    topReason: verdictTopReason(day.record?.misses ?? []),
  })
  return (
    <section
      aria-label="Day verdict"
      className={`flex flex-col gap-4 rounded-[18px] border border-white/10 px-[18px] py-5 text-white ${won ? 'bg-[#0f1411]' : 'bg-[#1c1512]'}`}
    >
      <p className="text-[11px] font-semibold tracking-[0.08em] text-[#a9b3ac] uppercase">
        {formatLongDate(date)}
        {closedNow ? '' : ' · reviewed'}
      </p>
      <h2
        className={`serif -rotate-2 self-start rounded-md border-[3px] px-3 py-1 text-[40px] leading-none font-extrabold uppercase ${won ? 'border-[#c6ff3d] text-[#c6ff3d]' : 'border-[#ffb58a] text-[#ffb58a]'}`}
      >
        {won ? 'Day won' : 'Day lost'}
      </h2>
      <p className="text-[15px] text-[#d5dbd6]">
        {day.habitsDone} of {day.habitsDue} done. {line}
      </p>
      <div className="flex gap-3">
        <Link
          to="/habits"
          className="press grid min-h-11 flex-1 place-items-center rounded-xl border border-white/20 text-[15px] font-bold tracking-[0.04em] uppercase"
        >
          Habits
        </Link>
        <Link
          to="/"
          className="press grid min-h-11 flex-1 place-items-center rounded-xl bg-white text-[15px] font-bold tracking-[0.04em] text-[#0f1411] uppercase"
        >
          Back to Today
        </Link>
      </div>
    </section>
  )
}

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const sectionHead = 'mt-1 text-[11px] font-bold tracking-[0.08em] text-muted uppercase'

/** After closing with habits still waiting: your part is done, here is what 1 AM decides. */
function WaitingStamp({ date }: { date: string }) {
  const day = useDay(date)
  const statuses = useTodayHabits(date)
  const data = useReviewData(date)
  if (!day || !statuses || !data) return null
  const groups = reviewGroups(statuses, data.open)
  const habits = groups.waiting.map((s) => s.habit)
  const fitbit = habits.some(isFitbitHabit)
  const phone = habits.some(isPhoneHabit)
  const closedAt = day.record?.reviewAt ? new Date(day.record.reviewAt) : null
  const closedText = closedAt
    ? ` · closed ${String(closedAt.getHours()).padStart(2, '0')}:${String(closedAt.getMinutes()).padStart(2, '0')}`
    : ''
  return (
    <>
      <p className="text-[13px] text-muted">
        {dayLabel(date)}
        {closedText}
      </p>
      <section
        aria-label="Waiting stamp"
        className="flex flex-col items-center gap-2 rounded-[18px] border-[3px] border-accent bg-surface px-[18px] py-[22px] text-center"
      >
        <p className="text-[11px] font-bold tracking-[0.1em] text-accent uppercase">
          Your part is done
        </p>
        <h2 className="serif text-[40px] leading-none font-extrabold uppercase">
          {waitingTitle(habits)}
        </h2>
        <p className="text-[13px] leading-[1.45] text-muted">
          {day.habitsDone} of {day.habitsDue} done. {waitingOutcome(habits, data.goals, data.facts)}
        </p>
      </section>
      {groups.waiting.map((s) => {
        const live = liveValue(s.habit, data.facts, data.goals)
        const parts = partRows(s.habit, data.facts, data.goals)
        return (
          <section key={s.habit.id} className={`${card} flex flex-col gap-2.5`}>
            <div className="flex items-center gap-3">
              <HabitIcon habit={s.habit} />
              <p className="min-w-0 flex-1 text-[16px] font-semibold">{s.habit.name}</p>
              {live && <p className="mono text-[15px]">{live.value}</p>}
            </div>
            {parts && <PartList rows={parts} />}
            {live && (
              <div className="h-1.5 rounded-full bg-surface-2" aria-hidden="true">
                <div
                  className="h-1.5 rounded-full bg-accent"
                  style={{ width: `${Math.round(live.ratio * 100)}%` }}
                />
              </div>
            )}
            <p className="text-[13px] text-muted">
              {live
                ? `${live.toGo} · ${settlesLine(s.habit, data.facts)}`
                : isPhoneHabit(s.habit)
                  ? upper(settlesLine(s.habit, data.facts))
                  : settlesLine(s.habit, data.facts)}
            </p>
          </section>
        )
      })}
      <section className="flex flex-col gap-1.5 rounded-2xl bg-surface-2 px-4 py-3.5">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
          If the night ends differently
        </p>
        <p className="text-[15px] leading-[1.45]">
          {upper(habits.map((h) => waitingPhrase(h, data.goals, data.facts)).join(' and '))}{' '}
          {phone ? (
            <>
              and the day is stamped <b>Won</b> when you wake up.
            </>
          ) : (
            <>
              before 1 AM, so the day is stamped <b>Won</b> at once.
            </>
          )}
        </p>
        <p className="text-[15px] leading-[1.45]">
          {phone ? (
            <>
              If anything is missed, the day is <b>Lost</b> in the morning.
            </>
          ) : (
            <>
              Still short at 1 AM, so it is <b>Lost</b>. Final, no 4-day wait.
            </>
          )}
        </p>
        {fitbit && (
          <p className="text-[15px] leading-[1.45]">
            No Fitbit data at all by 1 AM (phone off): it stays waiting until data arrives, so a
            sync gap never costs you the day.
          </p>
        )}
      </section>
      <Link to="/" className={`${btn.primary} grid place-items-center`}>
        Back to Today
      </Link>
    </>
  )
}

function AutoRule({ children }: { children: ReactNode }) {
  return <p className="text-[13px] text-muted">{children}</p>
}

/** Each source of a habit that needs several: "Workout · Done", "Steps 6,240 / 7,500" with a bar. */
function PartList({ rows }: { rows: PartRow[] }) {
  return (
    <ul className="flex flex-col gap-2 text-[15px]">
      {rows.map((r) => (
        <li key={r.label} className="flex flex-col gap-1.5">
          <span className="flex items-baseline justify-between gap-3">
            <span>{r.label}</span>
            <span
              className={
                r.ratio === null
                  ? `text-right font-semibold ${r.met ? 'text-pr' : r.late ? 'text-fg' : 'text-muted'}`
                  : 'mono'
              }
            >
              {r.text}
            </span>
          </span>
          {r.ratio !== null && (
            <span className="h-1.5 rounded-full bg-surface-2" aria-hidden="true">
              <span
                className="block h-1.5 rounded-full bg-accent"
                style={{ width: `${Math.round(r.ratio * 100)}%` }}
              />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Calls `onLong` after the pointer has been held still ~450 ms; any lift, leave or scroll cancels it. */
function useLongPress(onLong: () => void, ms = 450) {
  const timer = useRef<number | null>(null)
  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => cancel, [])
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      cancel()
      timer.current = window.setTimeout(() => {
        timer.current = null
        onLong()
      }, ms)
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  }
}

/** One habit: its icon, name and a quiet line on the left, its round toggles on the right, hairline above. */
function HabitRow({
  habit,
  sub,
  controls,
  below,
  onLongPress,
}: {
  habit: Habit
  sub?: ReactNode
  controls: ReactNode
  below?: ReactNode
  onLongPress: () => void
}) {
  const press = useLongPress(onLongPress)
  return (
    <li className="rv-row">
      <div className="flex min-h-16 items-center gap-2 py-3">
        <HabitIcon habit={habit} />
        <div className="min-w-0 flex-1 pl-1 select-none" {...press}>
          <p className="text-[17px] leading-snug font-medium">{habit.name}</p>
          {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">{controls}</div>
      </div>
      {below}
    </li>
  )
}

function Toggle({
  kind,
  on,
  label,
  onClick,
}: {
  kind: 'miss' | 'done'
  on: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      className={`rv-toggle rv-toggle-${kind} ${on ? 'is-on' : ''}`}
      onClick={onClick}
    >
      {kind === 'done' ? <CheckIcon /> : <CloseIcon />}
    </button>
  )
}

/** The review's header: back, the date as an eyebrow, a light display title and one line under it. */
function ReviewHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  const navigate = useNavigate()
  return (
    <header className="flex flex-col gap-2">
      <button
        type="button"
        className={btn.icon}
        aria-label="Back"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
      >
        <ChevronLeft />
      </button>
      <p className="eyebrow pt-2">{eyebrow}</p>
      <h1 className="rv-title">{title}</h1>
      {sub && <p className="text-[15px] text-muted">{sub}</p>}
    </header>
  )
}

/** The one question for the whole day: a sentence, where the guess came from, and the reasons. */
function WhySentence({
  names,
  reason,
  guess,
  chips,
  onPick,
}: {
  names: string[]
  reason: BucketReason | null
  guess: { reason: BucketReason; because: string } | null
  chips: BucketReason[]
  onPick: (reason: BucketReason | null) => void
}) {
  const [more, setMore] = useState(false)
  const parts = missedNames(names)
  const say = reason ? REASON_SAY[reason] : null
  const pick = (r: BucketReason) => {
    onPick(r === reason ? null : r)
    setMore(false)
  }
  return (
    <section aria-label="Why" className="flex flex-col gap-4 pt-2">
      <p className="rv-say" aria-live="polite" data-testid="review-sentence">
        Missed{' '}
        {parts.map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}
        {say ? (
          <>
            {' '}
            because {say.lead} <u>{say.key}</u>.
          </>
        ) : (
          <>
            . <span className="rv-say-q">What got in the way?</span>
          </>
        )}
      </p>
      {guess && reason === guess.reason && (
        <p className="flex items-center gap-2 text-[13px] text-muted">
          <i className="rv-dot" aria-hidden="true" />
          Guessed from {guess.because}. Tap another to change.
        </p>
      )}
      <div
        className="rv-chips -mx-4 flex gap-2 overflow-x-auto px-4"
        role="group"
        aria-label="Reason"
      >
        {chips.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={r === reason}
            className={`rv-chip ${r === reason ? 'is-on' : ''}`}
            onClick={() => pick(r)}
          >
            {REASON_LABEL[r]}
          </button>
        ))}
        <button
          type="button"
          aria-expanded={more}
          className="rv-chip rv-chip-more"
          onClick={() => setMore((m) => !m)}
        >
          {more ? 'Fewer' : 'More…'}
        </button>
      </div>
      {more && (
        <div role="group" aria-label="All reasons" className="flex flex-col gap-3">
          {MISS_BUCKETS.map((bucket) => (
            <div key={bucket.id} className="flex flex-col gap-1.5">
              <p className="eyebrow">{BUCKET_LABEL[bucket.id]}</p>
              <div className="flex flex-wrap gap-2">
                {bucket.reasons.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={r === reason}
                    className={`rv-chip rv-chip-sm ${r === reason ? 'is-on' : ''}`}
                    onClick={() => pick(r)}
                  >
                    {REASON_LABEL[r]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {!reason && (
        <p className="text-[13px] text-muted">Optional. Without a reason it is kept as not said.</p>
      )}
    </section>
  )
}

/** Evening review: decide each habit still open, say why once if any were missed, close the day. */
export function ReviewScreen() {
  const params = useParams()
  const navigate = useNavigate()
  const today = todayISODate()
  const date = params.date && ISO.test(params.date) ? params.date : today
  useMinute()
  const now = new Date()
  const settings = useSettings()
  const day = useDay(date)
  const statuses = useTodayHabits(date)
  const allDays = useDays('2000-01-01', '2999-12-31')
  const data = useReviewData(date)
  const off = useDayOff(date)?.on
  const earlier = useEarlierOpenDays(date)
  const [marks, setMarks] = useState<Record<string, Mark>>({})
  const [amounts, setAmounts] = useState<Record<string, number>>({})
  /** The reason the owner picked or cleared; undefined while the guess stands. */
  const [picked, setPicked] = useState<BucketReason | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    if (params.date && !ISO.test(params.date)) navigate('/review', { replace: true })
  }, [params.date, navigate])

  if (!settings || !day || !statuses || !allDays || !data) return null
  const startHour = settings.reviewStartHour ?? 20
  const gate = reviewGate(date, today, now.getHours(), startHour)
  const reviewed = Boolean(day.record?.reviewAt) || day.state === 'paused'

  const shell = (title: string, sub: string | undefined, body: ReactNode) => (
    <div className="flex flex-col gap-4">
      <ReviewHead eyebrow={longDayLabel(date)} title={title} sub={sub} />
      {body}
    </div>
  )

  if (closed || reviewed)
    return shell(
      'Review',
      formatLongDate(date),
      <>
        <Stamp date={date} closedNow={closed} />
        <ReviewMoney date={date} quiet />
      </>,
    )
  if (gate !== 'open') {
    return shell(
      'Review',
      undefined,
      <section className={`${card} flex flex-col gap-2`}>
        <p className="text-[15px]">
          {gate === 'too-early'
            ? `The review opens at ${String(startHour).padStart(2, '0')}:00.`
            : 'This day is closed. Days can be finished for four days after they end.'}
        </p>
        <Link to="/" className={`${btn.secondary} grid place-items-center`}>
          Back to Today
        </Link>
      </section>,
    )
  }

  const groups = reviewGroups(statuses, data.open)
  const rows = [...groups.needs, ...groups.waiting]
  const waitingIds = new Set(groups.waiting.map((s) => s.habit.id!))
  const decided = effectiveMarks(groups.needs, marks, amounts)
  const allMarks = { ...marks, ...decided }
  const complete = reviewComplete(rows, allMarks, waitingIds)
  const left = undecidedCount(rows, allMarks, waitingIds)
  const waitingNow = waitingLeft(groups.waiting, allMarks)
  const lostAtOne = settledLeft(groups.settled, allMarks)
  const closeText = closeLabel(left, waitingNow)

  // The day's one question: asked only when something was marked missed in this review.
  const missed = rows.filter((s) => allMarks[s.habit.id!]?.kind === 'missed')
  const guess = missed.length
    ? missGuess({
        asleepMinutes: data.facts.asleepMinutes,
        nightOutLastNight: data.nightOutLastNight,
        usual: usualReasonForAll(
          allDays,
          missed.map((s) => s.habit.id!),
          date,
        ),
      })
    : null
  const reason = picked === undefined ? (guess?.reason ?? null) : picked
  const chips = chipReasons({
    guess: guess?.reason ?? null,
    selected: reason,
    used: mostUsedReasons(allDays, date),
  })

  const setMark = (id: string, mark: Mark | undefined) =>
    setMarks((m) => {
      const next = { ...m }
      if (mark) next[id] = mark
      else delete next[id]
      return next
    })
  const toggle = (id: string, mark: Mark) =>
    setMark(id, marks[id]?.kind === mark.kind ? undefined : mark)
  const setAside = (id: string) => setMark(id, { kind: 'rest', pause: 'rest' })
  const toggleAside = (id: string) =>
    marks[id]?.kind === 'rest' ? setMark(id, undefined) : setAside(id)

  const amountOf = (s: TodayHabitStatus) => amounts[s.habit.id!] ?? s.value ?? 0

  async function close() {
    if (!complete || busy || !day || !statuses) return
    setBusy(true)
    setError(null)
    try {
      const misses: DayMiss[] = []
      for (const row of [...groups.needs, ...groups.waiting, ...groups.settled]) {
        const id = row.habit.id!
        const mark = allMarks[id]
        if (!mark) continue
        const { habit } = row
        if (mark.kind === 'done') {
          const target = habit.targetValue
          if (isAmountHabit(habit) && target) {
            const value = amountOf(row)
            await upsertHabitLog(id, date, { value, completed: value >= target })
          } else {
            await upsertHabitLog(id, date, { completed: true })
          }
        } else if (mark.kind === 'missed') {
          // A real partial amount is kept; the habit is then marked missed on top of it.
          if (isAmountHabit(habit) && amountOf(row) > 0)
            await upsertHabitLog(id, date, { value: amountOf(row), completed: false })
          await markHabitMissed(id, date)
          // The day's one reason goes on every habit missed tonight; none is saved as "not said".
          misses.push(reasonMiss('habit', id, reason))
        } else {
          await setHabitExcused(id, date, mark.pause)
        }
      }
      const score = await habitScore(date)
      await closeDayReview({
        date,
        // Written non-negotiables aren't part of this review: only the ones already done carry over.
        nonNegotiables: (day.record?.nonNegotiables ?? []).filter((item) => item.done),
        misses,
        habitsDue: score.due,
        habitsDone: score.done,
        autoWaiting: waitingNow,
        autoMissed: score.autoMissed,
      })
      setClosed(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not close the day. Try again.')
      setBusy(false)
    }
  }

  /** The quiet way to set a habit aside without a long press. */
  const asideButton = (s: TodayHabitStatus) => {
    const id = s.habit.id!
    return (
      <button
        type="button"
        aria-pressed={marks[id]?.kind === 'rest'}
        aria-label={`${s.habit.name}, set aside`}
        className="rv-more grid size-11 place-items-center rounded-full text-muted"
        onClick={() => toggleAside(id)}
      >
        <MoreIcon />
      </button>
    )
  }

  const missButton = (s: TodayHabitStatus) => (
    <Toggle
      kind="miss"
      on={marks[s.habit.id!]?.kind === 'missed'}
      label={`${s.habit.name}, missed`}
      onClick={() => toggle(s.habit.id!, { kind: 'missed' })}
    />
  )

  /** When set aside: the kind chips under the row. */
  const asideKinds = (id: string) => {
    const mark = marks[id]
    return (
      mark?.kind === 'rest' && (
        <div className="flex flex-wrap gap-2 pb-3" role="group" aria-label="Set aside for">
          {PAUSE_KINDS.map((pause: PauseKind) => (
            <button
              key={pause}
              type="button"
              aria-pressed={mark.pause === pause}
              className={`rv-chip rv-chip-sm ${mark.pause === pause ? 'is-on' : ''}`}
              onClick={() => setMark(id, { kind: 'rest', pause })}
            >
              {PAUSE_LABEL[pause]}
            </button>
          ))}
        </div>
      )
    )
  }

  const asideSub = (id: string) => {
    const mark = marks[id]
    return mark?.kind === 'rest' ? `Set aside · ${PAUSE_LABEL[mark.pause]}` : null
  }

  const needRow = (s: TodayHabitStatus) => {
    const id = s.habit.id!
    const mark = marks[id]
    const target = isAmountHabit(s.habit) ? s.habit.targetValue! : null
    if (target) {
      const value = amountOf(s)
      const reached = value >= target
      const step = (direction: 1 | -1) => {
        setAmounts((a) => ({ ...a, [id]: stepAmount(value, direction, target) }))
        if (mark?.kind !== 'rest') setMark(id, undefined)
      }
      return (
        <HabitRow
          key={id}
          habit={s.habit}
          sub={asideSub(id) ?? (reached ? 'Target reached, counts as done' : 'Enter what you had')}
          onLongPress={() => setAside(id)}
          controls={
            <>
              {asideButton(s)}
              {missButton(s)}
            </>
          }
          below={
            <>
              <div className="flex items-center gap-3 pb-3">
                <button
                  type="button"
                  aria-label={`Less ${s.habit.name}`}
                  className="rv-step"
                  onClick={() => step(-1)}
                >
                  −
                </button>
                <p className="mono flex-1 text-center text-[17px]" aria-live="polite">
                  {value}{' '}
                  <span className="text-muted">
                    / {target}
                    {s.habit.unit ? ` ${s.habit.unit}` : ''}
                  </span>
                </p>
                <button
                  type="button"
                  aria-label={`More ${s.habit.name}`}
                  className="rv-step"
                  onClick={() => step(1)}
                >
                  +
                </button>
              </div>
              <p className="pb-3 text-[13px] text-muted">
                Steps of {amountStep(target)}. Reaching {target} ticks it.
              </p>
              {asideKinds(id)}
            </>
          }
        />
      )
    }
    return (
      <HabitRow
        key={id}
        habit={s.habit}
        sub={asideSub(id)}
        onLongPress={() => setAside(id)}
        controls={
          <>
            {asideButton(s)}
            {missButton(s)}
            <Toggle
              kind="done"
              on={mark?.kind === 'done'}
              label={`${s.habit.name}, done`}
              onClick={() => toggle(id, { kind: 'done' })}
            />
          </>
        }
        below={asideKinds(id)}
      />
    )
  }

  const waitRow = (s: TodayHabitStatus) => {
    const id = s.habit.id!
    const live = liveValue(s.habit, data.facts, data.goals)
    const parts = partRows(s.habit, data.facts, data.goals)
    const note = phoneNote(s.habit, data.facts)
    return (
      <HabitRow
        key={id}
        habit={s.habit}
        sub={
          asideSub(id) ??
          (marks[id]?.kind === 'missed'
            ? 'Marked missed'
            : live
              ? `${live.value} / ${live.goal} · ${settlesLine(s.habit, data.facts)}`
              : `Waiting · ${settlesLine(s.habit, data.facts)}`)
        }
        onLongPress={() => setAside(id)}
        controls={
          <>
            {asideButton(s)}
            {missButton(s)}
          </>
        }
        below={
          <div className="flex flex-col gap-2 pb-3">
            {live && (
              <div className="rv-track" aria-hidden="true">
                <div style={{ width: `${Math.round(live.ratio * 100)}%` }} />
              </div>
            )}
            {parts && <PartList rows={parts} />}
            <AutoRule>
              {isFitbitHabit(s.habit) || !note ? `${syncedLine(data.syncedAt)}. ` : ''}
              {note ??
                (parts
                  ? 'Ticks when all are met; settles by itself at 1 AM.'
                  : 'Settles by itself at 1 AM, so you can leave it.')}
            </AutoRule>
            {asideKinds(id)}
          </div>
        }
      />
    )
  }

  const settledRow = (s: TodayHabitStatus) => {
    const id = s.habit.id!
    const phone = isPhoneHabit(s.habit) ? partRows(s.habit, data.facts, data.goals) : null
    return (
      <HabitRow
        key={id}
        habit={s.habit}
        sub={asideSub(id) ?? settledLine(s.habit, data.facts, data.goals)}
        onLongPress={() => setAside(id)}
        controls={asideButton(s)}
        below={
          <>
            {phone && (
              <div className="pb-2">
                <PartList rows={phone} />
              </div>
            )}
            {marks[id]?.kind !== 'rest' && (
              <p className="pb-3 text-[13px] text-muted">
                {phone
                  ? 'The day is lost. If the times are wrong, tick it yourself in Habits: your tap always wins.'
                  : 'The day is lost'}
              </p>
            )}
            {asideKinds(id)}
          </>
        }
      />
    )
  }

  /** What is on hold: a habit about training done anyway can be counted; the rest are one line. */
  const pausedGroup = () => {
    const trained =
      data.trainedMinutes > 0 ? groups.paused.filter((s) => habitArea(s.habit) === 'move') : []
    const others = groups.paused.filter((s) => !trained.includes(s))
    return (
      <section className="flex flex-col">
        <h2 className={sectionHead}>
          {off ? OFF_HEADING[off.kind] : 'Set aside'} · {groups.paused.length}
        </h2>
        {trained.length > 0 && (
          <ul className="rv-list">
            {trained.map((s) => (
              <li key={s.habit.id} className="rv-row">
                <div className="flex min-h-16 items-center gap-2 py-3">
                  <HabitIcon habit={s.habit} className="icon-tile-paused" />
                  <div className="min-w-0 flex-1 pl-1">
                    <p className="text-[17px] leading-snug font-medium">{s.habit.name}</p>
                    <p className="tabular mt-0.5 text-[13px] text-muted">
                      {trainedLine(data.trainedMinutes, date, today)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`${btn.ghost} shrink-0`}
                    aria-label={`Count ${s.habit.name}`}
                    onClick={() => void attempt(() => countAsDone(s.habit.id!, date))}
                  >
                    Count it
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {others.length > 0 && (
          <p className="border-t border-line py-3 text-[13px] text-muted">
            {alsoPausedLine(
              others.map((s) => s.habit.name),
              trained.length > 0,
            )}
          </p>
        )}
      </section>
    )
  }

  const nothing = groups.needs.length + groups.waiting.length + groups.settled.length === 0
  const sub = reviewSubLine({
    // Saved ticks plus the ones marked done here, so the count follows your taps.
    done: day.habitsDone + rows.filter((r) => allMarks[r.habit.id!]?.kind === 'done').length,
    due: day.habitsDue,
    date,
    today,
    now,
    startHour,
  })

  return shell(
    'Close the day',
    sub,
    <>
      {nothing && (
        <p className="text-[15px] text-muted">
          Everything due is already done or set aside. Close the day to stamp it.
        </p>
      )}

      {groups.needs.length > 0 && (
        <section className="flex flex-col">
          <h2 className={sectionHead}>Needs you · {groups.needs.length}</h2>
          <ul className="rv-list">{groups.needs.map(needRow)}</ul>
        </section>
      )}

      {groups.waiting.length > 0 && (
        <section className="flex flex-col">
          <h2 className={sectionHead}>Still syncing · {groups.waiting.length}</h2>
          <ul className="rv-list">{groups.waiting.map(waitRow)}</ul>
        </section>
      )}

      {groups.settled.length > 0 && (
        <section className="flex flex-col">
          <h2 className={sectionHead}>Settled · {groups.settled.length}</h2>
          <ul className="rv-list">{groups.settled.map(settledRow)}</ul>
          {lostAtOne > 0 && !groups.settled.every((r) => isPhoneHabit(r.habit)) && (
            <p className="text-[13px] text-muted">
              A settled habit is final: the day is lost. Set it aside to take it out.
            </p>
          )}
        </section>
      )}

      {groups.paused.length > 0 && pausedGroup()}

      {rows.length > 0 && (
        <p className="text-[13px] text-muted">Hold a habit, or tap ⋯, to set it aside.</p>
      )}

      {missed.length > 0 && (
        <WhySentence
          names={missed.map((s) => s.habit.name)}
          reason={reason}
          guess={guess}
          chips={chips}
          onPick={setPicked}
        />
      )}

      {groups.done.length > 0 && (
        <details className="rv-done">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-[13px] text-muted">
            <span>Done · {groups.done.length}</span>
            <span className="truncate">{groups.done.map((s) => s.habit.name).join(' · ')}</span>
          </summary>
          <ul className="flex flex-col gap-2 pb-3 text-[15px]">
            {groups.done.map((s) => (
              <li key={s.habit.id} className="flex items-center gap-3">
                <HabitIcon habit={s.habit} size={32} />
                <span className="min-w-0 flex-1">{s.habit.name}</span>
                <span className="text-muted">{s.setBy === 'auto' ? 'Auto' : 'You'}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <ReviewMoney date={date} />

      {error && (
        <p role="alert" className="text-[15px] text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        className={`${btn.primary} w-full`}
        disabled={!complete || busy}
        onClick={() => void close()}
      >
        {closeText}
      </button>

      <DayOffButton date={date} />

      {earlier && earlier.length > 0 && (
        <>
          <h2 className={sectionHead}>Earlier days still open</h2>
          <ul className="flex flex-col gap-2">
            {earlier.map((d) => {
              const v = finishRowView({ ...d, isToday: false })
              return (
                <li key={d.date}>
                  <Link
                    to={`/review/${d.date}`}
                    className={`${card} press flex min-h-12 items-center justify-between gap-3`}
                  >
                    <span className="flex flex-col">
                      <span className="text-[15px] font-semibold">{v.title}</span>
                      <span
                        className={`text-[13px] ${v.tone === 'plain' ? 'text-muted' : 'text-danger'}`}
                      >
                        {v.line}
                      </span>
                    </span>
                    <span className="text-[15px] font-bold text-accent">Finish →</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>,
  )
}
