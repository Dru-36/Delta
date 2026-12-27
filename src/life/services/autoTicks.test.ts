import { beforeEach, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import type { HealthDay, MoneyTransaction, Profile } from '../../db/types'
import type { HabitAuto } from '../features/habits/types'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import { autoMet, evaluateAutoHabits, weekdaysOf, trainDays } from './autoTicks'
import { saveDay } from './store'
import { createHabit, toggleBooleanLog } from './habits'
import { findLog, getDay, lifeRepo } from './store'
import { freshLifeDb, setCreatedAt } from './testHarness'

const TODAY = todayISODate()
const ago = (n: number) => shiftISODate(TODAY, -n)
const BASE = {
  user_id: 'user-1',
  created_at: '',
  updated_at: '',
  deleted_at: null,
  synced_at: null,
}

describe('auto ticks', () => {
  let db: TrackerDB
  beforeEach(() => {
    db = freshLifeDb()
  })

  const make = async (auto: HabitAuto) => {
    const id = await createHabit({
      name: 'Auto',
      type: 'boolean',
      frequency: { type: 'daily' },
      auto,
    })
    await setCreatedAt(db, id, `${ago(10)}T08:00:00.000Z`)
    return id
  }
  const health = (date: string, fields: Partial<HealthDay>) =>
    db.health_day.put({ ...BASE, id: `h-${date}`, date, ...fields } as HealthDay)
  const spend = (date: string, categoryId: string, id = `t-${date}-${categoryId}`) =>
    db.money_transaction.put({
      ...BASE,
      id,
      date,
      amount: 450,
      kind: 'expense',
      category_id: categoryId,
    } as MoneyTransaction)
  const done = async (habitId: string, date: string) => (await findLog(habitId, date))?.completed

  it('ticks from a finished workout, either gym', async () => {
    const id = await make({ source: 'workout' })
    await lifeRepo().insert('workout_session', {
      routine_id: null,
      gym_id: 'gym-2',
      started_at: new Date(`${TODAY}T07:00:00`).toISOString(),
      finished_at: new Date(`${TODAY}T08:00:00`).toISOString(),
      note: null,
    })
    await lifeRepo().insert('workout_session', {
      routine_id: null,
      started_at: new Date(`${ago(1)}T07:00:00`).toISOString(),
      finished_at: null,
      note: null,
    })
    expect(await evaluateAutoHabits()).toBe(1)
    expect(await done(id, TODAY)).toBe(true)
    expect((await findLog(id, TODAY))?.setBy).toBe('auto')
    expect(await findLog(id, ago(1))).toBeUndefined()
  })

  it('ticks a workout-and-steps habit only once both are met', async () => {
    const id = await make({ source: 'workout', and: [{ source: 'steps', goal: 7500 }] })
    await lifeRepo().insert('workout_session', {
      routine_id: null,
      started_at: new Date(`${TODAY}T07:00:00`).toISOString(),
      finished_at: new Date(`${TODAY}T08:00:00`).toISOString(),
      note: null,
    })
    await health(TODAY, { steps: 6240 })
    await evaluateAutoHabits()
    expect(await findLog(id, TODAY)).toBeUndefined()
    await health(TODAY, { steps: 7600 })
    await evaluateAutoHabits()
    expect(await done(id, TODAY)).toBe(true)
  })

  it('ticks sleep at the chosen hours, and waits when there is no night yet', async () => {
    const id = await make({ source: 'sleep', hours: 7 })
    await evaluateAutoHabits()
    expect(await findLog(id, TODAY)).toBeUndefined()
    await health(TODAY, { sleep_minutes_asleep: 6 * 60 + 59 })
    await health(ago(1), { sleep_minutes_asleep: 7 * 60 })
    await evaluateAutoHabits()
    expect(await done(id, TODAY)).toBeUndefined()
    expect(await done(id, ago(1))).toBe(true)
  })

  it('ticks steps at the goal, the profile goal when none is set', async () => {
    const own = await make({ source: 'steps', goal: 8000 })
    await health(TODAY, { steps: 8000 })
    await health(ago(1), { steps: 7999 })
    await evaluateAutoHabits()
    expect(await done(own, TODAY)).toBe(true)
    expect(await done(own, ago(1))).toBeUndefined()

    const profile = await make({ source: 'steps' })
    await db.profile.put({ ...BASE, id: 'p', steps_goal: 6000 } as unknown as Profile)
    await health(ago(1), { steps: 6500 })
    await evaluateAutoHabits()
    expect(await done(profile, ago(1))).toBe(true)
  })

  it('ticks protein against the profile goal, and never without one', async () => {
    const id = await make({ source: 'protein' })
    await health(TODAY, { protein_g: 150 })
    await evaluateAutoHabits()
    expect(await findLog(id, TODAY)).toBeUndefined()
    await db.profile.put({ ...BASE, id: 'p', goal_protein_g: 140 } as unknown as Profile)
    await evaluateAutoHabits()
    expect(await done(id, TODAY)).toBe(true)
  })

  it('ticks no spend while clean and unticks when an expense is logged, while the day is open', async () => {
    const id = await make({ source: 'no_spend', categoryIds: ['food'] })
    await spend(TODAY, 'other')
    await evaluateAutoHabits()
    expect(await done(id, TODAY)).toBe(true)
    await spend(TODAY, 'food')
    await evaluateAutoHabits()
    expect(await done(id, TODAY)).toBe(false)
    expect((await findLog(id, TODAY))?.setBy).toBe('auto')
  })

  it('does not untick no spend once the day is reviewed', async () => {
    const id = await make({ source: 'no_spend', categoryIds: ['food'] })
    await evaluateAutoHabits(ago(1))
    expect(await done(id, ago(1))).toBe(true)
    await saveDay({
      ...(await getDay(ago(1))),
      date: ago(1),
      nonNegotiables: [],
      safeToSpendPaise: 0,
      misses: [],
      reviewAt: `${ago(1)}T21:00:00.000Z`,
    })
    await spend(ago(1), 'food')
    await evaluateAutoHabits(ago(1))
    expect(await done(id, ago(1))).toBe(true)
  })

  it('leaves a no-spend habit alone with no categories chosen', () => {
    const facts = { workout: false, asleepMinutes: null, steps: null, proteinG: null }
    expect(
      autoMet(
        { source: 'no_spend' },
        { ...facts, spentCategoryIds: new Set() },
        {
          stepsGoal: 1,
          proteinGoal: null,
        },
      ),
    ).toBeNull()
  })

  it('keeps the user tap: a manual untick or tick is never overridden', async () => {
    const id = await make({ source: 'steps', goal: 5000 })
    await health(TODAY, { steps: 9000 })
    await evaluateAutoHabits()
    expect(await done(id, TODAY)).toBe(true)
    await toggleBooleanLog(id, TODAY) // the user unticks
    expect((await findLog(id, TODAY))?.setBy).toBe('user')
    await evaluateAutoHabits()
    expect(await done(id, TODAY)).toBe(false)

    const spendId = await make({ source: 'no_spend', categoryIds: ['food'] })
    await toggleBooleanLog(spendId, TODAY) // the user ticks
    await spend(TODAY, 'food')
    await evaluateAutoHabits()
    expect(await done(spendId, TODAY)).toBe(true)
  })

  it('late Fitbit data ticks a grace day and wins a day closed as lost', async () => {
    const id = await make({ source: 'sleep', hours: 7 })
    await saveDay({
      date: ago(2),
      nonNegotiables: [],
      safeToSpendPaise: 0,
      misses: [],
      reviewAt: `${ago(2)}T21:00:00.000Z`,
      verdict: 'lost',
    })
    await health(ago(2), { sleep_minutes_asleep: 8 * 60 })
    await evaluateAutoHabits()
    expect(await done(id, ago(2))).toBe(true)
    expect((await getDay(ago(2)))?.verdict).toBe('won')
  })

  it('skips days past the grace window', async () => {
    const id = await make({ source: 'steps', goal: 1000 })
    await health(ago(7), { steps: 5000 })
    expect(await evaluateAutoHabits(ago(7))).toBe(0)
    expect(await findLog(id, ago(7))).toBeUndefined()
  })

  it('does not tick on days the habit is not due', async () => {
    const id = await createHabit({
      name: 'Train',
      type: 'boolean',
      frequency: {
        type: 'specific_days',
        days: [(new Date(`${TODAY}T12:00:00`).getDay() + 1) % 7],
      },
      auto: { source: 'steps', goal: 1 },
    })
    await setCreatedAt(db, id, `${ago(10)}T08:00:00.000Z`)
    await health(TODAY, { steps: 5 })
    expect(await evaluateAutoHabits(TODAY)).toBe(0)
  })
})

describe('train days', () => {
  it('unions the active routines weekdays, sorted', () => {
    expect(weekdaysOf([{ weekdays: [5, 1] }, { weekdays: [1, 3] }, { weekdays: [] }])).toEqual([
      1, 3, 5,
    ])
  })

  it('reads them from the active routines only', async () => {
    const db = freshLifeDb()
    const routine = (name: string, weekdays: number[], archived: boolean) =>
      lifeRepo().insert('routine', { name, weekdays, sort_order: 0, archived })
    await routine('Push', [1, 4], false)
    await routine('Pull', [2], false)
    await routine('Old', [6], true)
    expect(await trainDays()).toEqual([1, 2, 4])
    expect(db).toBeDefined()
  })
})
