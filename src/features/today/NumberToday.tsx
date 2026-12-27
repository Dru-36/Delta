import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from '../../components/icons'
import { toLocalDate, type LocalDate } from '../../domain/dates'
import { formatWholeINR } from '../../life/shared/lib/money'
import { reviewButtonState, ReviewAction } from '../habits/dayTile'
import { HabitsSheet, NoHabits } from '../habits/HabitsSheet'
import { HabitTile } from '../habits/HabitTile'
import { useDayTile } from '../habits/useDayTile'
import { kcalText } from '../health/energyView'
import { Burned, Macros } from '../health/foodParts'
import { dialSubs, healthPath } from '../health/format'
import { HealthNotices } from '../health/HealthNotices'
import { readings } from '../health/readings'
import { TodayInsight } from '../health/TodayHealth'
import { useHealth } from '../health/useHealth'
import { useActivityDay, useFoodDay } from '../health/useTodayHealth'
import { toSortLine } from '../money/sortView'
import { useTodayMoney } from '../money/useTodayMoney'
import { PhoneCard } from '../phone/PhoneCard'
import { TodayPlanCard } from '../plan/TodayPlanCard'

const n = (v: number) => v.toLocaleString('en-GB')

/** The page's one figure, as large as its own length and the screen allow. */
function Big({ children, tall = false }: { children: string; tall?: boolean }) {
  // Commas and points are thin: three of them take about the width of one figure.
  const width = [...children].reduce((w, ch) => w + (/[,.]/.test(ch) ? 0.36 : 1), 0)
  return (
    <span
      className={`nm-big ${tall ? 'nm-big-tall' : ''} ${children.includes(',') ? 'nm-big-comma' : ''}`}
      style={{ '--n': width } as CSSProperties}
    >
      {children}
    </span>
  )
}

function Page({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={`nm-page nm-${name}`}>
      {children}
    </section>
  )
}

/** Sleep, recovery and strain as three bands of colour, with the date over the first. */
function BodyPage({ date, top }: { date: LocalDate; top: ReactNode }) {
  const s = useHealth(date).scores
  const subs = dialSubs(s, date === toLocalDate())
  const m = s?.healthMonitor
  return (
    <section aria-label="Sleep, recovery and strain" className="nm-page nm-bands">
      {readings(s).map((r) => (
        <div key={r.key} className={`nm-band nm-${r.key}`}>
          {r.key === 'sleep' && top}
          <Link to={healthPath(r.key, date)} aria-label={r.aria} className="press nm-band-row">
            <span className="min-w-0">
              <span className="block text-[20px] font-bold">{r.label}</span>
              <span className="block text-[15px] font-medium">{subs[r.key]}</span>
            </span>
            <b className="nm-band-fig" data-none={!r.text}>
              {r.text ?? '–'}
              {r.unit && <span className="nm-unit">{r.unit}</span>}
            </b>
          </Link>
          {r.key === 'recovery' && m && (
            <Link
              to={healthPath('monitor', date)}
              className="press tabular -mb-2 flex min-h-11 items-center gap-1 self-start text-[15px] font-medium"
            >
              Health Monitor
              {m.measured > 0
                ? `, ${m.inRange} of ${m.measured} in range`
                : ', building your ranges'}
              <ChevronRight className="size-4 shrink-0" />
            </Link>
          )}
        </div>
      ))}
    </section>
  )
}

/** What is left to win today, with every habit as a button. Won, it shows the run. */
function DayPage() {
  const tile = useDayTile()
  const [sheet, setSheet] = useState(false)
  if (!tile) return null
  const { pending, left, run, headline, sub, toGo, review, warning, todays, today } = tile
  const won = tile.day.state === 'won'
  const days = run?.run ?? 0
  const lead = pending ? 'Left to win today' : won ? 'Day won. In a row' : headline
  return (
    <Page name="day" label="Day verdict">
      <p className="nm-lead">{lead}</p>
      <Big tall>{String(pending ? left : days)}</Big>
      <div className="grid grid-cols-2 gap-2">
        {[...todays.filter((s) => s.due || s.completed), ...tile.onHold].map((s) => (
          <HabitTile key={s.habit.id} status={s} date={today} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setSheet(true)}
          aria-label="Open today's habits"
          className="press flex min-h-11 min-w-0 items-center gap-1 text-left text-[15px] font-medium"
        >
          <span>{pending ? sub.replace(`${toGo} · r`, 'R') : sub}</span>
          <ChevronRight className="size-4 shrink-0" />
        </button>
        <ReviewAction
          state={reviewButtonState(review, pending)}
          review={review}
          className="border-2 border-fg bg-fg text-[15px] font-bold text-[var(--bg)]"
          off="!bg-transparent !text-fg"
        />
      </div>
      {warning && <p className="text-[15px] font-semibold">{warning}</p>}
      <TodayPlanCard />
      <HabitsSheet tile={tile} open={sheet} onClose={() => setSheet(false)} />
    </Page>
  )
}

function FuelPage({ date }: { date: LocalDate }) {
  const f = useFoodDay(date)
  if (!f)
    return (
      <Page name="fuel" label="Food">
        <p className="nm-lead">Fuel</p>
        <p className="text-[15px] font-medium">
          Nothing from Fitbit yet. Meals you log there show here.
        </p>
      </Page>
    )
  const { food, mode } = f
  const c = food.calories
  const counts = food.state !== 'nothing' && c.goal != null
  const [lead, value] = !counts
    ? ['Kcal eaten', c.eaten]
    : c.over
      ? ['Kcal over', c.over]
      : ['Kcal left', c.left!]
  return (
    <Page name="fuel" label="Food">
      <Link to={healthPath('energy', date)} className="press flex flex-col gap-3">
        <span className="nm-lead">{lead}</span>
        <Big>{kcalText(value)}</Big>
        <span className="tabular text-[17px] font-medium">
          {food.state === 'nothing'
            ? mode === 'food-off'
              ? 'Allow your food log in Settings.'
              : 'Nothing in your Fitbit food log yet.'
            : c.goal != null
              ? `${kcalText(c.eaten)} of ${kcalText(c.goal)} eaten`
              : 'No daily goal set'}
        </span>
        <Macros food={food} />
        {food.hint && <span className="text-[15px] font-semibold">{food.hint}</span>}
        <Burned food={food} />
      </Link>
      {food.noGoals && (
        <Link
          to="/settings/goals"
          className="press inline-flex min-h-11 items-center self-start text-[15px] font-bold underline underline-offset-4"
        >
          Set daily goals
        </Link>
      )}
    </Page>
  )
}

function WorkPage({ date, training }: { date: LocalDate; training: ReactNode }) {
  const v = useActivityDay(date)
  const a = v?.a
  const toGo = a?.steps != null && !a.met ? a.goal - a.steps : null
  return (
    <Page name="work" label="Work">
      {a && (
        <>
          <p className="nm-lead">
            {toGo != null ? 'Steps to go' : a.met ? 'Steps. Goal met' : 'Steps'}
          </p>
          <Big>{toGo != null ? n(toGo) : a.steps != null ? n(a.steps) : '–'}</Big>
          <p className="tabular text-[17px] font-medium">
            {a.steps != null && toGo != null && `${n(a.steps)} of ${n(a.goal)} done. `}
            {a.azmWeek} of {a.azmTarget} zone minutes this week.
          </p>
        </>
      )}
      {training}
      <PhoneCard key={`phone-${date}`} date={date} />
      <TodayInsight date={date} />
    </Page>
  )
}

function LifePage({ isToday, foot }: { isToday: boolean; foot: ReactNode }) {
  const money = useTodayMoney()
  const v = isToday ? money?.view : undefined
  const over = v ? v.overToday > 0 : false
  return (
    <Page name="life" label="Life">
      {v && (
        <Link to="/money" aria-label="Money" className="press flex flex-col gap-2">
          <span className="nm-lead">{over ? 'Over today’s line' : 'Safe to spend today'}</span>
          <Big>{formatWholeINR(over ? v.overToday : v.safe)}</Big>
          <span className="tabular text-[17px] font-medium">
            {v.monthOver > 0
              ? `${formatWholeINR(v.monthOver)} over in ${v.monthName}`
              : `${formatWholeINR(v.monthLeft)} left in ${v.monthName}`}
            , {v.pace.word}. {formatWholeINR(v.spentToday)} spent today.
          </span>
        </Link>
      )}
      {isToday && money && money.toSort > 0 && (
        <Link
          to="/money/inbox"
          className="press nm-line flex min-h-12 items-center justify-between text-[15px] font-semibold"
        >
          <span>{toSortLine(money.toSort)}</span>
          <span>Sort</span>
        </Link>
      )}
      {foot}
    </Page>
  )
}

/**
 * Today in One number: a full screen a subject, each one colour with one figure. Swipe up from the body
 * to the day, fuel, work and life. An earlier day leaves out what only today has.
 */
export function NumberToday({
  date,
  top,
  tracksHabits,
  training,
  foot,
}: {
  date: LocalDate
  /** The date pager, run and Settings: over the first page's colour. */
  top: ReactNode
  tracksHabits: boolean
  training: ReactNode
  foot: ReactNode
}) {
  const isToday = date === toLocalDate()
  return (
    <div className="nm-pages">
      <BodyPage
        date={date}
        top={
          <>
            <div className="flex flex-col gap-3">{top}</div>
            <HealthNotices date={date} />
          </>
        }
      />
      {isToday && (tracksHabits ? <DayPage /> : <NoHabitsPage />)}
      <FuelPage date={date} />
      <WorkPage date={date} training={training} />
      <LifePage isToday={isToday} foot={foot} />
    </div>
  )
}

function NoHabitsPage() {
  return (
    <Page name="day" label="Day">
      <NoHabits />
      <TodayPlanCard />
    </Page>
  )
}
