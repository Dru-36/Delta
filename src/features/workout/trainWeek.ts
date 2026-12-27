/**
 * The Train home's numbers: this week's volume against last week, six weeks of volume, sessions,
 * records and working sets per muscle group. Pure, so it is tested without a database.
 */
import type { TrackingType } from '../../db/types'
import { addDays, daysBetween, shortDate, type LocalDate } from '../../domain/dates'
import { muscleCredit, weekStart } from '../../domain/workout/series'
import { bestSet } from '../../domain/workout/summary'
import { isWarmup, type SetValues } from '../../domain/workout/sets'
import { setVolume } from '../../domain/workout/volume'
import { formatSet } from './format'

export interface TrainExercise {
  exercise:
    | { primary_muscle: string; secondary_muscles: readonly string[]; tracking_type: TrackingType }
    | undefined
  /** Ticked sets, warm-ups included (they are left out here). */
  sets: SetValues[]
}

/** A finished workout, reduced to what the Train home needs. */
export interface TrainSession {
  date: LocalDate
  /** Records broken in it (the same count History shows). */
  records: number
  exercises: TrainExercise[]
}

export const MUSCLE_GROUPS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'] as const
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]

/** The exercise library's muscles, in six groups. A muscle not listed counts toward none. */
const GROUP_OF: Record<string, MuscleGroup> = {
  chest: 'Chest',
  lats: 'Back',
  'middle back': 'Back',
  'lower back': 'Back',
  traps: 'Back',
  quadriceps: 'Legs',
  hamstrings: 'Legs',
  glutes: 'Legs',
  calves: 'Legs',
  abductors: 'Legs',
  adductors: 'Legs',
  shoulders: 'Shoulders',
  biceps: 'Arms',
  triceps: 'Arms',
  forearms: 'Arms',
  abdominals: 'Core',
}

export const muscleGroupOf = (muscle: string): MuscleGroup | null => GROUP_OF[muscle] ?? null

/**
 * Working sets an exercise gives each group: muscleCredit's share per muscle, but a group takes its
 * largest share once, so a row that hits lats and middle back is still one set of Back.
 */
export function groupCredit(
  ex: { primary_muscle: string; secondary_muscles: readonly string[] },
  workingSets: number,
): Map<MuscleGroup, number> {
  const out = new Map<MuscleGroup, number>()
  for (const [muscle, sets] of muscleCredit(ex, workingSets)) {
    const group = muscleGroupOf(muscle)
    if (group) out.set(group, Math.max(out.get(group) ?? 0, sets))
  }
  return out
}

export interface WeekBar {
  monday: LocalDate
  /** "Now" for this week, else the Monday ("9 Nov"). */
  label: string
  volume: number
  /** Height against the tallest of the six weeks, 0–100. */
  pct: number
  current: boolean
}

export interface MuscleRow {
  group: MuscleGroup
  sets: number
}

export interface TrainWeek {
  volume: number
  /** This week against last week, or null when last week had no volume. */
  change: { pct: number; trend: 'up' | 'down' | 'level' } | null
  weeks: WeekBar[]
  sessions: number
  records: number
  /** Groups with at least one working set, most first. */
  muscles: MuscleRow[]
  /** Working sets per muscle, for the body map (secondary muscles count half). */
  muscleSets: Record<string, number>
}

export const WEEKS_SHOWN = 6

function sessionVolume(s: TrainSession): number {
  let kg = 0
  for (const e of s.exercises)
    for (const set of e.sets) kg += setVolume(set, e.exercise?.tracking_type ?? 'weight_reps')
  return kg
}

/** Everything the Train home shows about the week holding `today` (weeks start on Monday). */
export function trainWeek(sessions: TrainSession[], today: LocalDate): TrainWeek {
  const monday = weekStart(today)
  const mondays = Array.from({ length: WEEKS_SHOWN }, (_, i) =>
    addDays(monday, -7 * (WEEKS_SHOWN - 1 - i)),
  )
  const byWeek = new Map<LocalDate, number>(mondays.map((m) => [m, 0]))
  const muscles = new Map<MuscleGroup, number>()
  const muscleSets: Record<string, number> = {}
  let sessionsNow = 0
  let records = 0

  for (const s of sessions) {
    if (s.date > today) continue
    const week = weekStart(s.date)
    if (byWeek.has(week)) byWeek.set(week, byWeek.get(week)! + sessionVolume(s))
    if (week !== monday) continue
    sessionsNow++
    records += s.records
    for (const e of s.exercises) {
      if (!e.exercise) continue
      const working = e.sets.filter((x) => !isWarmup(x)).length
      for (const [group, n] of groupCredit(e.exercise, working))
        muscles.set(group, (muscles.get(group) ?? 0) + n)
      for (const [muscle, n] of muscleCredit(e.exercise, working))
        muscleSets[muscle] = (muscleSets[muscle] ?? 0) + n
    }
  }

  const volumes = mondays.map((m) => byWeek.get(m) ?? 0)
  const top = Math.max(...volumes)
  const volume = volumes.at(-1) ?? 0
  const last = volumes.at(-2) ?? 0
  const pct = last > 0 ? Math.round(((volume - last) / last) * 100) : null

  return {
    volume,
    change: pct === null ? null : { pct, trend: pct > 0 ? 'up' : pct < 0 ? 'down' : 'level' },
    weeks: mondays.map((m, i) => ({
      monday: m,
      label: m === monday ? 'Now' : shortDate(m),
      volume: volumes[i]!,
      pct: top > 0 ? Math.round((volumes[i]! / top) * 100) : 0,
      current: m === monday,
    })),
    sessions: sessionsNow,
    records,
    muscles: [...muscles]
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || MUSCLE_GROUPS.indexOf(a[0]) - MUSCLE_GROUPS.indexOf(b[0]))
      .map(([group, sets]) => ({ group, sets })),
    muscleSets,
  }
}

/** A volume as a large figure and its unit: "8,240" kg, or "18.4" t from 10,000 kg (as formatVolume). */
export function volumeFigure(kg: number): { value: string; unit: 'kg' | 't' } {
  if (kg >= 10_000) return { value: (kg / 1000).toFixed(1), unit: 't' }
  return { value: Math.round(kg).toLocaleString('en-GB'), unit: 'kg' }
}

/** "12 sets", "1 set", "4.5 sets": half sets come from secondary muscles. */
export function setsLabel(n: number): string {
  const v = Number.isInteger(n) ? String(n) : n.toFixed(1)
  return `${v} ${n === 1 ? 'set' : 'sets'}`
}

/** When a routine was last done: "today", "yesterday", "3 days ago", else the date ("9 Nov"). */
export function lastDoneLabel(date: LocalDate | undefined, today: LocalDate): string {
  if (!date) return 'not done yet'
  const days = daysBetween(date, today)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days} days ago`
  return shortDate(date)
}

/** The newest date each routine was done, from finished workouts. */
export function lastDoneByRoutine(
  sessions: { routineId: string | null; date: LocalDate }[],
): Map<string, LocalDate> {
  const out = new Map<string, LocalDate>()
  for (const s of sessions) {
    if (!s.routineId) continue
    const seen = out.get(s.routineId)
    if (!seen || s.date > seen) out.set(s.routineId, s.date)
  }
  return out
}

/** A collapsed exercise in the workout timeline, in one line. */
export function exerciseLine(
  state: 'done' | 'next',
  sets: (SetValues & { completed_at: string | null })[],
  last: SetValues[] | null,
  tracking: TrackingType,
): string {
  const count = `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`
  if (state === 'done') {
    const best = bestSet(sets, tracking)
    return [count, best && formatSet(best, tracking), 'done'].filter(Boolean).join(' · ')
  }
  const lastBest = last ? bestSet(last, tracking) : null
  return lastBest ? `${count} · last ${formatSet(lastBest, tracking)}` : count
}
