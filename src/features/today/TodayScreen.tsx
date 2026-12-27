import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from '../../components/icons'
import { showToast } from '../../components/toast'
import { btn, card } from '../../components/ui'
import { useActiveSession } from '../../db/queries'
import { STREAK } from '../../domain/config'
import { toLocalDate } from '../../domain/dates'
import type { FitbitWorkout } from '../../db/types'
import { DayCard, GameChallenge, GameHero, GameRank, GameTop } from '../game/GameToday'
import { useCopy, useLook } from '../../themes/look'
import { TodayGoalsCard } from '../goals/TodayGoalsCard'
import { TodayMoneyCard } from '../money/TodayMoneyCard'
import { PhoneCard } from '../phone/PhoneCard'
import { TodayPlanCard } from '../plan/TodayPlanCard'
import { scoreFinishedDays } from '../../life/services/days'
import { useHabits, useWonRun } from '../../life/services/queries'
import { ActivityCard } from '../health/ActivityCard'
import { oldestOpenDate } from '../../life/data/dayRules'
import { DayOffBanner, DayOffButton } from '../dayoff/DayOffBanner'
import { OnHoldTraining } from '../dayoff/OnHoldTraining'
import { useDayOff } from '../dayoff/useDayOff'
import { FoodCard } from '../health/FoodCard'
import { splitFitbit } from '../health/energyView'
import { FitbitRow } from '../health/FitbitRow'
import { useFitbitWorkouts } from '../health/queries'
import { TodayHealth, TodayInsight } from '../health/TodayHealth'
import { refreshHealth } from '../health/sync'
import { useHealthSyncing } from '../health/useHealth'
import { BodyError, setRestDay } from '../body/ops'
import { WeighIn } from '../body/TodayBody'
import { formatDurationLong, formatVolume } from '../workout/format'
import { StartWorkoutSheet } from '../workout/StartWorkoutSheet'
import { useSessionHistory, type SessionSummary } from '../workout/queries'
import { useStartWorkout } from '../workout/WorkoutScreen'
import { BodyToday } from './BodyToday'
import { NumberToday } from './NumberToday'
import { mondayOf, weekOf } from './rhythm'
import { TodayTopBar } from './TodayTopBar'
import { PULL_THRESHOLD, usePullToRefresh } from './usePullToRefresh'
import { useStreak } from './useStreak'
import { WeekStrip } from './WeekStrip'

function StartButton({ date, quiet = false }: { date: string; quiet?: boolean }) {
  const [open, setOpen] = useState(false)
  const onDate = date < toLocalDate() ? date : undefined
  return (
    <div>
      <button type="button" className={`${quiet ? btn.secondary : btn.primary} w-full`} onClick={() => setOpen(true)}>
        Start a workout
      </button>
      {open && <StartWorkoutSheet open onClose={() => setOpen(false)} onDate={onDate} />}
    </div>
  )
}

async function markRest(date: string, on: boolean) {
  try {
    await setRestDay(date, on)
    if (!on) showToast('Rest day removed', () => setRestDay(date, true))
  } catch (e) {
    if (e instanceof BodyError) showToast(e.message)
    else throw e
  }
}

/** A day no longer open can still be marked rest, for the workout streak only. An open one takes time off. */
function RestDay({ date, rested, trained }: { date: string; rested: Set<string>; trained: Set<string> }) {
  const isToday = date === toLocalDate()
  if (rested.has(date)) {
    return (
      <div className="flex items-center gap-3 py-1">
        <p className="min-w-0 flex-1 text-[17px] font-semibold">{isToday ? 'Resting today' : 'Rest day'}</p>
        <button className={`${btn.ghost} shrink-0`} onClick={() => void markRest(date, false)}>
          Undo
        </button>
      </div>
    )
  }
  if (date >= oldestOpenDate(toLocalDate())) return <DayOffButton date={date} />
  const used = weekOf(mondayOf(date)).filter((d) => rested.has(d) && !trained.has(d)).length
  if (used >= STREAK.restPerWeek) return <p className="py-3 text-[15px] text-muted">{used} rest days used this week</p>
  return (
    <div>
      <button className={`${btn.secondary} w-full`} onClick={() => void markRest(date, true)}>
        Mark as rest day
      </button>
    </div>
  )
}

/**
 * The workout's name (up to two lines) over "Done · 52 min · 6,840 kg · 2 records · 124 bpm avg" (the heart
 * rate when Fitbit recorded it too), linking to the session. "Done" leads the second line so a long name can
 * never push it out of view.
 */
function DoneRow({ s, bpm }: { s: SessionSummary; bpm?: number }) {
  return (
    <Link to={`/workout/history/${s.session.id}`} className="press flex items-center gap-3 py-3">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-[17px] leading-snug font-semibold text-balance">{s.title}</span>
        <span className="tabular mt-0.5 block text-[13px] text-muted">
          <span className="font-semibold text-beat">Done</span> · {formatDurationLong(s.durationMs)} · {formatVolume(s.volume)} ·{' '}
          {s.prs > 0 ? <span className="font-semibold text-pr">{s.prs} record{s.prs === 1 ? '' : 's'}</span> : `${s.sets} set${s.sets === 1 ? '' : 's'}`}
          {bpm != null && ` · ${bpm} bpm avg`}
        </span>
      </span>
      <ChevronRight className="shrink-0 text-muted" />
    </Link>
  )
}

/** Under the week: what was done that day, then what can be (a routine, a rest day) or the workout in progress. */
function DayContent({
  date,
  done,
  fitbit,
  bpm,
  streak,
  trained,
}: {
  date: string
  done: SessionSummary[]
  fitbit: FitbitWorkout[]
  bpm: Map<string, number>
  streak: ReturnType<typeof useStreak>
  trained: Set<string>
}) {
  const active = useActiveSession()
  const off = useDayOff(date)?.on
  const today = toLocalDate()
  if (date > today) return <p className="py-3 text-[15px] text-muted">That day has not happened yet.</p>
  const running = date === today && !!active
  return (
    <>
      {done.map((s) => (
        <DoneRow key={s.session.id} s={s} bpm={bpm.get(s.session.id)} />
      ))}
      {fitbit.map((w) => (
        <FitbitRow key={w.id} w={w} />
      ))}
      {running ? (
        <div className="py-3">
          <Link to="/workout/session" className={`${btn.primary} grid place-items-center`}>
            Resume workout
          </Link>
        </div>
      ) : (
        <>
          {done.length === 0 && (
            <div className="flex flex-col gap-2 pt-1 pb-1">
              {off && <OnHoldTraining off={off} date={date} streak={streak?.current ?? 0} />}
              <StartButton date={date} quiet={Boolean(off)} />
              {streak && !off && <RestDay date={date} rested={streak.rested} trained={trained} />}
            </div>
          )}
        </>
      )}
    </>
  )
}

function StartAnother({ date }: { date: string }) {
  const start = useStartWorkout()
  const today = toLocalDate()
  return (
    <button type="button" className={`${btn.secondary} self-center text-[15px]`} onClick={() => void start(null, date < today ? date : undefined)}>
      Start another workout
    </button>
  )
}

export function TodayScreen() {
  const today = toLocalDate()
  const [date, setDate] = useState(today)
  const active = useActiveSession()
  const history = useSessionHistory()
  const streak = useStreak()
  const run = useWonRun(today)
  const habits = useHabits()
  const words = useCopy().screen
  const look = useLook()
  const tracksHabits = (habits?.length ?? 0) > 0
  // Days whose grace window has closed get their verdict.
  useEffect(() => {
    void scoreFinishedDays().catch(() => {})
  }, [today])
  const trained = useMemo(() => {
    const days = new Set<string>()
    for (const s of history ?? []) days.add(toLocalDate(new Date(s.session.started_at)))
    return days
  }, [history])
  const done = (history ?? []).filter((s) => toLocalDate(new Date(s.session.started_at)) === date)
  const running = date === today && !!active
  const dayWorkouts = useFitbitWorkouts(date)
  const { extra, bpmBySession } = splitFitbit(
    (dayWorkouts ?? []).filter((w) => w.date === date),
    done.map((s) => s.session),
  )

  const root = useRef<HTMLDivElement>(null)
  const syncing = useHealthSyncing()
  const pull = usePullToRefresh(root, () => void refreshHealth())
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const indicator = syncing ? 'Updating…' : pull > PULL_THRESHOLD ? 'Release to update' : pull > 0 ? 'Pull to update' : null

  const topBar = (
    <>
      {/* One number draws both on its first page, kept together at the top. */}
      <TodayTopBar date={date} onDate={setDate} streak={streak} run={tracksHabits ? run : undefined} />
      <DayOffBanner key={`off-${date}`} date={date} />
    </>
  )
  const training = (
    <section aria-label="Training" className="mt-4 flex flex-col gap-2">
      <h2 className="serif text-[22px] leading-none font-medium">{words.trainHeading}</h2>
      <div className={card}>
        <WeekStrip date={date} trained={trained} statuses={streak?.statuses ?? new Map()} streak={streak} onPick={setDate} />
        <div className="mt-3 divide-y divide-line [&>:last-child:not(:first-child)]:border-t-0">
          <DayContent date={date} done={done} fitbit={extra} bpm={bpmBySession} streak={streak} trained={trained} />
        </div>
      </div>
    </section>
  )
  const another = done.length > 0 && !running && date <= today && <StartAnother date={date} />
  // Goals and Weight sit side by side; Weight spans both while its field is open.
  const foot = (
    <div className="grid grid-cols-2 items-stretch gap-3 [&>*]:min-w-0 [&>:only-child]:col-span-2">
      {date === today && <TodayGoalsCard />}
      <WeighIn key={date} date={date} />
    </div>
  )
  const trainingAll = (
    <>
      {training}
      {another}
    </>
  )

  return (
    <div ref={root} className="relative flex flex-col gap-[18px]">
      {indicator && (
        <div role="status" className="pointer-events-none absolute inset-x-0 top-[52px] z-10 flex justify-center">
          <span className="tabular flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1 text-[13px] text-muted">
            {syncing && <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-muted border-t-transparent motion-reduce:animate-none" />}
            {indicator}
          </span>
        </div>
      )}
      {look !== 'number' && topBar}
      <div
        className="flex flex-col gap-3"
        style={reduced || pull === 0 ? undefined : { transform: `translateY(${Math.round(pull * 0.35)}px)` }}
      >
        {look === 'number' ? (
          <NumberToday date={date} top={topBar} tracksHabits={tracksHabits} training={trainingAll} foot={foot} />
        ) : look === 'body' ? (
          <BodyToday date={date} tracksHabits={tracksHabits} training={trainingAll} foot={foot} />
        ) : (
          <>
        {date === today && <GameHero />}
        <TodayHealth date={date} />
        {date === today && <DayCard />}
        <FoodCard date={date} />
        <ActivityCard date={date} />
        <PhoneCard key={`phone-${date}`} date={date} />
        <TodayInsight date={date} />
        {date === today && <GameTop />}
        {date === today && <TodayPlanCard />}
        {date === today && tracksHabits && <GameChallenge />}
        {date === today && <TodayMoneyCard />}
        {training}
        {another}
        {tracksHabits && date === today && <GameRank />}
        {foot}
          </>
        )}
      </div>
    </div>
  )
}
