import { beforeAll, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import { habitFromRow } from '../rows'
import type { HabitInput } from '../features/habits/types'
import { createHabit, updateHabit } from './habits'
import { freshLifeDb } from './testHarness'

const input = (overrides: Partial<HabitInput> = {}): HabitInput => ({
  name: 'Quiet Time',
  type: 'boolean',
  frequency: { type: 'daily' },
  ...overrides,
})

describe('habit miss reasons and private', () => {
  let db: TrackerDB
  beforeAll(() => {
    db = freshLifeDb()
  })
  const get = async (id: string) => habitFromRow((await db.habit.get(id))!)

  it('creates a habit with its reason set and private flag', async () => {
    const id = await createHabit(input({ missReasons: 'vices', private: true }))
    const habit = await get(id)
    expect(habit.missReasons).toBe('vices')
    expect(habit.private).toBe(true)
  })

  it('leaves both unset on a plain habit', async () => {
    const id = await createHabit(input({ name: 'Plain' }))
    const habit = await get(id)
    expect(habit.missReasons).toBeUndefined()
    expect(habit.private).toBeUndefined()
  })

  it('update can change, clear and turn off', async () => {
    const id = await createHabit(input({ name: 'Editable', missReasons: 'diet', private: true }))
    await updateHabit(id, input({ name: 'Editable', missReasons: 'sleep', private: true }))
    expect((await get(id)).missReasons).toBe('sleep')
    await updateHabit(id, input({ name: 'Editable' }))
    const habit = await get(id)
    expect(habit.missReasons).toBeUndefined()
    expect(habit.private).toBe(false)
  })
})
