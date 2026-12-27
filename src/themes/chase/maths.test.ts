import { describe, expect, it } from 'vitest'
import {
  clockText,
  currentRate,
  leftText,
  manhattan,
  minutesToMidnight,
  minutesToStumps,
  rateSlipping,
  requiredEvery,
  requiredRate,
  spareMinutes,
} from './maths'

describe('time left in the day', () => {
  it('counts minutes to local midnight', () => {
    expect(minutesToMidnight(new Date(2026, 11, 18, 17, 40))).toBe(380)
    expect(minutesToMidnight(new Date(2026, 11, 18, 0, 0))).toBe(1440)
    expect(minutesToMidnight(new Date(2026, 11, 18, 23, 59, 30))).toBe(1)
  })
  it('counts to stumps, then to midnight', () => {
    expect(minutesToStumps(new Date(2026, 11, 18, 15, 0), 20)).toBe(300)
    expect(minutesToStumps(new Date(2026, 11, 18, 20, 0), 20)).toBe(240)
    expect(minutesToStumps(new Date(2026, 11, 18, 21, 0), 20)).toBe(180)
  })
  it('phrases a span', () => {
    expect(leftText(380)).toBe('6h 20m')
    expect(leftText(120)).toBe('2h')
    expect(leftText(45)).toBe('45m')
    expect(leftText(-5)).toBe('0m')
    expect(clockText(170)).toBe('2:50')
    expect(clockText(5)).toBe('0:05')
  })
  it('measures the time to spare from when a habit was logged', () => {
    expect(spareMinutes(new Date(2026, 11, 18, 21, 10))).toBe(170)
    expect(spareMinutes('not a date')).toBeNull()
  })
})

describe('required rate for a day', () => {
  it('spreads what is needed over the time left', () => {
    expect(requiredEvery(2, 380)).toBe('1 every 3 hours')
    expect(requiredEvery(1, 60)).toBe('1 every 60 min')
    expect(requiredEvery(1, 100)).toBe('1 every 2 hours')
    expect(requiredEvery(3, 80)).toBe('1 every 27 min')
    expect(requiredEvery(1, 90)).toBe('1 every 2 hours')
    expect(requiredEvery(1, 89)).toBe('1 every 89 min')
  })
  it('has no rate when nothing is needed or time is up', () => {
    expect(requiredEvery(0, 300)).toBeNull()
    expect(requiredEvery(2, 0)).toBeNull()
  })
})

describe('money as a chase', () => {
  const day18 = { day: 18, daysInMonth: 31 }
  it('spreads what is left over the days still to come', () => {
    const r = requiredRate({ monthLeftPaise: 16_120_00, monthOverPaise: 0, ...day18 })
    expect(r).toEqual({ state: 'rate', paise: 1_240_00, daysLeft: 13 })
  })
  it('is spent when the budget is gone or over', () => {
    expect(requiredRate({ monthLeftPaise: 0, monthOverPaise: 0, ...day18 }).state).toBe('spent')
    expect(requiredRate({ monthLeftPaise: 0, monthOverPaise: 500_00, ...day18 }).state).toBe(
      'spent',
    )
  })
  it('has no days to spread over on the last day', () => {
    const r = requiredRate({ monthLeftPaise: 900_00, monthOverPaise: 0, day: 31, daysInMonth: 31 })
    expect(r).toEqual({ state: 'last-day', paise: 900_00, daysLeft: 0 })
  })
  it('works the current rate from the month so far', () => {
    expect(currentRate(28_872_00, 18)).toBe(1_604_00)
    expect(currentRate(0, 1)).toBe(0)
    expect(currentRate(-5, 0)).toBe(0)
  })
  it('slips when spending runs above the required rate', () => {
    const rate = requiredRate({ monthLeftPaise: 16_120_00, monthOverPaise: 0, ...day18 })
    expect(rateSlipping(1_604_00, rate)).toBe(true)
    expect(rateSlipping(1_100_00, rate)).toBe(false)
    expect(rateSlipping(1_240_00, rate)).toBe(false)
    const spent = requiredRate({ monthLeftPaise: 0, monthOverPaise: 1, ...day18 })
    expect(rateSlipping(100, spent)).toBe(true)
    expect(rateSlipping(0, spent)).toBe(false)
  })
})

describe('the steps chart', () => {
  const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']
  it('marks hits, wickets, rain breaks and today', () => {
    const steps = new Map<string, number | null>([
      ['2026-12-14', 11_200],
      ['2026-12-15', 7_800],
      ['2026-12-16', null],
      ['2026-12-17', 10_000],
      ['2026-12-18', 6_204],
    ])
    const m = manhattan(steps, dates, '2026-12-18', 10_000)
    expect(m.bars.map((b) => b.kind)).toEqual(['hit', 'miss', 'rain', 'hit', 'today'])
    expect(m.hit).toBe(2)
    expect(m.counted).toBe(3)
  })
  it('counts today once it reaches the target, and a missing day as rain', () => {
    const steps = new Map<string, number | null>([['2026-12-18', 12_000]])
    const m = manhattan(steps, dates, '2026-12-18', 10_000)
    expect(m.bars.map((b) => b.kind)).toEqual(['rain', 'rain', 'rain', 'rain', 'hit'])
    expect(m.hit).toBe(1)
    expect(m.counted).toBe(1)
  })
})
