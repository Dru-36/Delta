import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { PlusIcon } from '../../components/icons'
import { RollUp } from '../../components/RollUp'
import { ActionList, Sheet } from '../../components/Sheet'
import { showToast } from '../../components/toast'
import { btn, card } from '../../components/ui'
import { isCheckinHabit } from '../../life/features/habits/checkins'
import { addDays } from '../../life/features/habits/habitMetrics'
import type { Habit, TodayHabitStatus } from '../../life/features/habits/types'
import {
  archiveHabit,
  markHabitMissed,
  MAX_ACTIVE_HABITS,
  reorderHabits,
  unarchiveHabit,
} from '../../life/services/habits'
import { countHabitDay } from '../../life/services/dayOffs'
import {
  useDays,
  useHabitLogs,
  useHabits,
  useTodayHabits,
  useWonRun,
} from '../../life/services/queries'
import { todayISODate } from '../../life/shared/lib/money'
import { useCopy } from '../../themes/look'
import { useReviewState } from '../review/useReviewState'
import { DayOffBanner, DayOffButton } from '../dayoff/DayOffBanner'
import { DAY_OFF_NAME, DayOffSheet } from '../dayoff/DayOffSheet'
import { useDayOff } from '../dayoff/useDayOff'
import { GoalsView } from '../goals/GoalsView'
import { PlanView } from '../plan/PlanView'
import { AutoTick, attempt, CheckinChips, Tick } from './HabitControls'
import { HabitDetail } from './HabitDetail'
import { HabitIcon } from './HabitIcon'
import { FocusCards, type FocusItem } from './FocusCards'
import { FOCUS_DAYS, habitStats, streakFigure } from './habitFocus'
import { lastDates, reviewLine } from './habitView'
import './focus.css'

type Menu = { habit: Habit; status?: TodayHabitStatus }

/** Habits on hold go after the ones that count; the rest keep their order. */
const pausedLast = (a: TodayHabitStatus, b: TodayHabitStatus) =>
  Number(Boolean(a.excused)) - Number(Boolean(b.excused))

/** "Review open till 23:00 · 3 to decide" with a Review button, only while the review window is open. */
function ReviewStrip() {
  const review = useReviewState()
  if (!review?.windowOpen) return null
  return (
    <div className={`${card} flex items-center gap-3 !py-2 !pr-2`}>
      <p className="min-w-0 flex-1 text-[13px]">
        <b className="font-semibold">{reviewLine(review.startHour)}</b>
        {review.badge > 0 ? ` · ${review.badge} to decide` : ''}
      </p>
      <Link to="/review" className={`${btn.primary} grid min-h-11 place-items-center !px-4`}>
        Review
      </Link>
    </div>
  )
}

/** The won-day run in a line: the run large, the best and the last 30 days to its right. */
function WonDaysSummary() {
  const copy = useCopy().screen.habits
  const today = todayISODate()
  const days = useDays(addDays(today, -(FOCUS_DAYS - 1)), today)
  const run = useWonRun(today)
  const won = new Set((days ?? []).filter((d) => d.verdict === 'won').map((d) => d.date))
  const wonIn30 = lastDates(today, FOCUS_DAYS).filter((d) => won.has(d)).length
  const current = run?.run ?? 0
  return (
    <section aria-label="Won days" className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="eyebrow">{copy.wonDays}</p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="hb-mid text-[56px] leading-[0.85]">
            {streakFigure(current, copy.streakMark)}
          </span>
          <span className="text-[13px] text-muted">in a row</span>
        </p>
      </div>
      <p className="shrink-0 text-right text-[13px] text-muted">
        best {run?.best ?? 0}
        <br />
        {wonIn30} of {FOCUS_DAYS} days
      </p>
    </section>
  )
}

/**
 * The Habits tab: the review strip in the evening, the won-day run, a swipeable card a habit and
 * today's list. A card or a name opens the habit's page in a sheet (?habit=<id>, so Back closes it).
 */
function HabitsTab() {
  const today = todayISODate()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const all = useHabits(true)
  const todays = useTodayHabits(today)
  const logs = useHabitLogs('0000-01-01', today)
  const review = useReviewState()
  const copy = useCopy().screen.habits
  const off = useDayOff(today)?.on
  const [menu, setMenu] = useState<Menu | null>(null)
  /** The habit whose menu opened the time-off sheet. */
  const [pausing, setPausing] = useState<Habit | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const active = useMemo(() => (all ?? []).filter((h) => !h.archivedAt), [all])
  const archived = (all ?? []).filter((h) => h.archivedAt)
  const byId = new Map((todays ?? []).map((s) => [s.habit.id, s]))
  const due = (todays ?? []).filter((s) => s.due)
  const doneCount = due.filter((s) => s.completed).length
  const atCap = active.length >= MAX_ACTIVE_HABITS

  const statsById = useMemo(
    () => new Map(active.map((h) => [h.id, habitStats(h, logs ?? [], today)])),
    [active, logs, today],
  )
  const items: FocusItem[] = active.map((habit) => ({
    habit,
    status: byId.get(habit.id),
    stats: statsById.get(habit.id) ?? habitStats(habit, [], today),
    auto: review?.autoLines[habit.id as string],
  }))

  const openId = params.get('habit')
  const openHabit = openId ? (all ?? []).find((h) => h.id === openId) : undefined
  const open = (habit: Habit) =>
    setParams(
      (p) => {
        p.set('habit', habit.id!)
        return p
      },
      { state: { habitSheet: true } },
    )
  const close = () => {
    if ((location.state as { habitSheet?: boolean } | null)?.habitSheet) void navigate(-1)
    else
      setParams(
        (p) => {
          p.delete('habit')
          return p
        },
        { replace: true },
      )
  }

  const move = async (habit: Habit, by: -1 | 1) => {
    const ids = active.map((h) => h.id!)
    const i = ids.indexOf(habit.id!)
    const j = i + by
    if (i < 0 || j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
    await attempt(() => reorderHabits(ids))
  }

  const archive = async (habit: Habit) => {
    const id = habit.id!
    if (await attempt(() => archiveHabit(id)))
      showToast(`${habit.name} archived`, () => unarchiveHabit(id))
  }

  const actions = (m: Menu) => {
    const id = m.habit.id!
    const close = () => setMenu(null)
    const run = (fn: () => Promise<unknown>) => () => {
      close()
      void attempt(fn)
    }
    const index = active.findIndex((h) => h.id === id)
    const list: { label: string; onClick: () => void; danger?: boolean; disabled?: boolean }[] = [
      { label: 'Edit', onClick: () => void navigate(`/habits/${id}/edit`) },
    ]
    if (m.status?.due && !m.status.completed && !m.status.excused)
      list.push({ label: 'Mark missed today', onClick: run(() => markHabitMissed(id, today)) })
    if (m.status?.excused)
      list.push({ label: 'Count it today', onClick: run(() => countHabitDay(id, today)) })
    else if (m.status?.due && !m.status.completed)
      list.push({
        label: `${DAY_OFF_NAME}…`,
        onClick: () => {
          close()
          setPausing(m.habit)
        },
      })
    list.push(
      { label: 'Move up', disabled: index <= 0, onClick: run(() => move(m.habit, -1)) },
      {
        label: 'Move down',
        disabled: index < 0 || index >= active.length - 1,
        onClick: run(() => move(m.habit, 1)),
      },
      {
        label: 'Archive',
        danger: true,
        onClick: () => {
          close()
          void archive(m.habit)
        },
      },
    )
    return list
  }

  return (
    <div className="flex flex-col gap-6">
      <ReviewStrip />
      <WonDaysSummary />

      {all && active.length === 0 && (
        <div className={`${card} flex flex-col items-start gap-3`}>
          <p className="text-[15px] text-muted">No habits yet. Add one to start winning days.</p>
          <Link to="/habits/new" className={`${btn.primary} grid place-items-center`}>
            Add a habit
          </Link>
        </div>
      )}

      <FocusCards
        items={items}
        today={today}
        off={off}
        onOpen={open}
        onMenu={(habit, status) => setMenu({ habit, status })}
      />

      {active.length > 0 && (
        <div className="flex flex-col gap-3">
          <DayOffBanner date={today} ahead="any" />
          <DayOffButton date={today} />
        </div>
      )}

      {active.length > 0 && (
        <section aria-label="Today" className="flex flex-col">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h2 className="eyebrow">
              Today{due.length > 0 ? ` · ${doneCount} of ${due.length}` : ''}
            </h2>
            <span className="text-[13px] text-muted">
              {active.length} of {MAX_ACTIVE_HABITS} habits
            </span>
          </div>
          <ul>
            {[...(todays ?? [])].sort(pausedLast).map((s) => {
              const stats = statsById.get(s.habit.id)
              const streak = stats?.streak ?? s.streak
              return (
                <li key={s.habit.id} className="flex flex-col border-t border-line py-1.5">
                  <div className="flex items-center gap-2">
                    <HabitIcon habit={s.habit} className={s.excused ? 'icon-tile-paused' : ''} />
                    <button
                      type="button"
                      className="press ml-1 min-h-11 min-w-0 flex-1 truncate text-left text-[15px]"
                      onClick={() => open(s.habit)}
                    >
                      {s.habit.name}
                    </button>
                    {s.excused ? (
                      <span className="shrink-0 pr-2 text-[13px] text-muted">On hold</span>
                    ) : (
                      <span
                        className={`hb-mid shrink-0 text-[20px] ${stats?.isBest ? 'hb-pb' : 'text-muted'}`}
                        aria-label={`Streak ${streak}`}
                      >
                        <RollUp value={streak} text={streakFigure(streak, copy.streakMark)} />
                      </span>
                    )}
                    {s.excused ? null : s.habit.auto ? (
                      <AutoTick done={s.completed} />
                    ) : (
                      <Tick status={s} date={today} />
                    )}
                  </div>
                  {isCheckinHabit(s.habit) && !s.excused && (
                    <div className="pb-2">
                      <CheckinChips status={s} date={today} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {todays && todays.length === 0 && (
            <p className="border-t border-line py-3 text-[13px] text-muted">Nothing due today.</p>
          )}
          {atCap && (
            <p className="border-t border-line py-3 text-[13px] text-muted">
              {MAX_ACTIVE_HABITS} habits is the most at once. Archive one to add another.
            </p>
          )}
        </section>
      )}

      {archived.length > 0 && (
        <section aria-label="Archived habits" className={`${card} !py-0`}>
          <button
            type="button"
            className="press flex min-h-11 w-full items-center justify-between py-2 text-left"
            aria-expanded={showArchived}
            onClick={() => setShowArchived((v) => !v)}
          >
            <span className="eyebrow">Archived · {archived.length}</span>
            <span className="text-[13px] font-semibold text-accent">
              {showArchived ? 'Hide' : 'Show'}
            </span>
          </button>
          {showArchived &&
            archived.map((h) => (
              <div key={h.id} className="flex items-center gap-2 border-t border-line py-1.5">
                <HabitIcon habit={h} size={32} />
                <span className="min-w-0 flex-1 truncate pl-1 text-[15px]">{h.name}</span>
                <button
                  type="button"
                  className={btn.ghost}
                  onClick={() => void attempt(() => unarchiveHabit(h.id!))}
                >
                  Restore
                </button>
              </div>
            ))}
        </section>
      )}

      <HabitDetail
        habit={openHabit}
        logs={logs ?? []}
        status={openHabit ? byId.get(openHabit.id) : undefined}
        today={today}
        onClose={close}
      />

      <Sheet open={menu !== null} onClose={() => setMenu(null)} title={menu?.habit.name}>
        {menu && <ActionList actions={actions(menu)} />}
      </Sheet>
      {pausing && (
        <DayOffSheet day={today} edit={off} habit={pausing} onClose={() => setPausing(null)} />
      )}
    </div>
  )
}

const SEGMENTS = [
  { id: 'habits', label: 'Habits' },
  { id: 'goals', label: 'Goals' },
  { id: 'plan', label: 'Plan' },
] as const

/** Habits | Goals | Plan. The segment lives in the URL (?tab=goals) so links can open it. */
export default function HabitsScreen() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab = SEGMENTS.find((s) => s.id === raw)?.id ?? 'habits'
  const habits = useHabits()
  const atCap = (habits?.length ?? 0) >= MAX_ACTIVE_HABITS
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Habits, goals and plan"
          className="hb-tabs flex gap-[22px] text-[15px] font-semibold"
        >
          {SEGMENTS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              id={`habits-tab-${s.id}`}
              aria-selected={tab === s.id}
              aria-controls="habits-tabpanel"
              className={`relative min-h-11 ${tab === s.id ? 'text-fg after:absolute after:inset-x-0 after:bottom-1.5 after:h-0.5 after:rounded-full after:bg-accent' : 'text-muted'}`}
              onClick={() => setParams(s.id === 'habits' ? {} : { tab: s.id }, { replace: true })}
            >
              {s.label}
            </button>
          ))}
        </div>
        {tab === 'habits' && !atCap && (
          <Link to="/habits/new" aria-label="Add habit" className={btn.icon}>
            <PlusIcon />
          </Link>
        )}
      </div>
      <div role="tabpanel" id="habits-tabpanel" aria-labelledby={`habits-tab-${tab}`}>
        {tab === 'habits' ? <HabitsTab /> : tab === 'goals' ? <GoalsView /> : <PlanView />}
      </div>
    </div>
  )
}
