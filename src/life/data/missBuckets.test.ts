import { describe, expect, it } from 'vitest'
import {
  MISS_BUCKETS,
  REASON_BUCKET,
  REASON_LABEL,
  bucketBreakdown,
  isBucketMiss,
  missPicks,
  picksLabel,
  picksToMiss,
  topBucketLabel,
  usualBucketReason,
} from './missBuckets'

describe('miss buckets', () => {
  it('has 20 reasons in 6 buckets, each reason in exactly one bucket', () => {
    expect(MISS_BUCKETS).toHaveLength(6)
    const all = MISS_BUCKETS.flatMap((b) => b.reasons)
    expect(all).toHaveLength(20)
    expect(new Set(all).size).toBe(20)
    expect(Object.keys(REASON_LABEL).sort()).toEqual([...all].sort())
    for (const b of MISS_BUCKETS) for (const r of b.reasons) expect(REASON_BUCKET[r]).toBe(b.id)
  })

  it('saves the main reason first and the rest as also, in tap order, up to three', () => {
    expect(picksToMiss([])).toBeNull()
    expect(picksToMiss(['night_out'])).toEqual({ reason: 'social', detail: 'night_out' })
    expect(picksToMiss(['night_out', 'slept_badly', 'night_out', 'phone', 'forgot'])).toEqual({
      reason: 'social',
      detail: 'night_out',
      also: [
        { reason: 'body', detail: 'slept_badly' },
        { reason: 'me', detail: 'phone' },
      ],
    })
  })

  it('reads bucket misses and treats everything else as older', () => {
    expect(isBucketMiss({ reason: 'work', detail: 'worked_late' })).toBe(true)
    expect(isBucketMiss({ reason: 'body', detail: 'worked_late' })).toBe(false)
    expect(isBucketMiss({ reason: 'energy', detail: 'slept_badly' })).toBe(false)
    expect(isBucketMiss({ reason: 'low_energy' })).toBe(false)
    const m = {
      reason: 'social',
      detail: 'night_out',
      also: [
        { reason: 'body', detail: 'slept_badly' },
        { reason: 'work', detail: 'slept_badly' },
      ],
    }
    expect(missPicks(m)).toEqual([
      { bucket: 'social', reason: 'night_out' },
      { bucket: 'body', reason: 'slept_badly' },
    ])
    expect(picksLabel(missPicks(m))).toBe('Social › Night out or party + Body › Slept badly')
  })

  it('counts each miss once under its main reason, with also beside it and older apart', () => {
    const b = bucketBreakdown([
      { reason: 'work', detail: 'worked_late' },
      { reason: 'work', detail: 'worked_late' },
      { reason: 'work', detail: 'worked_late' },
      { reason: 'social', detail: 'night_out', also: [{ reason: 'body', detail: 'slept_badly' }] },
      { reason: 'social', detail: 'night_out', also: [{ reason: 'body', detail: 'slept_badly' }] },
      { reason: 'energy', detail: 'tired' },
    ])
    expect(b.total).toBe(6)
    expect(b.counted).toBe(5)
    expect(b.older).toBe(1)
    expect(b.buckets.map((x) => [x.bucket, x.count])).toEqual([
      ['work', 3],
      ['social', 2],
    ])
    expect(b.buckets.reduce((n, x) => n + x.count, 0)).toBe(b.counted)
    expect(b.buckets[1]!.reasons[0]).toEqual({
      reason: 'night_out',
      count: 2,
      also: [{ reason: 'slept_badly', count: 2 }],
    })
    expect(topBucketLabel([{ reason: 'work', detail: 'worked_late' }])).toBe('Work › worked late')
  })

  it('finds the usual main reason after two bucket misses', () => {
    expect(usualBucketReason([{ reason: 'work', detail: 'worked_late' }])).toBeNull()
    expect(
      usualBucketReason([
        { reason: 'work', detail: 'worked_late' },
        { reason: 'me', detail: 'phone' },
        { reason: 'work', detail: 'worked_late' },
      ]),
    ).toBe('worked_late')
  })
})

describe('not said', () => {
  it('counts a miss closed without a reason apart from reasons and older misses', () => {
    const b = bucketBreakdown([
      { reason: 'unsaid' },
      { reason: 'body', detail: 'slept_badly' },
      { reason: 'low_energy' },
      { reason: 'unsaid' },
    ])
    expect(b).toMatchObject({ total: 4, counted: 1, unsaid: 2, older: 1 })
    expect(b.counted + b.unsaid + b.older).toBe(b.total)
    expect(b.topReasons.map((r) => r.reason)).toEqual(['slept_badly'])
  })
})
