import { describe, expect, it } from 'vitest'
import { shortDate } from '../../domain/dates'
import type { SetValues } from '../../domain/workout/sets'
import { timeline } from './sessionTimeline'
import {
  exerciseLine,
  groupCredit,
  lastDoneByRoutine,
  lastDoneLabel,
  setsLabel,
  trainWeek,
  volumeFigure,
  type TrainExercise,
  type TrainSession,
} from './trainWeek'

const set = (
  weight_kg: number | null,
  reps: number | null,
  set_type: SetValues['set_type'] = 'normal',
): SetValues => ({
  set_type,
  weight_kg,
  reps,
  duration_seconds: null,
  distance_km: null,
})
const bench: TrainExercise['exercise'] = {
  primary_muscle: 'chest',
  secondary_muscles: ['shoulders', 'triceps'],
  tracking_type: 'weight_reps',
}
const row: TrainExercise['exercise'] = {
  primary_muscle: 'lats',
  secondary_muscles: ['middle back', 'biceps'],
  tracking_type: 'weight_reps',
}
const squat: TrainExercise['exercise'] = {
  primary_muscle: 'quadriceps',
  secondary_muscles: ['glutes'],
  tracking_type: 'weight_reps',
}
const session = (date: string, exercises: TrainExercise[], records = 0): TrainSession => ({
  date,
  records,
  exercises,
})

// Sunday 20 Dec 2026: this week runs Mon 14 – Sun 20 Dec.
const TODAY = '2026-12-20'

describe('trainWeek', () => {
  const sessions = [
    session(
      '2026-12-14',
      [{ exercise: bench, sets: [set(20, 10, 'warmup'), set(100, 5), set(100, 5)] }],
      2,
    ),
    session('2026-12-17', [{ exercise: row, sets: [set(60, 10), set(60, 10), set(60, 10)] }], 1),
    session('2026-12-10', [{ exercise: squat, sets: [set(100, 4)] }]), // last week
    session('2026-11-09', [{ exercise: squat, sets: [set(50, 10)] }]), // six weeks back, the first bar
    session('2026-11-02', [{ exercise: squat, sets: [set(500, 10)] }]), // seven weeks back: left out
  ]
  const week = trainWeek(sessions, TODAY)

  it('totals this week, warm-ups left out, and compares it with last week', () => {
    expect(week.volume).toBe(1000 + 1800)
    expect(week.change).toEqual({ pct: 600, trend: 'up' })
    expect(week.sessions).toBe(2)
    expect(week.records).toBe(3)
  })

  it('gives six Monday-first weeks, oldest first, scaled to the tallest', () => {
    expect(week.weeks.map((w) => w.monday)).toEqual([
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
      '2026-12-07',
      '2026-12-14',
    ])
    expect(week.weeks.map((w) => w.volume)).toEqual([500, 0, 0, 0, 400, 2800])
    expect(week.weeks.map((w) => w.pct)).toEqual([18, 0, 0, 0, 14, 100])
    expect(week.weeks.at(-1)).toMatchObject({ label: 'Now', current: true })
    expect(week.weeks[0]!.label).toBe(shortDate('2026-11-09'))
  })

  it('counts working sets per muscle group, a group once per exercise, empty groups left out', () => {
    expect(week.muscles).toEqual([
      { group: 'Back', sets: 3 },
      { group: 'Arms', sets: 2.5 },
      { group: 'Chest', sets: 2 },
      { group: 'Shoulders', sets: 1 },
    ])
  })

  it('counts working sets per muscle for the body map, this week only', () => {
    expect(week.muscleSets.chest).toBe(2)
    expect(week.muscleSets.quadriceps).toBeUndefined()
    expect(trainWeek([], TODAY).muscleSets).toEqual({})
  })

  it('reads level, down and no comparison', () => {
    const one = [
      session('2026-12-15', [{ exercise: bench, sets: [set(100, 5)] }]),
      session('2026-12-08', [{ exercise: bench, sets: [set(100, 5)] }]),
    ]
    expect(trainWeek(one, TODAY).change).toEqual({ pct: 0, trend: 'level' })
    expect(trainWeek([one[1]!], TODAY).change).toEqual({ pct: -100, trend: 'down' })
    expect(trainWeek([one[0]!], TODAY).change).toBeNull()
  })

  it('is empty with no workouts', () => {
    const empty = trainWeek([], TODAY)
    expect(empty).toMatchObject({ volume: 0, change: null, sessions: 0, records: 0, muscles: [] })
    expect(empty.weeks.every((w) => w.pct === 0)).toBe(true)
  })
})

it('groupCredit takes a group once, at its largest share', () => {
  expect([
    ...groupCredit(
      { primary_muscle: 'lats', secondary_muscles: ['middle back', 'traps', 'biceps'] },
      4,
    ),
  ]).toEqual([
    ['Back', 4],
    ['Arms', 2],
  ])
  expect([...groupCredit({ primary_muscle: 'neck', secondary_muscles: [] }, 3)]).toEqual([])
})

it('formats volume, sets and when a routine was last done', () => {
  expect(volumeFigure(8240)).toEqual({ value: '8,240', unit: 'kg' })
  expect(volumeFigure(18_400)).toEqual({ value: '18.4', unit: 't' })
  expect(volumeFigure(0)).toEqual({ value: '0', unit: 'kg' })
  expect(setsLabel(1)).toBe('1 set')
  expect(setsLabel(4.5)).toBe('4.5 sets')
  expect(lastDoneLabel(undefined, TODAY)).toBe('not done yet')
  expect(lastDoneLabel(TODAY, TODAY)).toBe('today')
  expect(lastDoneLabel('2026-12-19', TODAY)).toBe('yesterday')
  expect(lastDoneLabel('2026-12-16', TODAY)).toBe('4 days ago')
  expect(lastDoneLabel('2026-11-30', TODAY)).toBe(shortDate('2026-11-30'))
  const last = lastDoneByRoutine([
    { routineId: 'a', date: '2026-12-01' },
    { routineId: 'a', date: '2026-12-12' },
    { routineId: null, date: '2026-12-19' },
  ])
  expect([...last]).toEqual([['a', '2026-12-12']])
})

it('describes a collapsed exercise in one line', () => {
  const done = (w: number, r: number) => ({ ...set(w, r), completed_at: '2026-12-20T10:00:00Z' })
  expect(exerciseLine('done', [done(60, 10), done(65, 8)], null, 'weight_reps')).toBe(
    '2 sets · 65 × 8 · done',
  )
  expect(
    exerciseLine(
      'next',
      [{ ...set(null, null), completed_at: null }],
      [set(45, 8), set(45, 7)],
      'weight_reps',
    ),
  ).toBe('1 set · last 45 × 8')
  expect(exerciseLine('next', [], null, 'weight_reps')).toBe('0 sets')
})

describe('timeline', () => {
  const id = <T>(t: T) => t
  const ticked = { completed_at: 'x' }
  const open = { completed_at: null }
  const items = [
    { id: 'a', superset_group: null, sets: [ticked, ticked] },
    { id: 'b', superset_group: 'g', sets: [ticked, open] },
    { id: 'c', superset_group: 'g', sets: [open] },
    { id: 'd', superset_group: null, sets: [open] },
  ]

  it('marks done, current and next, opens the current block, and keeps a superset together', () => {
    expect(timeline(items, null, id).map((b) => [b.id, b.items.length, b.state, b.open])).toEqual([
      ['a', 1, 'done', false],
      ['b', 2, 'current', true],
      ['d', 1, 'next', false],
    ])
  })

  it('opens the exercise the user picked instead, even a finished one', () => {
    expect(timeline(items, 'd', id).map((b) => b.open)).toEqual([false, false, true])
    expect(timeline(items, 'a', id).map((b) => b.open)).toEqual([true, false, false])
    expect(timeline(items, 'c', id).map((b) => b.open)).toEqual([false, true, false])
    expect(timeline(items, 'gone', id).map((b) => b.open)).toEqual([false, true, false])
  })

  it('opens nothing once everything is ticked, and an exercise with no sets is not done', () => {
    expect(
      timeline([{ id: 'a', superset_group: null, sets: [ticked] }], null, id)[0],
    ).toMatchObject({ state: 'done', open: false })
    expect(timeline([{ id: 'a', superset_group: null, sets: [] }], null, id)[0]).toMatchObject({
      state: 'current',
      open: true,
    })
  })
})
