import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { showToast } from '../../components/toast'
import { btn, card, input } from '../../components/ui'
import { db } from '../../db/db'
import type { Gym } from '../../db/types'
import { gymOf } from '../../domain/workout/gym'
import { useProfile } from '../body/queries'
import { createGym, updateGym } from '../workout/ops'
import { useGyms } from '../workout/queries'
import { ALL_PLATES, BARS, Choice, label } from './ProfileSettings'

/** Finished workouts at each gym. */
function useWorkoutCounts(): Map<string, number> {
  return (
    useLiveQuery(async () => {
      const m = new Map<string, number>()
      for (const s of await db.workout_session.toArray())
        if (s.deleted_at === null && s.finished_at !== null && s.gym_id) m.set(s.gym_id, (m.get(s.gym_id) ?? 0) + 1)
      return m
    }) ?? new Map()
  )
}

/** Settings › Gyms: each gym's name, bar and plates; add, archive and restore. */
export function GymsScreen() {
  const gyms = useGyms()
  const counts = useWorkoutCounts()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  if (gyms === undefined) return null
  const active = gyms.filter((g) => !g.archived)
  const archived = gyms.filter((g) => g.archived)

  const add = async () => {
    if (!name.trim()) return
    await createGym(name)
    setName('')
    setAdding(false)
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader title="Gyms" backTo="/settings" />
      <p className="text-[15px] leading-snug text-muted">Each gym keeps its own history, targets and records. Its bar and plates set the plate line and warm-ups there.</p>

      {active.map((g) => (
        <GymCard key={g.id} gym={g} workouts={counts.get(g.id) ?? 0} />
      ))}
      {active.length === 0 && <p className={`${card} text-muted`}>No gyms yet. Add the gyms you train at, so each one's workouts compare only with each other.</p>}

      {adding ? (
        <section className={`${card} flex flex-col gap-2`} aria-label="Add a gym">
          <label className={label} htmlFor="new-gym">
            New gym name
          </label>
          <input
            id="new-gym"
            className={input}
            value={name}
            autoFocus
            placeholder="e.g. City Gym"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void add()}
          />
          <div className="grid grid-cols-2 gap-2">
            <button className={btn.secondary} onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button className={btn.primary} disabled={!name.trim()} onClick={() => void add()}>
              Add
            </button>
          </div>
        </section>
      ) : (
        <button className={`${btn.secondary} text-accent`} onClick={() => setAdding(true)}>
          + Add gym
        </button>
      )}

      {archived.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Archived gyms">
          <h2 className="eyebrow">Archived</h2>
          <div className={`${card} divide-y divide-line py-1`}>
            {archived.map((g) => (
              <div key={g.id} className="flex min-h-12 items-center justify-between gap-3">
                <span className="min-w-0 truncate">{g.name}</span>
                <button className={btn.ghost} onClick={() => void updateGym(g.id, { archived: false })}>
                  Restore
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function GymCard({ gym, workouts }: { gym: Gym; workouts: number }) {
  const profile = useProfile()
  // A gym without its own bar or plates starts from your profile's (the settings from before gyms).
  const kit = gymOf({ bar_kg: gym.bar_kg ?? profile?.bar_kg, plates_kg: gym.plates_kg ?? profile?.plates_kg })

  const togglePlate = (p: number) => {
    const on = kit.platesKg.includes(p)
    if (on && kit.platesKg.length === 1) return
    void updateGym(gym.id, { plates_kg: ALL_PLATES.filter((x) => (x === p ? !on : kit.platesKg.includes(x))) })
  }
  const archive = async () => {
    await updateGym(gym.id, { archived: true })
    showToast(`Archived “${gym.name}”`, () => updateGym(gym.id, { archived: false }))
  }

  return (
    <section className={`${card} flex flex-col gap-3.5`} aria-label={gym.name}>
      <div className="flex items-center gap-3">
        <input
          key={gym.updated_at}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-[18px] font-bold"
          defaultValue={gym.name}
          aria-label="Gym name"
          onBlur={(e) => {
            const v = e.target.value.trim()
            if (!v) e.target.value = gym.name
            else if (v !== gym.name) void updateGym(gym.id, { name: v })
          }}
        />
        <span className="shrink-0 text-[13px] whitespace-nowrap text-muted">
          {workouts} workout{workouts === 1 ? '' : 's'}
        </span>
      </div>
      <div className="flex flex-col gap-2" role="group" aria-label="Bar">
        <span className={label}>Bar</span>
        <div className="flex flex-wrap gap-2">
          {BARS.map((b) => (
            <Choice key={b} on={kit.barKg === b} className="tabular" onClick={() => void updateGym(gym.id, { bar_kg: b })}>
              {b} kg
            </Choice>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2" role="group" aria-label="Plates you have">
        <span className={label}>Plates you have</span>
        <div className="flex flex-wrap gap-2">
          {ALL_PLATES.map((p) => (
            <Choice key={p} on={kit.platesKg.includes(p)} className="tabular" onClick={() => togglePlate(p)}>
              {p} kg
            </Choice>
          ))}
        </div>
      </div>
      <button className="press hit-y min-h-11 self-start text-[15px] font-semibold text-danger" onClick={() => void archive()}>
        Archive gym
      </button>
    </section>
  )
}
