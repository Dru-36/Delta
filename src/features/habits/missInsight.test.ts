import { describe, expect, it } from 'vitest'
import type { DayMiss } from '../../life/data/dayRules'
import { missInsight, monthRange, topWeekdays } from './missInsight'

const miss = (refId: string, reason: string, detail?: string): DayMiss => ({
  kind: 'habit',
  refId,
  reason: reason as DayMiss['reason'],
  detail: detail as DayMiss['detail'],
})

// December 2026: the 7th, 14th and 21st are Mondays.
const base = {
  habitId: 'h',
  from: '2026-12-01',
  to: '2026-12-31',
  nightOuts: new Set<string>(),
  doneDates: new Set<string>(),
}

describe('missInsight', () => {
  it('reads short nights, weekdays and what was said', () => {
    const days = [
      { date: '2026-12-07', misses: [miss('h', 'body', 'slept_badly')] },
      { date: '2026-12-14', misses: [miss('h', 'unsaid'), miss('other', 'me', 'forgot')] },
      { date: '2026-12-21', misses: [miss('h', 'body', 'slept_badly')] },
      { date: '2026-12-10', misses: [miss('h', 'me', 'forgot')] },
    ]
    const sleep = new Map<string, number | null>([
      ['2026-12-07', 300],
      ['2026-12-14', 320],
      ['2026-12-21', 330],
      ['2026-12-10', 400],
      ['2026-12-02', 450],
      ['2026-12-03', 460],
      ['2026-12-04', 480],
      ['2026-12-05', 470],
    ])
    const r = missInsight({
      ...base,
      days,
      sleep,
      doneDates: new Set(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']),
    })
    expect(r.misses).toBe(4)
    expect(r.patterns.map((p) => p.id)).toEqual(['sleep', 'rested', 'weekday'])
    expect(r.patterns[0]).toMatchObject({ figure: '75%' })
    expect(r.patterns[2]!.text).toContain('Mondays')
    // Short sleep and Mondays tie on share; sleep comes first.
    expect(r.lead).toEqual({ pre: 'Mostly ', strong: 'short nights' })
    expect(r.tryNext).toBe('Lights out by 23:00 on Sunday nights.')
    expect(r.said).toEqual([
      { key: 'slept_badly', label: 'Slept badly', count: 2 },
      { key: 'forgot', label: 'Forgot', count: 1 },
      { key: 'unsaid', label: 'Not said', count: 1 },
    ])
  })
  it('says nothing about patterns under three misses, and no lead under two', () => {
    const one = missInsight({
      ...base,
      days: [{ date: '2026-12-07', misses: [miss('h', 'unsaid')] }],
      sleep: new Map([['2026-12-07', 200]]),
    })
    expect(one.patterns).toEqual([])
    expect(one.lead).toBeNull()
    expect(one.tryNext).toBeNull()
  })
  it('leads with what was said when no pattern holds', () => {
    const r = missInsight({
      ...base,
      days: [
        { date: '2026-12-01', misses: [miss('h', 'work', 'worked_late')] },
        { date: '2026-12-09', misses: [miss('h', 'work', 'worked_late')] },
      ],
      sleep: new Map(),
    })
    expect(r.lead).toEqual({ pre: 'Mostly ', strong: 'late work' })
  })
  it('counts the day after a night out', () => {
    const days = ['2026-12-02', '2026-12-09', '2026-12-17'].map((date) => ({
      date,
      misses: [miss('h', 'unsaid')],
    }))
    const r = missInsight({
      ...base,
      days,
      sleep: new Map(),
      nightOuts: new Set(['2026-12-01', '2026-12-08']),
    })
    expect(r.patterns.find((p) => p.id === 'night_out')?.figure).toBe('67%')
  })
})

describe('helpers', () => {
  it('topWeekdays needs 60% on one or two days', () => {
    expect(topWeekdays(['2026-12-07', '2026-12-14', '2026-12-10'])).toEqual([1])
    expect(topWeekdays(['2026-12-07', '2026-12-08', '2026-12-09'])).toBeNull()
  })
  it('monthRange', () => {
    expect(monthRange('2026-02-14')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })
})
