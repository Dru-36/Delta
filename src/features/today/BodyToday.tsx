import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from '../../components/icons'
import { card } from '../../components/ui'
import { toLocalDate, type LocalDate } from '../../domain/dates'
import type { HealthDay } from '../../db/types'
import type { HealthScores } from '../../domain/health'
import { reviewButtonState, ReviewAction } from '../habits/dayTile'
import { HabitRows } from '../habits/HabitRows'
import { HabitsSheet, NoHabits } from '../habits/HabitsSheet'
import { useDayTile } from '../habits/useDayTile'
import { ActivityCard } from '../health/ActivityCard'
import { FoodCard } from '../health/FoodCard'
import { BAND_WORD, healthPath } from '../health/format'
import { HealthNotices } from '../health/HealthNotices'
import { kcalText } from '../health/energyView'
import { readings } from '../health/readings'
import { TodayInsight } from '../health/TodayHealth'
import { useHealth } from '../health/useHealth'
import { useActivityDay, useFoodDay } from '../health/useTodayHealth'
import { formatMinutes } from '../workout/format'
import { BodyFigure, type Part } from './BodyFigure'
import { TodayMoneyCard } from '../money/TodayMoneyCard'
import { PhoneCard } from '../phone/PhoneCard'
import { TodayPlanCard } from '../plan/TodayPlanCard'

/** Where each part's number sits beside the figure, from the top of the stage. */
const PLACE: Record<Part, { side: 'L' | 'R'; top: number }> = {
  sleep: { side: 'R', top: 4 },
  recovery: { side: 'L', top: 76 },
  fuel: { side: 'R', top: 122 },
  strain: { side: 'L', top: 190 },
  steps: { side: 'R', top: 262 },
}

const clock = (iso: string | null | undefined) => {
  const t = iso ? new Date(iso) : null
  return t && !Number.isNaN(t.getTime())
    ? t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : '–'
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dd className="hb-mid text-[21px] whitespace-nowrap">{value}</dd>
      <dt className="text-[13px] text-muted">{label}</dt>
    </div>
  )
}

function More({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="press inline-flex min-h-11 items-center gap-0.5 text-[15px] font-semibold whitespace-nowrap"
    >
      {children}
      <ChevronRight className="size-4" />
    </Link>
  )
}

function SleepDetail({
  s,
  row,
  date,
}: {
  s: HealthScores | null
  row: HealthDay | undefined
  date: LocalDate
}) {
  const night = s?.sleep.night
  return (
    <>
      <h2 className="serif text-[22px]">Sleep</h2>
      {night && s ? (
        <>
          <p className="tabular text-[15px]">
            <b className="font-semibold">{formatMinutes(night.asleepMin)}</b> asleep. You need{' '}
            {formatMinutes(s.sleep.needHours * 60)}.
          </p>
          <dl className="grid grid-cols-3 gap-2 [&>div]:flex [&>div]:flex-col-reverse [&>div]:justify-end">
            <Fact value={night.deepMin != null ? formatMinutes(night.deepMin) : '–'} label="Deep" />
            <Fact value={night.remMin != null ? formatMinutes(night.remMin) : '–'} label="REM" />
            <Fact value={clock(row?.sleep_start)} label="Asleep at" />
          </dl>
        </>
      ) : (
        <p className="text-[15px] text-muted">No sleep came in for this night.</p>
      )}
      <More to={healthPath('sleep', date)}>All of sleep</More>
    </>
  )
}

function RecoveryDetail({ s, date }: { s: HealthScores | null; date: LocalDate }) {
  const r = s?.recovery
  const m = s?.healthMonitor
  const vital = (key: string) => m?.vitals.find((v) => v.key === key)?.value ?? null
  const hr = vital('restingHr')
  const hrv = vital('hrv')
  return (
    <>
      <h2 className="serif text-[22px]">Recovery</h2>
      <p className="text-[15px]">
        {r?.status === 'scored' ? (
          <b className="font-semibold">{BAND_WORD[r.band]}</b>
        ) : r && r.nights < r.needed ? (
          `${r.nights} of ${r.needed} nights in. Then your recovery shows here.`
        ) : (
          <span className="text-muted">No recovery reading for this day.</span>
        )}
      </p>
      <dl className="grid grid-cols-3 gap-2 [&>div]:flex [&>div]:flex-col-reverse [&>div]:justify-end">
        <Fact value={hr != null ? String(Math.round(hr)) : '–'} label="Resting pulse" />
        <Fact value={hrv != null ? `${Math.round(hrv)} ms` : '–'} label="HRV" />
        <Fact
          value={m && m.measured > 0 ? `${m.inRange} of ${m.measured}` : '–'}
          label="In range"
        />
      </dl>
      <div className="flex flex-wrap gap-x-5">
        <More to={healthPath('recovery', date)}>All of recovery</More>
        <More to={healthPath('monitor', date)}>Health Monitor</More>
      </div>
    </>
  )
}

/**
 * Today in Your body: the figure holds the day's five readings (sleep at the head, recovery at the
 * chest, food at the core, training in the arms, steps in the legs). Tapping one opens its details
 * under the figure. Habits, the plan, money, goals and weight follow.
 */
export function BodyToday({
  date,
  tracksHabits,
  training,
  foot,
}: {
  date: LocalDate
  tracksHabits: boolean
  /** The week strip and the day's workouts, the same as every look's. */
  training: ReactNode
  /** Goals and weight. */
  foot: ReactNode
}) {
  const [part, setPart] = useState<Part>('recovery')
  const h = useHealth(date)
  const food = useFoodDay(date)
  const steps = useActivityDay(date)
  const isToday = date === toLocalDate()
  const s = h.scores
  const [sleep, recovery, strain] = readings(s)
  const c = food?.food.calories
  const kcal =
    !c || food.food.state === 'nothing'
      ? { n: '–', label: 'Food', say: 'Food, no data' }
      : c.goal == null
        ? { n: kcalText(c.eaten), label: 'Kcal eaten' }
        : c.over
          ? { n: kcalText(c.over), label: 'Kcal over' }
          : { n: kcalText(c.left!), label: 'Kcal left' }
  const walked = steps?.a.steps
  const tags: { part: Part; n: string; label: string; say?: string }[] = [
    { part: 'sleep', n: `${sleep!.text ?? '–'}${sleep!.unit}`, label: 'Sleep', say: sleep!.aria },
    {
      part: 'recovery',
      n: `${recovery!.text ?? '–'}${recovery!.unit}`,
      label: 'Recovery',
      say: recovery!.aria,
    },
    { part: 'fuel', ...kcal },
    { part: 'strain', n: strain!.text ?? '–', label: 'Strain', say: strain!.aria },
    {
      part: 'steps',
      n: walked != null ? walked.toLocaleString('en-GB') : '–',
      label: 'Steps',
    },
  ]
  const target = s?.strain.target

  return (
    <>
      <section aria-label="Your body" className="bd-stage">
        <BodyFigure part={part} onPick={setPart} />
        {tags.map((t) => (
          <button
            key={t.part}
            type="button"
            aria-pressed={part === t.part}
            aria-label={t.say}
            onClick={() => setPart(t.part)}
            className={`press bd-tag bd-tag-${PLACE[t.part].side}`}
            style={{ top: PLACE[t.part].top }}
          >
            <b className="hb-mid block">{t.n}</b>
            <span className="block text-[13px] font-semibold">{t.label}</span>
          </button>
        ))}
      </section>
      <HealthNotices date={date} />
      <div className="bd-detail" aria-live="polite">
        {part === 'sleep' && (
          <SleepDetail s={s} row={h.days.find((d) => d.date === date)} date={date} />
        )}
        {part === 'recovery' && <RecoveryDetail s={s} date={date} />}
        {part === 'fuel' &&
          (food ? (
            <FoodCard date={date} />
          ) : (
            <>
              <h2 className="serif text-[22px]">Fuel</h2>
              <p className="text-[15px] text-muted">No food came in from Fitbit for this day.</p>
            </>
          ))}
        {part === 'strain' && (
          <>
            {training}
            <p className="text-[15px]">
              {strain!.text ? (
                <>
                  <b className="font-semibold">{strain!.text}</b> strain{isToday ? ' so far' : ''}.
                </>
              ) : (
                'No strain yet.'
              )}
              {isToday &&
                target &&
                ` Aim for ${Math.round(target.low)}–${Math.round(target.high)}.`}
            </p>
            <More to={healthPath('strain', date)}>All of strain</More>
          </>
        )}
        {part === 'steps' &&
          (steps ? (
            <ActivityCard date={date} />
          ) : (
            <>
              <h2 className="serif text-[22px]">Steps</h2>
              <p className="text-[15px] text-muted">No steps came in for this day.</p>
            </>
          ))}
      </div>
      {isToday && (tracksHabits ? <DayHabitsCard /> : <NoHabits />)}
      <PhoneCard key={`phone-${date}`} date={date} />
      <TodayInsight date={date} />
      {isToday && <TodayPlanCard />}
      {isToday && <TodayMoneyCard />}
      {foot}
    </>
  )
}

/** Today's habits, ticked right here, with what is left as the headline and the evening's review. */
function DayHabitsCard() {
  const tile = useDayTile()
  const [sheet, setSheet] = useState(false)
  if (!tile) return null
  const { pending, headline, toGo, sub, review, warning, todays, today, onHold } = tile
  return (
    <section aria-label="Day verdict" className={`${card} bd-hot flex flex-col gap-1`}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setSheet(true)}
          aria-label="Open today's habits"
          className="press flex min-h-11 min-w-0 flex-1 items-center gap-1 text-left"
        >
          <h2 className="serif text-[24px]">{pending ? toGo : headline}</h2>
          <ChevronRight className="size-4 shrink-0" />
        </button>
        <ReviewAction
          state={reviewButtonState(review, pending)}
          review={review}
          className="bd-review text-[15px] font-bold"
          off="bd-review-off"
        />
      </div>
      <p className="text-[13px] text-muted">{pending ? sub.replace(`${toGo} · r`, 'R') : sub}</p>
      <HabitRows habits={[...todays.filter((s) => s.due || s.completed), ...onHold]} date={today} />
      {warning && <p className="border-t border-line pt-2 text-[13px]">{warning}</p>}
      <HabitsSheet tile={tile} open={sheet} onClose={() => setSheet(false)} />
    </section>
  )
}
