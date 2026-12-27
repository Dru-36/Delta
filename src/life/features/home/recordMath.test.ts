import { describe, expect, it } from 'vitest'
import {
  lostDayMisses,
  recordBreakdown,
  recordCounts,
  stampDateLabel,
  streakLine,
} from './recordMath'
import type { DayRecord } from '../../data/dayRules'

type Row = Pick<DayRecord, 'date' | 'verdict' | 'paused'>

/** Consecutive days from `start` in November 2026, one letter each: W won, L lost, P paused, _ no row. */
function run(pattern: string, start = 1): Row[] {
  return [...pattern].flatMap((ch, i): Row[] => {
    const date = `2026-11-${String(start + i).padStart(2, '0')}`
    if (ch === 'W') return [{ date, verdict: 'won' }]
    if (ch === 'L') return [{ date, verdict: 'lost' }]
    if (ch === 'P') return [{ date, paused: 'rest' }]
    return []
  })
}

describe('recordCounts', () => {
  it('counts won, lost and paused days, never a paused day as won or lost', () => {
    expect(recordCounts(run('WWLPW_L'))).toEqual({ won: 3, lost: 2, paused: 1 })
    expect(recordCounts([])).toEqual({ won: 0, lost: 0, paused: 0 })
  })
})

describe('stampDateLabel', () => {
  it('reads weekday, zero-padded day and month', () => {
    expect(stampDateLabel('2026-11-02')).toBe('MON 02 NOV')
    expect(stampDateLabel('2026-12-25')).toBe('FRI 25 DEC')
  })
})

describe('streakLine', () => {
  it('says how many more wins beat the best, counting the win that passes it', () => {
    // Best of 11, then a lost day, then 7 won ending today (the 19th).
    const days = run('WWWWWWWWWWWLWWWWWWW')
    expect(streakLine(days, '2026-11-19')).toEqual({
      title: '7-day streak',
      line: 'Best is 11. Five more wins to beat it.',
    })
  })

  it('says one more win when level with the best', () => {
    expect(streakLine(run('WWWLWWW'), '2026-11-07')).toEqual({
      title: '3-day streak',
      line: 'Level with your best. One more win to beat it.',
    })
  })

  it('calls a run past the old best a new best', () => {
    expect(streakLine(run('WWLWWW'), '2026-11-06').line).toBe('A new best. The old best was 2.')
  })

  it('marks a first won day', () => {
    expect(streakLine(run('LLW'), '2026-11-03')).toEqual({
      title: '1-day streak',
      line: 'Your first won day.',
    })
  })

  it('steps over a paused day in the run', () => {
    expect(streakLine(run('WWPWW'), '2026-11-05').title).toBe('4-day streak')
  })

  it('on a lost day names the run that ended and the best', () => {
    expect(streakLine(run('WWWWLWWL'), '2026-11-08')).toEqual({
      title: '2-day streak ended',
      line: 'Best is 4. Win tomorrow to start a new run.',
    })
    expect(streakLine(run('WLL'), '2026-11-03').title).toBe('No streak running')
    expect(streakLine(run('LL'), '2026-11-02')).toEqual({
      title: 'No streak yet',
      line: 'Win tomorrow to start one.',
    })
  })
})

describe('lostDayMisses', () => {
  const miss = (refId: string) => ({
    kind: 'habit' as const,
    refId,
    reason: 'time' as const,
    detail: 'work_ran_late' as const,
  })
  it('takes the misses of lost days only', () => {
    const rows = [
      { verdict: 'lost' as const, misses: [miss('a'), miss('b')] },
      { verdict: 'won' as const, misses: [miss('c')] },
      { paused: 'rest' as const, misses: [miss('d')] },
      { misses: [miss('e')] },
    ]
    expect(lostDayMisses(rows).map((m) => m.refId)).toEqual(['a', 'b'])
  })
})

describe('recordBreakdown with not-said misses', () => {
  it('counts them apart from older misses', () => {
    const b = recordBreakdown([
      { kind: 'habit', refId: 'a', reason: 'unsaid' },
      { kind: 'habit', refId: 'b', reason: 'me', detail: 'forgot' },
      { kind: 'habit', refId: 'c', reason: 'low_energy' },
    ])
    expect(b.total).toBe(3)
    expect(b.unsaidCount).toBe(1)
    expect(b.olderCount).toBe(1)
    expect(b.older.map((o) => o.label)).toEqual(['Low energy (older)'])
  })
})
