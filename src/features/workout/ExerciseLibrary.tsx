import { useState } from 'react'
import { Link } from 'react-router'
import { PlusIcon } from '../../components/icons'
import { MuscleThumb, MuscleThumbDefs } from '../../components/MuscleFigures'
import { btn, chip } from '../../components/ui'
import { capitalise } from './format'
import { MUSCLES, useFilteredExercises } from './ExercisePicker'
import { TrainTabs } from './TrainTabs'

const TRACKING_LABEL = {
  weight_reps: 'Weight & reps',
  bodyweight: 'Bodyweight',
  cardio: 'Cardio / timed',
}

export function ExerciseLibrary() {
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<string | null>(null)
  const [archived, setArchived] = useState(false)
  const results = useFilteredExercises(query, muscle, true).filter((e) => e.archived === archived)

  return (
    <div className="flex flex-col gap-[18px]">
      <TrainTabs
        active="exercises"
        title="Exercises"
        trailing={
          <Link to="/workout/exercises/new" aria-label="New custom exercise" className={btn.icon}>
            <PlusIcon />
          </Link>
        }
      />
      <input
        className="min-h-12 w-full rounded-xl border border-line bg-surface px-4 text-[17px] text-fg placeholder:text-muted outline-none focus-visible:ring-2 focus-visible:ring-accent"
        placeholder="Search exercises"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search exercises"
      />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-2">
        {MUSCLES.map((m) => (
          <button
            key={m}
            className={chip(muscle === m)}
            onClick={() => setMuscle(muscle === m ? null : m)}
          >
            {capitalise(m)}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <button className={chip(!archived)} onClick={() => setArchived(false)}>
          Active
        </button>
        <button className={chip(archived)} onClick={() => setArchived(true)}>
          Archived
        </button>
      </div>
      <MuscleThumbDefs />
      <ul className="flex flex-col gap-2">
        {results.slice(0, 300).map((e) => (
          <li key={e.id}>
            <Link
              to={`/workout/exercises/${e.id}`}
              className="press flex min-h-[58px] items-center gap-3 rounded-xl border border-line bg-surface py-1.5 pr-3.5 pl-2"
            >
              <MuscleThumb muscle={e.primary_muscle} />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] leading-snug font-semibold">
                  {e.name}
                  {e.is_custom && (
                    <span className="eyebrow ml-2 rounded-lg bg-surface-2 px-2 py-0.5">Custom</span>
                  )}
                </span>
                <span className="block text-[13px] text-muted">
                  {capitalise(e.primary_muscle)}
                  {e.equipment ? ` · ${capitalise(e.equipment)}` : ''} ·{' '}
                  {TRACKING_LABEL[e.tracking_type]}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {results.length > 300 && (
        <p className="text-[15px] text-muted">
          Showing 300 of {results.length}. Search to narrow down.
        </p>
      )}
      {results.length === 0 && <p className="py-6 text-center text-muted">No exercises found.</p>}
    </div>
  )
}
