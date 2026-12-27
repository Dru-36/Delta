/** closeDayReview: bucket misses must be valid; the older shapes still re-close. */
import { beforeEach, describe, expect, it } from 'vitest'
import type { DayMiss } from '../data/dayRules'
import { closeDayReview, getDay } from './days'
import { freshLifeDb } from './testHarness'

const close = (misses: DayMiss[]) =>
  closeDayReview({ date: '2026-12-09', nonNegotiables: [], misses, habitsDue: 1, habitsDone: 0 })

describe('closeDayReview with the bucket list', () => {
  beforeEach(() => {
    freshLifeDb()
  })

  it('saves a bucket miss with its also reasons', async () => {
    const miss: DayMiss = {
      kind: 'habit',
      refId: 'h1',
      reason: 'social',
      detail: 'night_out',
      also: [{ reason: 'body', detail: 'slept_badly' }],
    }
    await close([miss])
    expect((await getDay('2026-12-09'))?.misses).toEqual([miss])
  })

  it('refuses a bucket without one of its reasons, or with a reason from another bucket', async () => {
    await expect(close([{ kind: 'habit', refId: 'h1', reason: 'social' }])).rejects.toThrow(
      'Pick a reason',
    )
    await expect(
      close([{ kind: 'habit', refId: 'h1', reason: 'social', detail: 'slept_badly' }]),
    ).rejects.toThrow('Pick a reason')
  })

  it('still accepts older misses already saved: exact reasons and single-level ones', async () => {
    await close([
      { kind: 'habit', refId: 'h1', reason: 'time', detail: 'work_ran_late' },
      { kind: 'habit', refId: 'h2', reason: 'low_energy' },
    ])
    expect((await getDay('2026-12-09'))?.misses).toHaveLength(2)
    await expect(close([{ kind: 'habit', refId: 'h1', reason: 'time' }])).rejects.toThrow(
      'exact reason',
    )
  })

  it('stamps the verdict from the habits passed in, and keeps one day row per date', async () => {
    const first = await close([{ kind: 'habit', refId: 'h1', reason: 'low_energy' }])
    expect(first).toMatchObject({ verdict: 'lost', verdictReason: 'habit missed' })
    const again = await closeDayReview({
      date: '2026-12-09',
      nonNegotiables: [],
      misses: [],
      habitsDue: 1,
      habitsDone: 1,
    })
    expect(again.verdict).toBe('won')
    expect(again.id).toBe(first.id)
  })
})
