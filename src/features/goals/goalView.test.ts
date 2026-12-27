import { describe, expect, it } from 'vitest'
import type { Goal, GoalProgress } from '../../life/features/goals/types'
import type { GoalWithProgress } from '../../life/services/goals'
import { amount, goalCardView, todayGoalsView } from './goalView'

const base: Goal = {
  id: 'g',
  name: 'Read 12 books',
  category: 'learning',
  type: 'target',
  targetValue: 12,
  unit: 'books',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  deadline: '2026-01-21',
}
const item = (goal: Partial<Goal>, progress: Partial<GoalProgress>): GoalWithProgress => ({
  goal: { ...base, ...goal },
  progress: { percent: 0, currentValue: 0, targetValue: 12, accountMissing: false, ...progress },
  isDebt: false,
  habitCount: 0,
})

describe('goal card view', () => {
  it('names how far behind in the goal unit', () => {
    const v = goalCardView(item({}, { percent: 25, currentValue: 3 }), '2026-01-11')
    expect(v.status).toBe('behind')
    expect(v.label).toBe('Behind · 3 books')
    expect(v.expected).toBe(50)
  })
  it('says On pace and Ahead', () => {
    expect(goalCardView(item({}, { percent: 50 }), '2026-01-11').label).toBe('On pace')
    expect(goalCardView(item({}, { percent: 90 }), '2026-01-11').label).toBe('Ahead')
  })
  it('has no label without a deadline', () => {
    const v = goalCardView(item({ deadline: undefined }, { percent: 10 }), '2026-01-11')
    expect(v.label).toBe('')
    expect(v.expected).toBeNull()
  })
  it('formats rupees from paise', () => {
    expect(amount(1000000, '₹')).toContain('10,000')
    expect(amount(72.54, 'kg')).toBe('72.5 kg')
  })
})

describe('today goals card', () => {
  const today = '2026-01-11'
  it('hides with no active goals', () => {
    expect(todayGoalsView([], today)).toBeNull()
    expect(todayGoalsView([item({ status: 'completed' }, {})], today)).toBeNull()
  })
  it('lists only behind goals and counts the rest', () => {
    const goals = [
      item({ id: 'a' }, { percent: 10 }),
      item({ id: 'b' }, { percent: 50 }),
      item({ id: 'c' }, { percent: 80 }),
    ]
    const v = todayGoalsView(goals, today)
    expect(v?.behind.map((c) => c.id)).toEqual(['a'])
    expect(v?.restLine).toBe('The other 2 are on pace or ahead.')
    expect(v?.total).toBe(3)
  })
  it('says all are fine when none are behind', () => {
    const v = todayGoalsView([item({}, { percent: 50 }), item({ id: 'x' }, { percent: 50 })], today)
    expect(v?.behind).toHaveLength(0)
    expect(v?.restLine).toBe('All 2 are on pace or ahead.')
  })
})
