import { describe, expect, it } from 'vitest'
import { hoursMinutes, rangeFor, scorecard, wonOfScored, type RecordInputs } from './recordScore'

const empty: RecordInputs = { days: [], workouts: [], sleep: [], weights: [], spend: [], steps: [] }
const tile = (
  inputs: RecordInputs,
  kind: 'week' | 'month' | 'year' | 'all',
  today: string,
  key: string,
) => {
  const { current, previous } = rangeFor(kind, today)
  return scorecard(inputs, current, previous).find((t) => t.key === key)!
}

describe('rangeFor', () => {
  it('week runs from Sunday and compares with the same days a week earlier', () => {
    // 2026-12-16 is a Wednesday.
    const r = rangeFor('week', '2026-12-16')
    expect(r.current).toEqual({ from: '2026-12-13', to: '2026-12-16' })
    expect(r.previous).toEqual({ from: '2026-12-06', to: '2026-12-09' })
  })
  it('month and year clamp the day in a shorter earlier month', () => {
    expect(rangeFor('month', '2026-03-31').previous).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    })
    expect(rangeFor('month', '2026-01-10').previous).toEqual({
      from: '2025-12-01',
      to: '2025-12-10',
    })
    expect(rangeFor('year', '2028-02-29').previous).toEqual({
      from: '2027-01-01',
      to: '2027-02-28',
    })
  })
  it('all time has nothing to compare with', () => {
    expect(rangeFor('all', '2026-12-16').previous).toBeNull()
  })
})

describe('scorecard', () => {
  const days = [
    { date: '2026-12-13', verdict: 'won' as const },
    { date: '2026-12-14', verdict: 'lost' as const },
    { date: '2026-12-15', verdict: 'won' as const, paused: 'sick' as const },
    { date: '2026-12-16' },
    { date: '2026-12-07', verdict: 'won' as const },
    { date: '2026-12-08', verdict: 'lost' as const },
  ]
  it('counts won of scored, leaving out paused and open days', () => {
    expect(wonOfScored(days, { from: '2026-12-13', to: '2026-12-16' })).toEqual({
      won: 1,
      scored: 2,
    })
    const t = tile({ ...empty, days }, 'week', '2026-12-16', 'won')
    expect(t.value).toBe('1 / 2')
    expect(t.delta).toBe('0')
  })
  it('shows a dash and no change when nothing was scored', () => {
    const t = tile(empty, 'week', '2026-12-16', 'won')
    expect(t.value).toBe('—')
    expect(t.delta).toBeNull()
  })
  it('counts workouts and the change', () => {
    const t = tile(
      { ...empty, workouts: ['2026-12-13', '2026-12-15', '2026-12-16', '2026-12-08'] },
      'week',
      '2026-12-16',
      'workouts',
    )
    expect(t.value).toBe('3')
    expect(t.delta).toBe('+2')
    expect(t.tone).toBe('good')
  })
  it('averages sleep and steps, and reports the change', () => {
    const inputs: RecordInputs = {
      ...empty,
      sleep: [
        { date: '2026-12-13', minutes: 400 },
        { date: '2026-12-14', minutes: 416 },
        { date: '2026-12-07', minutes: 440 },
      ],
      steps: [
        { date: '2026-12-13', steps: 8000 },
        { date: '2026-12-07', steps: 6000 },
      ],
    }
    const sleep = tile(inputs, 'week', '2026-12-16', 'sleep')
    expect(sleep.value).toBe('6:48')
    expect(sleep.delta).toBe('−32 min')
    expect(sleep.tone).toBe('bad')
    expect(tile(inputs, 'week', '2026-12-16', 'steps').delta).toBe('+2000')
  })
  it('weight is the latest reading, changed from the first in range or the one before', () => {
    const inputs: RecordInputs = {
      ...empty,
      weights: [
        { date: '2026-12-01', kg: 73 },
        { date: '2026-12-14', kg: 72.6 },
      ],
    }
    const one = tile(inputs, 'week', '2026-12-16', 'weight')
    expect(one.value).toBe('72.6 kg')
    expect(one.delta).toBe('−0.4 kg')
    expect(one.tone).toBe('plain')
    const two = tile(
      { ...inputs, weights: [...inputs.weights, { date: '2026-12-15', kg: 72.1 }] },
      'week',
      '2026-12-16',
      'weight',
    )
    expect(two.delta).toBe('−0.5 kg')
    expect(tile(empty, 'week', '2026-12-16', 'weight').value).toBe('—')
  })
  it('spend nets money back, and spending more is the bad direction', () => {
    const inputs: RecordInputs = {
      ...empty,
      spend: [
        { date: '2026-12-13', paise: 500000 },
        { date: '2026-12-07', paise: 300000 },
      ],
    }
    const t = tile(inputs, 'week', '2026-12-16', 'spent')
    expect(t.value).toContain('5,000')
    expect(t.delta).toContain('2,000')
    expect(t.tone).toBe('bad')
  })
  it('All time has no changes', () => {
    const { current, previous } = rangeFor('all', '2026-12-16')
    const tiles = scorecard({ ...empty, workouts: ['2026-01-01'] }, current, previous)
    expect(tiles.every((t) => t.delta === null)).toBe(true)
    expect(tiles.find((t) => t.key === 'workouts')!.value).toBe('1')
  })
})

describe('hoursMinutes', () => {
  it('formats minutes as h:mm', () => {
    expect(hoursMinutes(408)).toBe('6:48')
    expect(hoursMinutes(65)).toBe('1:05')
  })
})
