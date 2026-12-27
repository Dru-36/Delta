import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import { MuscleFigures } from '../../components/MuscleFigures'
import { ActionList, Sheet } from '../../components/Sheet'
import { MoreIcon, PlayIcon, PlusIcon } from '../../components/icons'
import { showToast } from '../../components/toast'
import { btn, card } from '../../components/ui'
import { useNow } from '../../components/useNow'
import { useActiveSession } from '../../db/queries'
import type { Gym, Routine } from '../../db/types'
import { LIMITS } from '../../domain/config'
import { formatElapsed, toLocalDate } from '../../domain/dates'
import { useCopy } from '../../themes/look'
import { useStreak } from '../today/useStreak'
import { TrainTabs } from './TrainTabs'
import { lastDoneLabel, muscleGroupOf, setsLabel, trainWeek, volumeFigure, type MuscleGroup, type TrainWeek } from './trainWeek'
import '../habits/focus.css'
import './train.css'
import { rememberLogDate } from './logDate'
import { activeGyms } from './GymPicker'
import { askForGym, latestGymId } from './gymPrompt'
import { activeSession, createRoutine, deleteRoutine, duplicateRoutine, LimitError, moveRoutine, restoreRoutine, setRoutineArchived, startSession, updateRoutine } from './ops'
import { useGyms, useRoutineExerciseCounts, useRoutines, useTrainHome } from './queries'

/**
 * Starts a workout and opens it. A routine starts at its own gym. Without a routine: with one gym,
 * there; with two or more, it asks which (closing the sheet starts nothing); with none, no gym.
 */
export function useStartWorkout() {
  const navigate = useNavigate()
  const gyms = activeGyms(useGyms())
  return async (routineId: string | null, onDate?: string) => {
    let gymId: string | null | undefined
    if (routineId === null && gyms.length > 0 && !(await activeSession())) {
      if (gyms.length === 1) gymId = gyms[0]!.id
      else {
        gymId = await askForGym(await latestGymId(gyms))
        if (gymId === null) return
      }
    }
    const session = await startSession(routineId, gymId)
    const fresh = Date.now() - Date.parse(session.created_at) < 5_000
    if (onDate && onDate < toLocalDate() && fresh) rememberLogDate(session.id, onDate)
    navigate('/workout/session')
  }
}

/** A routine in the list: its name and when it was last done (opens the routine), a round Start, and its menu. */
export function RoutineRow({ routine, count, lastDone, onMenu }: { routine: Routine; count: number; lastDone: string; onMenu?: () => void }) {
  const start = useStartWorkout()
  return (
    <div className="flex items-center gap-1 border-t border-line py-2 first:border-t-0">
      <Link to={`/workout/routines/${routine.id}`} className="press flex min-h-11 min-w-0 flex-1 flex-col justify-center">
        <span className="line-clamp-2 block text-[17px] leading-snug font-semibold text-balance">{routine.name}</span>
        <span className="block truncate text-[13px] text-muted">
          {count} exercise{count === 1 ? '' : 's'} · last done {lastDone}
        </span>
      </Link>
      {onMenu && (
        <button className="press grid size-11 shrink-0 place-items-center rounded-full text-muted" aria-label={`Options for ${routine.name}`} onClick={onMenu}>
          <MoreIcon />
        </button>
      )}
      <button
        className="press grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-accent disabled:opacity-40"
        aria-label={`Start ${routine.name}`}
        onClick={() => void start(routine.id)}
        disabled={routine.archived}
      >
        <PlayIcon className="size-4 translate-x-px" />
      </button>
    </div>
  )
}

/** The workout in progress, on top of the Train home: what it is and how long it has run. */
function ResumeCard({ name, startedAt }: { name: string; startedAt: string }) {
  const now = useNow()
  return (
    <Link to="/workout/session" className={`${card} press flex items-center gap-3 !py-3`} aria-label={`Resume workout: ${name}`}>
      <span className="min-w-0 flex-1">
        <span className="eyebrow block">In progress</span>
        <span className="block truncate text-[17px] font-semibold">{name}</span>
      </span>
      <span className="figure tabular text-[22px]">{formatElapsed(now - Date.parse(startedAt))}</span>
      <span className={`${btn.primary} grid min-h-11 place-items-center !px-4`}>Resume</span>
    </Link>
  )
}

/** The week at a glance: volume against last week, six weeks of bars, three tiles and sets per muscle group. */
function WeekDashboard({ week, streak }: { week: TrainWeek; streak: number | undefined }) {
  const copy = useCopy().screen.train
  const fig = volumeFigure(week.volume)
  const change = week.change
  return (
    <>
      <section aria-label="This week" className="flex flex-col gap-6">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="eyebrow">{copy.week}</h2>
            <p className="mt-2 flex items-baseline gap-1.5">
              <span className="tr-fig" data-testid="week-volume">
                {fig.value}
              </span>
              <span className="text-[13px] text-muted">{fig.unit}</span>
            </p>
          </div>
          {change && (
            <p className="shrink-0 text-right text-[13px]" data-testid="week-change">
              <span className={`tabular font-semibold ${change.trend === 'up' ? 'tr-up' : change.trend === 'down' ? 'text-fg' : 'text-muted'}`}>
                <span aria-hidden>{change.trend === 'up' ? '▲ ' : change.trend === 'down' ? '▼ ' : ''}</span>
                {change.trend === 'up' ? '+' : ''}
                {change.pct}%
              </span>
              <span className="block text-muted">vs last week</span>
            </p>
          )}
        </div>

        <div aria-label="Volume, last 6 weeks" role="img" className="flex flex-col gap-1.5">
          <div className="flex h-[88px] items-end gap-2">
            {week.weeks.map((w) => (
              <div key={w.monday} className="flex h-full min-w-0 flex-1 items-end">
                <div className={`tr-bar w-full ${w.current ? 'tr-bar-now' : ''}`} style={{ height: `${w.pct}%` }} />
              </div>
            ))}
          </div>
          <div className="flex gap-2" aria-hidden>
            {week.weeks.map((w) => (
              <span key={w.monday} className={`min-w-0 flex-1 truncate text-center text-[11px] ${w.current ? 'font-semibold text-fg' : 'text-muted'}`}>
                {w.label}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { n: week.sessions, icon: 'sessions' as const, label: week.sessions === 1 ? 'session' : 'sessions' },
            { n: streak ?? 0, icon: 'streak' as const, label: copy.streak },
            { n: week.records, icon: 'record' as const, label: week.records === 1 ? 'record' : 'records' },
          ].map((t) => (
            <div key={t.label} className="hb-tile min-w-0 px-2.5 py-2.5">
              <span className="flex items-start justify-between gap-1">
                <b className="hb-mid tabular text-[28px]">{t.n}</b>
                <Icon name={t.icon} size={18} className="mt-0.5 text-muted" />
              </span>
              <span className="block truncate text-[13px] text-muted">{t.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Muscles this week" className="flex flex-col gap-1">
        <h2 className="eyebrow mb-1">Muscles this week</h2>
        {week.sessions === 0 ? (
          <p className="text-[13px] text-muted">No workouts yet this week. Sets per muscle show here once you train.</p>
        ) : week.muscles.length === 0 ? (
          <p className="text-[13px] text-muted">No working sets on a muscle this week.</p>
        ) : (
          <MusclesWorked week={week} />
        )}
      </section>
    </>
  )
}

/** The body, shaded by this week's sets, with the groups beside it. A group (or a muscle) tapped is lit; again, and all are. */
function MusclesWorked({ week }: { week: TrainWeek }) {
  const [picked, setPicked] = useState<MuscleGroup | null>(null)
  // A group whose sets were undone is no longer listed, so it can't stay lit.
  const lit = week.muscles.some((m) => m.group === picked) ? picked : null
  const pick = (group: MuscleGroup) => setPicked(lit === group ? null : group)
  return (
    <div className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] items-center gap-4">
      <MuscleFigures
        label="Front and back of the body, shaded by sets this week"
        counts={week.muscleSets}
        isLit={lit ? (muscle) => muscleGroupOf(muscle) === lit : undefined}
        onPick={(muscle) => {
          const group = muscleGroupOf(muscle)
          if (group && week.muscles.some((m) => m.group === group)) pick(group)
        }}
      />
      <ul>
        {week.muscles.map((m, i) => (
          <li key={m.group} className={i > 0 ? 'border-t border-line' : ''}>
            <button
              type="button"
              aria-pressed={lit === m.group}
              onClick={() => pick(m.group)}
              className="tr-group press flex min-h-11 w-full items-center justify-between gap-2 text-left"
            >
              <span className="truncate text-[15px] font-semibold">{m.group}</span>
              <span className="tabular shrink-0 text-[13px] text-muted">{setsLabel(m.sets)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function WorkoutScreen() {
  const active = useActiveSession()
  const routines = useRoutines()
  const counts = useRoutineExerciseCounts()
  const home = useTrainHome()
  const streak = useStreak()
  const navigate = useNavigate()
  const start = useStartWorkout()
  const gyms = activeGyms(useGyms())
  const [menu, setMenu] = useState<Routine | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const today = toLocalDate()
  const current = routines?.filter((r) => !r.archived) ?? []
  const archived = routines?.filter((r) => r.archived) ?? []
  const full = current.length >= LIMITS.maxActiveRoutines
  const activeName = (active?.routine_id && routines?.find((r) => r.id === active.routine_id)?.name) || 'Workout'

  // Creating buttons stay disabled while their write runs, so a double tap makes one routine.
  const [busy, setBusy] = useState(false)
  const guard = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      setError(null)
      await fn()
    } catch (e) {
      if (e instanceof LimitError) setError(e.message)
      else throw e
    } finally {
      setBusy(false)
    }
  }
  const newRoutine = () =>
    guard(async () => {
      const routine = await createRoutine('New routine')
      // A new routine starts at the gym you trained at last.
      const gymId = await latestGymId(gyms)
      if (gymId) await updateRoutine(routine.id, { gym_id: gymId })
      navigate(`/workout/routines/${routine.id}`)
    })

  const row = (r: Routine) => (
    <RoutineRow key={r.id} routine={r} count={counts.get(r.id) ?? 0} lastDone={lastDoneLabel(home?.lastDone.get(r.id), today)} onMenu={() => setMenu(r)} />
  )

  return (
    <div className="flex flex-col gap-6">
      <TrainTabs
        active="routines"
        title="Train"
        trailing={
          <button className={btn.icon} aria-label="New routine" disabled={full || busy} onClick={() => void newRoutine()}>
            <PlusIcon />
          </button>
        }
      />

      {active && <ResumeCard name={activeName} startedAt={active.started_at} />}

      {home && <WeekDashboard week={trainWeek(home.sessions, today)} streak={streak?.current} />}

      <section aria-label="Routines" className="flex flex-col">
        <h2 className="eyebrow">
          Routines <span className="tabular ml-1">{current.length}/{LIMITS.maxActiveRoutines}</span>
        </h2>
        {routines && current.length === 0 && <p className="py-3 text-[13px] text-muted">No routines yet. Build one, or start empty.</p>}
        {current.length > 0 && gyms.length === 0 && <div className="flex flex-col">{current.map(row)}</div>}
        {current.length > 0 &&
          gyms.length > 0 &&
          groupByGym(current, gyms).map((group) => (
            <section key={group.key} aria-label={group.name} className="mt-3 flex flex-col">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold">
                  {group.gym && <PinIcon className="size-4 shrink-0 text-accent" />}
                  <span className="truncate">{group.name}</span>
                </h3>
                <span className="shrink-0 text-[13px] whitespace-nowrap text-muted">
                  {group.routines.length} routine{group.routines.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="flex flex-col">{group.routines.map(row)}</div>
            </section>
          ))}

        {full && <p className="pt-2 text-[13px] text-muted">You’ve reached {LIMITS.maxActiveRoutines} routines. Archive one to add another.</p>}
        {error && <p className="pt-2 text-[13px] text-danger">{error}</p>}

        <div className="mt-2 flex flex-wrap items-center gap-x-2 border-t border-line pt-1 [&>button:first-child]:-ml-3">
          <button className={btn.ghost} disabled={full || busy} onClick={() => void newRoutine()}>
            + New routine
          </button>
          {!active && (
            <button className={btn.ghost} onClick={() => void start(null)}>
              Start empty
            </button>
          )}
        </div>
      </section>

      {archived.length > 0 && (
        <button className={`${btn.ghost} self-start`} onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? 'Hide' : 'Show'} archived ({archived.length})
        </button>
      )}
      {showArchived &&
        archived.map((r) => (
          <div key={r.id} className={`${card} flex items-center justify-between opacity-70`}>
            <span>{r.name}</span>
            <button className={btn.ghost} onClick={() => guard(() => setRoutineArchived(r.id, false))}>
              Restore
            </button>
          </div>
        ))}

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.name}>
        {menu && (
          <ActionList
            actions={[
              { label: 'Edit', onClick: () => navigate(`/workout/routines/${menu.id}`) },
              {
                label: 'Duplicate',
                disabled: full || busy,
                onClick: () => guard(async () => {
                  await duplicateRoutine(menu.id)
                  setMenu(null)
                }),
              },
              { label: 'Move up', onClick: async () => { await moveRoutine(menu.id, -1); setMenu(null) } },
              { label: 'Move down', onClick: async () => { await moveRoutine(menu.id, 1); setMenu(null) } },
              { label: 'Archive', onClick: async () => { await setRoutineArchived(menu.id, true); setMenu(null) } },
              {
                label: 'Delete',
                danger: true,
                onClick: async () => {
                  await deleteRoutine(menu.id)
                  setMenu(null)
                  showToast(`Deleted “${menu.name}”`, () => restoreRoutine(menu.id))
                },
              },
            ]}
          />
        )}
      </Sheet>
    </div>
  )
}

/** A map pin, for gym headings. */
export function PinIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  )
}

/** Routines grouped under each active gym in gym order, then those without one (or at an archived gym) under "No gym". */
export function groupByGym(routines: Routine[], gyms: Gym[]): { key: string; name: string; gym: Gym | null; routines: Routine[] }[] {
  const groups = gyms.map((g) => ({ key: g.id, name: g.name, gym: g as Gym | null, routines: routines.filter((r) => r.gym_id === g.id) }))
  const known = new Set(gyms.map((g) => g.id))
  const none = routines.filter((r) => !r.gym_id || !known.has(r.gym_id))
  return [...groups, ...(none.length ? [{ key: 'none', name: 'No gym', gym: null, routines: none }] : [])].filter((g) => g.routines.length > 0)
}
