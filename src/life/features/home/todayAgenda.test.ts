import { describe, expect, it } from 'vitest'
import { buildAgenda, nowNext } from './todayAgenda'
import type { DayBlock, PlanHabit } from '../../data/dayPlan'
import type { Habit, TodayHabitStatus } from '../habits/types'

const habit = (id: string): Habit => ({
  id,
  name: id,
  type: 'boolean',
  frequency: { type: 'daily' },
  sortOrder: 0,
  createdAt: '2026-09-01',
})
const status = (id: string): TodayHabitStatus => ({
  habit: habit(id),
  due: true,
  completed: false,
  streak: 0,
  best: 0,
  progress: 0,
})
const block = (id: string, start: string, minutes: number, habitId?: string): DayBlock => ({
  id,
  date: '2026-10-20',
  start,
  minutes,
  title: id,
  habitId,
})

describe('buildAgenda', () => {
  it('puts untimed items and habits first, then blocks in time order', () => {
    const gym = block('b-gym', '18:00', 60, 'gym')
    const onPlan: PlanHabit[] = [
      { habit: habit('read'), counts: true, quota: false, excused: false, done: false },
      { habit: habit('gym'), block: gym, counts: true, quota: true, excused: false, done: false },
    ]
    const { anytime, timed } = buildAgenda({
      items: [{ id: 'a', text: 'Ship it' }],
      statuses: [status('read'), status('gym')],
      onPlan,
      blocks: [gym, block('deep', '09:00', 120)],
    })
    expect(anytime.map((row) => row.key)).toEqual(['item-a', 'habit-read'])
    expect(timed.map((row) => row.key)).toEqual(['block-deep', 'habit-gym'])
  })

  it("marks a habit that doesn't count today as optional", () => {
    const { anytime } = buildAgenda({
      items: [],
      statuses: [status('gym')],
      onPlan: [],
      blocks: [],
    })
    expect(anytime[0]).toMatchObject({ kind: 'habit', optional: true })
  })
})

describe('nowNext', () => {
  const blocks = [block('a', '09:00', 120), block('b', '18:00', 60)]

  it('finds the block under way and what comes next', () => {
    const result = nowNext(blocks, 10 * 60 + 20)
    expect(result.now?.block.id).toBe('a')
    expect(result.now?.minutesLeft).toBe(40)
    expect(result.now?.progress).toBeCloseTo(80 / 120)
    expect(result.next?.id).toBe('b')
  })

  it('has nothing now between blocks, and nothing next after the last', () => {
    expect(nowNext(blocks, 12 * 60).now).toBeUndefined()
    expect(nowNext(blocks, 20 * 60)).toEqual({ now: undefined, next: undefined })
  })
})
