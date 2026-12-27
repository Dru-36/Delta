import { describe, expect, it } from 'vitest'
import type { DayMiss } from '../../data/dayRules'
import {
  chipReasons,
  DEFAULT_CHIPS,
  hoursMinutes,
  missedNames,
  missGuess,
  mostUsedReasons,
} from './missGuess'

const miss = (refId: string, reason: string, detail?: string): DayMiss => ({
  kind: 'habit',
  refId,
  reason: reason as DayMiss['reason'],
  detail: detail as DayMiss['detail'],
})

describe('missGuess', () => {
  it('guesses slept badly from a night under 6 hours, first of all', () => {
    expect(missGuess({ asleepMinutes: 310, nightOutLastNight: true, usual: 'forgot' })).toEqual({
      reason: 'slept_badly',
      because: '5h 10m of sleep',
      source: 'sleep',
    })
  })
  it('then a night out the evening before', () => {
    expect(missGuess({ asleepMinutes: 420, nightOutLastNight: true, usual: 'forgot' })).toEqual({
      reason: 'night_out',
      because: 'a night out in Money last night',
      source: 'night_out',
    })
  })
  it('then the usual reason', () => {
    expect(missGuess({ asleepMinutes: null, nightOutLastNight: false, usual: 'forgot' })).toEqual({
      reason: 'forgot',
      because: 'your usual reason',
      source: 'usual',
    })
  })
  it('else no guess; 6h exactly and zero minutes are not short nights', () => {
    expect(missGuess({ asleepMinutes: 360, nightOutLastNight: false, usual: null })).toBeNull()
    expect(missGuess({ asleepMinutes: 0, nightOutLastNight: false, usual: null })).toBeNull()
  })
  it('formats hours and minutes', () => {
    expect(hoursMinutes(310)).toBe('5h 10m')
    expect(hoursMinutes(305)).toBe('5h 5m')
    expect(hoursMinutes(59.6)).toBe('1h 0m')
  })
})

describe('mostUsedReasons', () => {
  const days = [
    { date: '2026-08-01', misses: [miss('a', 'me', 'phone')] },
    { date: '2026-12-01', misses: [miss('a', 'work', 'worked_late'), miss('b', 'me', 'forgot')] },
    { date: '2026-12-05', misses: [miss('a', 'me', 'forgot'), miss('b', 'unsaid')] },
    { date: '2026-12-08', misses: [miss('a', 'work', 'worked_late')] },
    { date: '2026-12-10', misses: [miss('a', 'body', 'sore')] },
  ]
  it('counts main reasons in the 90 days before the date, most first, ties most recent', () => {
    expect(mostUsedReasons(days, '2026-12-10')).toEqual(['worked_late', 'forgot'])
  })
})

describe('chipReasons', () => {
  it('puts the guess first, keeps the pick, fills with defaults to six', () => {
    expect(chipReasons({ guess: 'slept_badly', selected: 'guests', used: ['forgot'] })).toEqual([
      'slept_badly',
      'guests',
      'forgot',
      'worked_late',
      'tired_low',
      'night_out',
    ])
    expect(chipReasons({ guess: null, selected: null, used: [] })).toEqual(DEFAULT_CHIPS)
  })
})

describe('missedNames', () => {
  const text = (names: string[]) =>
    missedNames(names)
      .map((p) => p.text)
      .join('')
  it('lists one, two, three and more habits', () => {
    expect(text(['Read'])).toBe('Read')
    expect(text(['Read', 'Stretch'])).toBe('Read and Stretch')
    expect(text(['Read', 'Stretch', 'Walk'])).toBe('Read, Stretch and Walk')
    expect(text(['Read', 'Stretch', 'Walk', 'Water'])).toBe('Read, Stretch and 2 more')
    expect(missedNames(['Read', 'Stretch']).filter((p) => p.strong)).toHaveLength(2)
  })
})
