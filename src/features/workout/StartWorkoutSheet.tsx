import { Link } from 'react-router'
import { Sheet } from '../../components/Sheet'
import type { Routine } from '../../db/types'
import { activeGyms } from './GymPicker'
import { useGyms, useRoutines, useSessionHistory } from './queries'
import { groupByGym, PinIcon, useStartWorkout } from './WorkoutScreen'

const ROW = 'press flex min-h-14 w-full items-center gap-2.5 rounded-xl border border-line bg-surface py-1.5 pr-3 pl-3.5 text-left'

/** "Last Sun 13 Dec". */
function lastLabel(date: Date): string {
  const d = date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')
  return `Last ${d}`
}

/**
 * Today's "Start a workout": every routine under its gym (one plain list when there are no gyms), each a
 * single tap to start, then an empty workout. `onDate` logs it on a past day.
 */
export function StartWorkoutSheet({ open, onClose, onDate }: { open: boolean; onClose: () => void; onDate?: string }) {
  const routines = useRoutines()
  const gyms = activeGyms(useGyms())
  const history = useSessionHistory()
  const start = useStartWorkout()
  const current = (routines ?? []).filter((r) => !r.archived)

  const last = new Map<string, Date>()
  for (const s of history ?? []) {
    const id = s.session.routine_id
    if (id && !last.has(id)) last.set(id, new Date(s.session.started_at))
  }

  const go = (routineId: string | null) => {
    onClose()
    void start(routineId, onDate)
  }

  const row = (r: Routine) => {
    const at = last.get(r.id)
    return (
      <button key={r.id} type="button" className={ROW} onClick={() => go(r.id)} aria-label={`Start ${r.name}`}>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block text-[17px] leading-snug font-semibold text-balance">{r.name}</span>
          {at && <span className="block truncate text-[13px] text-muted">{lastLabel(at)}</span>}
        </span>
        <span className="shrink-0 text-[15px] font-bold tracking-[0.04em] text-accent uppercase">Start</span>
      </button>
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title="Start a workout">
      <div className="flex flex-col gap-3.5 px-4 pt-1 pb-5">
        {current.length === 0 && (
          <p className="text-[15px] text-muted">
            No routines yet.{' '}
            <Link to="/workout" className="font-semibold text-accent" onClick={onClose}>
              Make one in Workout
            </Link>
          </p>
        )}
        {current.length > 0 && gyms.length === 0 && <div className="flex flex-col gap-2">{current.map(row)}</div>}
        {current.length > 0 &&
          gyms.length > 0 &&
          groupByGym(current, gyms).map((g) => (
            <section key={g.key} aria-label={g.name} className="flex flex-col gap-1.5">
              <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-muted">
                {g.gym && <PinIcon className="size-3.5 shrink-0 text-accent" />}
                <span className="truncate">{g.name}</span>
              </h3>
              {g.routines.map(row)}
            </section>
          ))}
        <button type="button" className="press min-h-12 rounded-xl border border-dashed border-muted bg-surface text-[15px] font-semibold text-fg" onClick={() => go(null)}>
          Empty workout
        </button>
      </div>
    </Sheet>
  )
}
