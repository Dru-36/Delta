import { describe, expect, it } from 'vitest'
import type { HealthScores } from '../../domain/health'
import { readings } from './readings'

const scores = (over: object = {}) =>
  ({
    sleep: { performance: { score: 88.6 } },
    recovery: { status: 'scored', score: 70.4, band: 'green' },
    strain: { value: 8, target: { low: 10.2, high: 13.8 } },
    ...over,
  }) as unknown as HealthScores

describe('readings', () => {
  it('gives sleep, recovery and strain in that order', () => {
    expect(readings(scores()).map((r) => [r.key, r.label, r.text, r.unit])).toEqual([
      ['sleep', 'Sleep', '89', '%'],
      ['recovery', 'Recovery', '70', '%'],
      ['strain', 'Strain', '8.0', ''],
    ])
  })

  it('says each reading in words', () => {
    const [sleep, recovery, strain] = readings(scores())
    expect(sleep!.aria).toBe('Sleep 89 percent')
    expect(recovery!.aria).toMatch(/^Recovery 70 percent, \S/)
    expect(strain!.aria).toBe('Strain 8.0 of 21, target 10 to 14')
  })

  it('has no figure and no unit with no scores', () => {
    for (const r of readings(null)) {
      expect(r.text).toBeNull()
      expect(r.unit).toBe('')
      expect(r.aria).toBe(`${r.label}, no data`)
    }
  })

  it('has no figure for a missing sleep or strain', () => {
    const [sleep, , strain] = readings(
      scores({ sleep: { performance: null }, strain: { value: null, target: null } }),
    )
    expect(sleep).toMatchObject({ text: null, unit: '', aria: 'Sleep, no data' })
    expect(strain).toMatchObject({ text: null, aria: 'Strain, no data' })
  })

  it('counts the nights while recovery builds its baseline', () => {
    const [, r] = readings(scores({ recovery: { status: 'calibrating', nights: 3, needed: 7 } }))
    expect(r).toMatchObject({
      text: '3/7',
      unit: '',
      aria: 'Recovery calibrating, 3 of 7 nights',
    })
  })

  it('never counts past the nights needed on a stale baseline', () => {
    const [, r] = readings(
      scores({
        recovery: { status: 'calibrating', nights: 12, needed: 7, reason: 'stale-baseline' },
      }),
    )
    expect(r!.text).toBe('7/7')
  })

  it('shows no data once the nights are in but there is no score', () => {
    const [, r] = readings(scores({ recovery: { status: 'calibrating', nights: 7, needed: 7 } }))
    expect(r).toMatchObject({ text: null, aria: 'Recovery, no data' })
  })
})
