/**
 * Goal metric tests — progress, missing accounts, and undated goals.
 */

import { describe, expect, it } from 'vitest'
import type { Account } from '../finance/types'
import {
  daysRemaining,
  habitContributionPercent,
  milestonePercent,
  sortActiveGoals,
  targetPercent,
  targetProgress,
} from './goalMetrics'
import type { Goal } from './types'

const bank: Account = {
  id: '1',
  name: 'Salary',
  type: 'bank',
  openingBalance: 5000000,
  balance: 5000000,
  creditLimit: null,
  dueDayOfMonth: null,
  notes: '',
  createdAt: '',
}

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    name: 'Emergency fund',
    category: 'finance',
    type: 'target',
    targetValue: 10000000,
    currentValue: 1000000,
    unit: '₹',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('targetPercent', () => {
  it('caps at 100 and treats a missing target as 0', () => {
    expect(targetPercent(50, 100)).toBe(50)
    expect(targetPercent(200, 100)).toBe(100)
    expect(targetPercent(50, 0)).toBe(0)
  })
})

describe('targetProgress', () => {
  it('reads a live account balance when linked', () => {
    const row = goal({ linkedAccountId: '1', currentValue: 0 })
    expect(targetProgress(row, bank).currentValue).toBe(5000000)
    expect(targetProgress(row, bank).percent).toBe(50)
    expect(targetProgress(row, bank).accountMissing).toBe(false)
  })

  it('falls back to stored currentValue if the account was deleted', () => {
    const row = goal({ linkedAccountId: '99', currentValue: 2500000 })
    const result = targetProgress(row, undefined)
    expect(result.accountMissing).toBe(true)
    expect(result.currentValue).toBe(2500000)
    expect(result.percent).toBe(25)
  })
})

describe('milestonePercent', () => {
  it('is done / total, or 0 when there are no milestones', () => {
    expect(milestonePercent([])).toBe(0)
    expect(
      milestonePercent([
        { id: 'a', name: 'A', completed: true },
        { id: 'b', name: 'B', completed: false },
      ]),
    ).toBe(50)
  })
})

describe('daysRemaining', () => {
  it('returns null when there is no deadline', () => {
    expect(daysRemaining(undefined, new Date(2026, 7, 10))).toBeNull()
  })

  it('counts calendar days to the deadline', () => {
    expect(daysRemaining('2026-08-12', new Date(2026, 7, 10))).toBe(2)
    expect(daysRemaining('2026-08-09', new Date(2026, 7, 10))).toBe(-1)
  })
})

describe('habitContributionPercent', () => {
  it('averages linked habit rates', () => {
    expect(habitContributionPercent([])).toBe(0)
    expect(habitContributionPercent([1, 0.5])).toBe(75)
  })
})

describe('sortActiveGoals', () => {
  it('puts nearest deadlines first and undated last', () => {
    const rows = [{ deadline: undefined }, { deadline: '2026-12-01' }, { deadline: '2026-09-01' }]
    expect(sortActiveGoals(rows).map((row) => row.deadline)).toEqual([
      '2026-09-01',
      '2026-12-01',
      undefined,
    ])
  })
})
