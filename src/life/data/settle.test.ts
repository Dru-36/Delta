import { describe, expect, it } from 'vitest'
import {
  AUTO_MISSED_REASON,
  isSettled,
  rescoredVerdict,
  reviewWindowOpen,
  settleInstant,
} from './dayRules'

describe('settling at 1 AM', () => {
  it('settles a day at 1 AM local the next morning', () => {
    const at = settleInstant('2026-12-19')
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()]).toEqual([2026, 11, 20, 1])
  })

  it('rolls over month and year ends', () => {
    const at = settleInstant('2026-12-31')
    expect([at.getFullYear(), at.getMonth(), at.getDate()]).toEqual([2027, 0, 1])
  })

  it('is not settled at 00:59 and is at 01:00', () => {
    expect(isSettled('2026-12-19', new Date(2026, 11, 20, 0, 59))).toBe(false)
    expect(isSettled('2026-12-19', new Date(2026, 11, 20, 1, 0))).toBe(true)
  })
})

describe('review window', () => {
  it('is open 20:00 to 22:59 for a 20:00 start', () => {
    expect(reviewWindowOpen(19, 20)).toBe(false)
    expect(reviewWindowOpen(20, 20)).toBe(true)
    expect(reviewWindowOpen(22, 20)).toBe(true)
    expect(reviewWindowOpen(23, 20)).toBe(false)
  })
})

describe('rescoredVerdict with auto habits', () => {
  it('loses the day at once when an auto habit settled as missed, reviewed or not', () => {
    expect(rescoredVerdict(undefined, { due: 4, done: 2, autoMissed: 1 })).toEqual({
      verdict: 'lost',
      verdictReason: AUTO_MISSED_REASON,
      unscored: undefined,
    })
  })

  it('still wins when everything is done, even after an auto miss was set aside', () => {
    expect(rescoredVerdict(undefined, { due: 3, done: 3, autoMissed: 0 })?.verdict).toBe('won')
  })

  it('keeps a reviewed day pending while only auto habits are waiting', () => {
    const next = rescoredVerdict({ reviewAt: '2026-12-19T21:12:00Z' }, {
      due: 6,
      done: 5,
      autoWaiting: 1,
    })
    expect(next?.verdict).toBeUndefined()
    expect(next?.unscored).toBeUndefined()
  })

  it('loses a reviewed day when a manual habit is still open beside a waiting one', () => {
    const next = rescoredVerdict({ reviewAt: '2026-12-19T21:12:00Z' }, {
      due: 6,
      done: 4,
      autoWaiting: 1,
    })
    expect(next?.verdict).toBe('lost')
  })

  it('leaves an unreviewed day pending while manual habits are open (lost only when grace ends)', () => {
    expect(rescoredVerdict(undefined, { due: 6, done: 4, autoWaiting: 0 })?.verdict).toBeUndefined()
  })

  it('keeps no verdict for a paused day', () => {
    expect(rescoredVerdict({ paused: 'sick' }, { due: 3, done: 0, autoMissed: 1 })).toBeNull()
  })
})
