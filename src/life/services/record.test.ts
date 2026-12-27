import { beforeEach, describe, expect, it } from 'vitest'
import { listReviews, reviewWeek, saveWeekReview } from './record'
import { freshLifeDb } from './testHarness'

describe('weekly review', () => {
  beforeEach(() => {
    freshLifeDb()
  })
  it('reviews the last whole Sunday to Saturday week', () => {
    expect(reviewWeek('2026-12-16')).toEqual({
      key: '2026-12-06',
      from: '2026-12-06',
      to: '2026-12-12',
    })
    expect(reviewWeek('2026-12-13').key).toBe('2026-12-06')
  })
  it('saves one row per week and changing the choice updates it', async () => {
    await saveWeekReview('2026-12-06', 'shrink')
    await saveWeekReview('2026-12-06', 'skip')
    const rows = await listReviews()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'week', periodKey: '2026-12-06', adjustment: 'skip' })
  })
})
