import { describe, expect, it } from 'vitest'
import { reasonMiss, usualReasonFor, usualReasonForAll, verdictTopReason } from './reviewMiss'
import type { DayMiss } from '../../data/dayRules'

const miss = (refId: string, reason: string, detail?: string): DayMiss => ({
  kind: 'habit',
  refId,
  reason: reason as DayMiss['reason'],
  detail: detail as DayMiss['detail'],
})

describe('reasonMiss', () => {
  it("saves the day's reason as the main one, with no also and no note", () => {
    expect(reasonMiss('habit', 'h1', 'night_out')).toEqual({
      kind: 'habit',
      refId: 'h1',
      reason: 'social',
      detail: 'night_out',
    })
  })
  it('saves a miss without a reason as not said', () => {
    expect(reasonMiss('habit', 'h1', null)).toEqual({
      kind: 'habit',
      refId: 'h1',
      reason: 'unsaid',
    })
  })
})

describe('verdictTopReason', () => {
  it('leaves not-said misses out of the top reason', () => {
    expect(verdictTopReason([reasonMiss('habit', 'a', null)])).toBeNull()
    expect(
      verdictTopReason([reasonMiss('habit', 'a', null), reasonMiss('habit', 'b', 'forgot')]),
    ).toBe('Me › forgot')
  })
})

describe('usualReasonFor', () => {
  const days = [
    { date: '2026-12-03', misses: [miss('h1', 'social', 'night_out'), miss('h2', 'me', 'forgot')] },
    {
      date: '2026-12-01',
      misses: [miss('h1', 'social', 'night_out'), miss('h1', 'time', 'work_ran_late')],
    },
    { date: '2026-12-04', misses: [miss('h1', 'body', 'tired_low')] },
  ]
  it("counts only that habit's bucket misses and leaves out the day under review", () => {
    expect(usualReasonFor(days, 'h1', '2026-12-04')).toBe('night_out')
  })
  it('is null with too little history', () => {
    expect(usualReasonFor(days, 'h2', '2026-12-04')).toBeNull()
  })
})

describe('usualReasonForAll', () => {
  const days = [
    { date: '2026-12-01', misses: [miss('h1', 'body', 'slept_badly')] },
    { date: '2026-12-02', misses: [miss('h2', 'body', 'slept_badly'), miss('h3', 'me', 'forgot')] },
    { date: '2026-12-03', misses: [miss('h1', 'unsaid')] },
  ]
  it('reads the habits missed tonight together', () => {
    expect(usualReasonForAll(days, ['h1', 'h2'], '2026-12-05')).toBe('slept_badly')
    expect(usualReasonForAll(days, ['h3'], '2026-12-05')).toBeNull()
    expect(usualReasonForAll(days, [], '2026-12-05')).toBeNull()
  })
})
