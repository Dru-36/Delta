import type { HealthScores } from '../../domain/health'
import { describe, expect, it } from 'vitest'
import { hm, signed, staleSince, updatedAt, dialSubs } from './format'

describe('health format', () => {
  it('writes minutes as hours and minutes', () => {
    expect(hm(444)).toBe('7 h 24 min')
    expect(hm(45)).toBe('45 min')
    expect(hm(480)).toBe('8 h')
  })
  it('says how stale the newest day is', () => {
    expect(staleSince('2026-10-26', '2026-10-26')).toBeNull()
    expect(staleSince(undefined, '2026-10-26')).toBeNull()
    expect(staleSince('2026-10-25', '2026-10-26')).toBe('yesterday')
    expect(staleSince('2026-10-23', '2026-10-26')).toBe('3 days ago')
    // Across the October clock change.
    expect(staleSince('2026-10-24', '2026-10-26')).toBe('2 days ago')
  })
  it('dates an update that was not today', () => {
    const now = new Date(2026, 9, 26, 18, 0)
    expect(updatedAt(new Date(2026, 9, 26, 9, 5).toISOString(), now)).toMatch(/^\d{2}:\d{2}$/)
    const old = updatedAt(new Date(2026, 9, 23, 9, 5).toISOString(), now)
    expect(old).toMatch(/23/)
    expect(old).toMatch(/\d{2}:\d{2}$/)
  })
  it('signs with a real minus', () => {
    expect(signed(3)).toBe('+3')
    expect(signed(-11)).toBe('−11')
    expect(signed(0.14, 1)).toBe('+0.1')
  })
})

describe('dialSubs', () => {
  const scores = (over: object) =>
    ({
      sleep: { performance: { score: 80 } },
      recovery: { status: 'scored', score: 70, band: 'green' },
      strain: { value: 8, target: { low: 10.2, high: 13.8 } },
      ...over,
    }) as unknown as HealthScores
  it('says what each figure is', () =>
    expect(dialSubs(scores({}), true)).toEqual({
      sleep: 'Last night',
      recovery: 'Ready to push',
      strain: 'Aim 10–14',
    }))
  it('says what an empty ring is waiting for', () =>
    expect(
      dialSubs(
        scores({
          sleep: { performance: null },
          recovery: { status: 'calibrating', nights: 0, needed: 7 },
        }),
        true,
      ),
    ).toEqual({ sleep: 'No night yet', recovery: 'Nights so far', strain: 'Aim 10–14' }))
  it('a past day speaks of that day', () =>
    expect(dialSubs(scores({ strain: { value: 8, target: null } }), false)).toMatchObject({
      sleep: 'That night',
      strain: 'That day',
    }))
})
