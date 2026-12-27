import { describe, expect, it } from 'vitest'
import type { Habit } from '../habits/types'
import { planHabits, type DayBlock } from '../../data/dayPlan'
import {
  checkinAriaLabel,
  checkinLinks,
  checkinLook,
  checkinPlanNote,
  checkinRuleText,
  checkinSpot,
  isBackToDefault,
} from './checkinTimeline'

const DATE = '2026-11-04'

const diet: Habit = {
  id: 'diet',
  name: 'Clean diet',
  type: 'checkins',
  checkins: [
    { id: 'b', label: 'Breakfast', time: '08:30' },
    { id: 'l', label: 'Lunch', time: '13:00' },
    { id: 'd', label: 'Dinner', time: '20:00' },
  ],
  frequency: { type: 'daily' },
  sortOrder: 0,
  createdAt: '2026-10-01T00:00:00.000Z',
}

const lunchMoved: DayBlock = {
  id: 'x',
  date: DATE,
  start: '12:30',
  minutes: 30,
  title: 'Clean diet · Lunch',
  habitId: 'diet',
  checkinId: 'l',
}

describe('checkinSpot', () => {
  it("numbers check-ins in the day's time order", () => {
    const onPlan = planHabits([diet], [], DATE, [])
    const spot = checkinSpot({ habitId: 'diet', checkinId: 'l' }, onPlan)
    expect(spot && [spot.index, spot.total, spot.item.checkin.label]).toEqual([2, 3, 'Lunch'])
  })

  it('is undefined for a plain block', () => {
    expect(checkinSpot({ habitId: 'diet' }, planHabits([diet], [], DATE, []))).toBeUndefined()
  })
})

describe('checkinAriaLabel', () => {
  it('names the habit, the place and the time, and says when it moved', () => {
    const onPlan = planHabits([diet], [], DATE, [lunchMoved])
    const spot = checkinSpot(lunchMoved, onPlan)!
    expect(checkinAriaLabel(spot, '12:30')).toBe(
      'Clean diet, check-in 2 of 3, Lunch at 12:30, moved from 13:00',
    )
  })

  it('reads missed once the day is judged', () => {
    const spot = checkinSpot({ habitId: 'diet', checkinId: 'b' }, planHabits([diet], [], DATE, []))!
    expect(checkinAriaLabel(spot, '08:30', true)).toBe(
      'Clean diet, check-in 1 of 3, Breakfast at 08:30, missed',
    )
  })
})

describe('checkinLook', () => {
  it('is done, missed, or still to do', () => {
    expect(checkinLook({ state: 'done' }, true)).toBe('done')
    expect(checkinLook({ state: 'missed' })).toBe('missed')
    expect(checkinLook({}, true)).toBe('missed')
    expect(checkinLook({})).toBe('todo')
  })
})

describe('checkinPlanNote', () => {
  it("states the habit's rule", () => {
    expect(checkinRuleText(3, 3)).toBe('all 3 must be done')
    expect(checkinRuleText(2, 3)).toBe('at least 2 of 3 must be done')
    expect(checkinRuleText(1, 1)).toBe('it must be done')
  })

  it('explains dragging while the plan can change', () => {
    const row = planHabits([diet], [], DATE, [])[0]!
    expect(checkinPlanNote(row, 3, true)).toBe(
      'Clean diet: 3 check-ins placed. Drag one to move it; all 3 must be done.',
    )
    expect(checkinPlanNote(row, 2, false)).toBe(
      'Clean diet: 3 check-ins placed. At least 2 of 3 must be done.',
    )
  })

  it('is null for a habit without check-ins on the plan', () => {
    const quota: Habit = { ...diet, frequency: { type: 'times_per_week', count: 3 } }
    const row = planHabits([quota], [], DATE, [])[0]!
    expect(checkinPlanNote(row, 3, true)).toBeNull()
  })
})

describe('checkinLinks', () => {
  it("joins a habit's first and last check-in, following a drag", () => {
    const onPlan = planHabits([diet], [], DATE, [])
    expect(checkinLinks(onPlan)).toEqual([{ habitId: 'diet', from: 8 * 60 + 30, to: 20 * 60 }])
    const live = (block: DayBlock) =>
      block.checkinId === 'd' ? { ...block, start: '21:00' } : block
    expect(checkinLinks(onPlan, live)[0]!.to).toBe(21 * 60)
  })
})

describe('isBackToDefault', () => {
  it('is true only at the default time and length', () => {
    const spot = checkinSpot(lunchMoved, planHabits([diet], [], DATE, [lunchMoved]))!
    expect(isBackToDefault(spot, '13:00', 30)).toBe(true)
    expect(isBackToDefault(spot, '13:00', 45)).toBe(false)
    expect(isBackToDefault(spot, '12:30', 30)).toBe(false)
  })
})
