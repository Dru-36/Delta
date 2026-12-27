/**
 * Check-in display tests: the ring's segments, the row's lines, the rule,
 * positions on the plan, and the review's draft counted like the data layer.
 */

import { describe, expect, it } from 'vitest'
import { checkinProgress } from './checkins'
import {
  changedCheckins,
  checkinDayLine,
  checkinFraction,
  checkinPanelStatus,
  checkinPosition,
  checkinRuleLabel,
  checkinSegments,
  checkinStatusMeta,
  checkinTimes,
  checkinVerdictLine,
  draftCheckinLog,
} from './checkinDisplay'
import type { PlanCheckin } from '../../data/dayPlan'
import type { Habit, HabitLog } from './types'

function diet(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'diet',
    name: 'Clean diet',
    type: 'checkins',
    frequency: { type: 'daily' },
    checkins: [
      { id: 'b', label: 'Breakfast', time: '08:30' },
      { id: 'l', label: 'Lunch', time: '13:00' },
      { id: 'd', label: 'Dinner', time: '20:00' },
    ],
    sortOrder: 0,
    createdAt: '2026-10-01T00:00:00.000Z',
    ...overrides,
  }
}

function log(checkins: HabitLog['checkins'], completed = false): HabitLog {
  return {
    habitId: 'diet',
    date: '2026-11-04',
    completed,
    checkins,
    loggedAt: '2026-11-04T08:00:00.000Z',
  }
}

describe('ring and labels', () => {
  it('gives one segment per check-in in time order', () => {
    const progress = checkinProgress(diet(), log({ b: 'done', d: 'missed' }))
    expect(checkinSegments(progress)).toEqual(['done', 'open', 'missed'])
    expect(checkinFraction(progress)).toBe('1/3')
  })

  it('names the rule', () => {
    expect(checkinRuleLabel(checkinProgress(diet(), undefined))).toBe('All 3')
    expect(checkinRuleLabel(checkinProgress(diet({ requiredCheckins: 2 }), undefined))).toBe(
      'At least 2 of 3',
    )
  })

  it('says done or missed once the day is decided', () => {
    expect(checkinStatusMeta(checkinProgress(diet(), log({ b: 'done' })))).toBe('1/3')
    expect(
      checkinStatusMeta(checkinProgress(diet(), log({ b: 'done', l: 'done', d: 'done' }, true))),
    ).toBe('Done · 3/3')
    expect(checkinStatusMeta(checkinProgress(diet(), log({ b: 'done', l: 'missed' })))).toBe(
      'Missed · 1/3',
    )
  })

  it('says where the day stands in the sheet', () => {
    expect(checkinPanelStatus(checkinProgress(diet(), log({ b: 'done' })))).toBe('1 of 3 done')
    expect(checkinPanelStatus(checkinProgress(diet(), log({ b: 'missed' })))).toBe(
      'Missed for today · 0 of 3 done. The rest can still be logged.',
    )
  })

  it('reads the day as one line, with now from the minute', () => {
    const progress = checkinProgress(diet(), log({ b: 'done' }), { minute: 13 * 60 + 10 })
    expect(checkinDayLine(progress)).toBe('Breakfast done · Lunch now · Dinner 20:00')
  })

  it('uses moved times', () => {
    const progress = checkinProgress(diet(), undefined, { minute: 9 * 60, times: { d: '19:30' } })
    expect(checkinDayLine(progress)).toBe('Breakfast now · Lunch 13:00 · Dinner 19:30')
  })

  it("writes the review's verdict line", () => {
    expect(checkinVerdictLine(checkinProgress(diet(), log({ b: 'done' })))).toBe(
      '1 of 3 done · all 3 needed',
    )
    expect(
      checkinVerdictLine(
        checkinProgress(diet({ requiredCheckins: 2 }), log({ b: 'missed', l: 'missed' })),
      ),
    ).toBe('Missed · 0 of 3 done · at least 2 of 3 needed')
  })
})

describe('plan placements', () => {
  const placements = (diet().checkins ?? []).map((checkin): PlanCheckin => ({
    checkin,
    block: {
      date: '2026-11-04',
      start: checkin.id === 'l' ? '12:30' : checkin.time,
      minutes: 30,
      title: '',
      habitId: 'diet',
      checkinId: checkin.id,
    },
    moved: checkin.id === 'l',
  }))

  it("maps each check-in to its block's start", () => {
    expect(checkinTimes(placements)).toEqual({ b: '08:30', l: '12:30', d: '20:00' })
    expect(checkinTimes(undefined)).toEqual({})
  })

  it("finds a check-in's place in the day", () => {
    expect(checkinPosition(placements, 'l')).toEqual({ index: 2, total: 3 })
    expect(checkinPosition(placements, 'x')).toBeUndefined()
  })
})

describe('draftCheckinLog', () => {
  it('applies unsaved marks on top of the stored day', () => {
    const fields = draftCheckinLog(diet(), log({ b: 'done' }), { l: 'done', d: 'done' })
    expect(fields).toEqual({
      checkins: { b: 'done', l: 'done', d: 'done' },
      value: 3,
      completed: true,
    })
  })

  it('can clear a stored mark, and skips unknown check-ins', () => {
    const fields = draftCheckinLog(diet(), log({ b: 'done', l: 'done', d: 'done' }, true), {
      d: null,
      gone: 'done',
    })
    expect(fields).toEqual({ checkins: { b: 'done', l: 'done' }, value: 2, completed: false })
  })

  it("is lost once the target can't be reached", () => {
    const habit = diet({ requiredCheckins: 2 })
    const progress = checkinProgress(
      habit,
      draftCheckinLog(habit, undefined, { b: 'missed', l: 'missed' }),
    )
    expect(progress.lost).toBe(true)
    expect(progress.completed).toBe(false)
  })

  it('lists only the marks Close has to write', () => {
    expect(changedCheckins(log({ b: 'done' }), { b: 'done', l: 'missed', d: null })).toEqual([
      ['l', 'missed'],
    ])
  })
})
