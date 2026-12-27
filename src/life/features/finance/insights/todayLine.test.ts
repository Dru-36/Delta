import { describe, expect, it } from 'vitest'
import { todayLine } from './todayLine'
import type { Category, Transaction } from '../types'

const food: Category = {
  id: 'food',
  name: 'Food',
  monthlyBudget: 3000000,
  color: '',
  createdAt: '',
}

function tx(date: string, amount: number, kind: Transaction['kind'] = 'expense'): Transaction {
  return {
    id: `${date}-${amount}`,
    date,
    amount,
    kind,
    accountId: 'a',
    counterpartAccountId: null,
    categoryId: null,
    note: '',
    createdAt: '',
  }
}

describe('todayLine', () => {
  // November has 30 days: on the 13th, 18 days are left including today.
  it("spreads what was left before today over the days left, then takes today's spend off", () => {
    const line = todayLine({
      today: '2026-11-13',
      categories: [food],
      budgetRows: [],
      monthTransactions: [
        tx('2026-11-02', 1200000),
        tx('2026-11-13', 80000),
        tx('2026-11-13', 500000, 'income'),
      ],
    })
    expect(line.linePaise).toBe(100000)
    expect(line.spentPaise).toBe(80000)
    expect(line.leftPaise).toBe(20000)
    expect(line.overPaise).toBe(0)
    expect(line.usedPct).toBe(80)
  })

  it('uses the planned line when the day was planned', () => {
    const line = todayLine({
      today: '2026-11-13',
      categories: [food],
      budgetRows: [],
      monthTransactions: [tx('2026-11-13', 30000)],
      plannedLinePaise: 24000,
    })
    expect(line.leftPaise).toBe(0)
    expect(line.overPaise).toBe(6000)
    expect(line.usedPct).toBe(100)
  })

  it('has a zero line with no budgets', () => {
    const line = todayLine({
      today: '2026-11-13',
      categories: [],
      budgetRows: [],
      monthTransactions: [],
    })
    expect(line).toMatchObject({ linePaise: 0, leftPaise: 0, usedPct: 0 })
  })
})

describe('todayLine: new rules', () => {
  it('nets money back off spend and leaves commitments and balance fixes out', () => {
    const rent: Category = {
      id: 'rent',
      name: 'Rent',
      monthlyBudget: 9000000,
      color: '',
      createdAt: '',
      group: 'commitments',
    }
    const row = (extra: Partial<Transaction>) => ({ ...tx('2026-11-13', 0), ...extra })
    const line = todayLine({
      today: '2026-11-13',
      categories: [food, rent],
      budgetRows: [],
      monthTransactions: [
        row({ amount: 100000 }),
        row({ amount: 30000, kind: 'refund' }),
        row({ amount: 800000, categoryId: 'rent' }),
        row({ amount: 50000, adjustment: true }),
      ],
    })
    expect(line.spentPaise).toBe(70000)
  })
})
