import { describe, expect, it } from 'vitest'
import { savingsRate, spendByCategory, summarizeMonth } from './insightService'
import type { Account, Category, Transaction } from '../types'

const categories: Category[] = [
  { id: 'food', name: 'Food', monthlyBudget: 500000, color: '#111', createdAt: '' },
  {
    id: 'inv',
    name: 'Investments',
    monthlyBudget: 1000000,
    color: '#222',
    createdAt: '',
    group: 'commitments',
  },
  { id: 'pay', name: 'Salary', monthlyBudget: 0, color: '#333', createdAt: '', kind: 'income' },
  {
    id: 'reimb',
    name: 'Reimbursements',
    monthlyBudget: 0,
    color: '#444',
    createdAt: '',
    kind: 'income',
    earnings: false,
  },
]
let n = 0
const tx = (
  kind: Transaction['kind'],
  amount: number,
  categoryId: string | null,
  extra: Partial<Transaction> = {},
): Transaction => {
  n += 1
  return {
    id: `t${n}`,
    date: '2026-11-05',
    amount,
    kind,
    accountId: 'a',
    counterpartAccountId: null,
    categoryId,
    note: '',
    createdAt: '',
    ...extra,
  }
}
const accounts = new Map<string, Account>()
const today = new Date(2026, 10, 30)

describe('summarizeMonth', () => {
  const txs = [
    tx('expense', 200000, 'food'),
    tx('refund', 50000, 'food'),
    tx('expense', 300000, 'inv'),
    tx('expense', 99900, 'food', { adjustment: true }),
    tx('income', 9000000, 'pay'),
    tx('income', 40000, 'reimb'),
    tx('income', 777, 'pay', { adjustment: true }),
    tx('transfer', 123, null, { counterpartAccountId: 'b' }),
  ]
  const s = summarizeMonth(txs, accounts, categories, 2026, 10, [], today)

  it('spent = expenses minus money back, no balance fixes', () => {
    expect(s.totalExpense).toBe(450000)
  })
  it('income is earnings only; reimbursements are separate', () => {
    expect(s.totalIncome).toBe(9000000)
    expect(s.nonEarningsIncome).toBe(40000)
  })
  it('plans skip income and the line budget skips commitments', () => {
    expect(s.totalBudget).toBe(1500000)
    expect(s.lineBudget).toBe(500000)
    expect(s.setAside).toBe(300000)
  })
  it('savings rate counts set-aside money as kept', () => {
    expect(savingsRate(s.totalIncome, s.totalExpense, s.setAside)).toBeCloseTo(
      ((9000000 - 450000 + 300000) / 9000000) * 100,
    )
    expect(savingsRate(0, 100, 0)).toBeNull()
  })
  it('spendByCategory nets refunds and skips income categories', () => {
    const slices = spendByCategory(txs, categories, 2026, 10, [])
    expect(slices.map((x) => x.categoryId)).toEqual(['inv', 'food'])
    expect(slices.find((x) => x.categoryId === 'food')?.spent).toBe(150000)
  })
})
