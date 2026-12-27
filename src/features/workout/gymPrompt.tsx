import { useSyncExternalStore } from 'react'
import { db } from '../../db/db'
import type { Gym } from '../../db/types'
import { activeGyms, GymPickerSheet } from './GymPicker'
import { useGyms } from './queries'

// "Where are you training?" asked from anywhere (the Workout tab, Today) with one sheet mounted in
// the app shell: askForGym() opens it and resolves with the picked gym, or null when dismissed.

type Ask = { value: string | null; resolve: (gymId: string | null) => void }

let current: Ask | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Opens the gym sheet with `value` preselected. Resolves with the gym picked, or null if closed. */
export function askForGym(value: string | null): Promise<string | null> {
  current?.resolve(null)
  return new Promise((resolve) => {
    current = { value, resolve }
    emit()
  })
}

function answer(gymId: string | null) {
  const ask = current
  current = null
  emit()
  ask?.resolve(gymId)
}

/**
 * The gym of the most recent finished workout that was at one of `gyms`, else the first of them;
 * null without gyms. The default for a new routine and for "Start without a routine".
 */
export async function latestGymId(gyms: Gym[]): Promise<string | null> {
  if (!gyms.length) return null
  const ids = new Set(gyms.map((g) => g.id))
  const last = await db.workout_session
    .orderBy('started_at')
    .reverse()
    .filter((s) => s.deleted_at === null && s.finished_at !== null && !!s.gym_id && ids.has(s.gym_id))
    .first()
  return last?.gym_id ?? gyms[0]!.id
}

/** Mounted once, in the app shell. */
export function GymPromptHost() {
  const ask = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
  const gyms = activeGyms(useGyms())
  return (
    <GymPickerSheet
      open={!!ask}
      gyms={gyms}
      value={ask?.value ?? null}
      onPick={(id) => answer(id)}
      onClose={() => answer(null)}
      note="Previous, targets and records will compare with your workouts at the gym you pick."
    />
  )
}
