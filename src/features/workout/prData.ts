import { db } from '../../db/db'
import type { Exercise, SessionSet } from '../../db/types'
import { prTimeline, type Metric, type PrKind, type Records } from '../../domain/workout/prs'

export interface PrData {
  /** Records broken by each set. */
  prs: Map<string, PrKind[]>
  /** Number of records broken in each session. */
  perSession: Map<string, number>
  /** Current bests per exercise at each gym, with the set holding each. Key: recordKey(exerciseId, gymId). */
  records: Map<string, { records: Records; holders: Partial<Record<Metric, string>> }>
  /** Every set considered, by id (for looking up a record holder's date and values). */
  sets: Map<string, SessionSet & { session_id: string }>
}

/** The key of one exercise's records at one gym (null: workouts without a gym). */
export const recordKey = (exerciseId: string, gymId: string | null) => `${exerciseId}|${gymId ?? ''}`

/**
 * PRs are never stored: they're recomputed from every completed set of the given exercises
 * (all exercises when omitted), across all sessions that haven't been deleted. Each gym keeps its
 * own records, since the same number means different things on different machines: a set is only
 * ever compared with earlier sets of the same exercise at the same gym.
 */
export async function loadPrData(exerciseIds?: string[]): Promise<PrData> {
  const exercises = new Map<string, Exercise>((await db.exercise.toArray()).map((e) => [e.id, e]))
  const ses = (
    exerciseIds ? await db.session_exercise.where('exercise_id').anyOf(exerciseIds).toArray() : await db.session_exercise.toArray()
  ).filter((x) => x.deleted_at === null)
  const sessions = await db.workout_session.bulkGet([...new Set(ses.map((x) => x.session_id))])
  const liveSessions = new Set(sessions.filter((s) => s && s.deleted_at === null).map((s) => s!.id))
  const gymOf = new Map(sessions.filter((s) => s).map((s) => [s!.id, s!.gym_id ?? null]))
  const seById = new Map(ses.filter((x) => liveSessions.has(x.session_id)).map((x) => [x.id, x]))
  const sets = (await db.session_set.where('session_exercise_id').anyOf([...seById.keys()]).toArray()).filter(
    (s) => s.deleted_at === null && s.completed_at !== null,
  )

  // One timeline per exercise per gym.
  const groups = new Map<string, { exerciseId: string; list: (SessionSet & { completed_at: string; session_id: string })[] }>()
  const setInfo = new Map<string, SessionSet & { session_id: string }>()
  for (const s of sets) {
    const se = seById.get(s.session_exercise_id)!
    const key = recordKey(se.exercise_id, gymOf.get(se.session_id) ?? null)
    const group = groups.get(key) ?? { exerciseId: se.exercise_id, list: [] }
    group.list.push({ ...(s as SessionSet & { completed_at: string }), session_id: se.session_id })
    groups.set(key, group)
    setInfo.set(s.id, { ...s, session_id: se.session_id })
  }

  const prs = new Map<string, PrKind[]>()
  const perSession = new Map<string, number>()
  const records = new Map<string, { records: Records; holders: Partial<Record<Metric, string>> }>()
  for (const [key, { exerciseId, list }] of groups) {
    const tracking = exercises.get(exerciseId)?.tracking_type ?? 'weight_reps'
    const result = prTimeline(list, tracking)
    records.set(key, { records: result.records, holders: result.holders })
    for (const [setId, kinds] of result.prs) {
      prs.set(setId, kinds)
      const sid = setInfo.get(setId)!.session_id
      perSession.set(sid, (perSession.get(sid) ?? 0) + kinds.length)
    }
  }
  return { prs, perSession, records, sets: setInfo }
}
