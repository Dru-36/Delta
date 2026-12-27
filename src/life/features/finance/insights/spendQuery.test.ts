import { describe, expect, it } from 'vitest'
import { periodRange, previousWindow, spendQuery } from './spendQuery'
import type { Account, Category, Transaction } from '../types'

const accounts: Account[] = [
  {
    id: 'bank',
    name: 'HDFC Bank',
    type: 'bank',
    openingBalance: 0,
    balance: 0,
    creditLimit: null,
    dueDayOfMonth: null,
    notes: '',
    createdAt: '',
  },
  {
    id: 'friend',
    name: 'Ravi',
    type: 'receivable',
    openingBalance: 0,
    balance: 0,
    creditLimit: null,
    dueDayOfMonth: null,
    notes: '',
    createdAt: '',
  },
]
const categories: Category[] = [
  { id: 'food', name: 'Food', monthlyBudget: 0, color: '', createdAt: '', group: 'lifestyle' },
  { id: 'rent', name: 'Rent', monthlyBudget: 0, color: '', createdAt: '', group: 'commitments' },
  { id: 'pay', name: 'Salary', monthlyBudget: 0, color: '', createdAt: '', kind: 'income' },
]
let n = 0
function tx(
  date: string,
  amount: number,
  kind: Transaction['kind'],
  extra: Partial<Transaction> = {},
): Transaction {
  n += 1
  return {
    id: `t${n}`,
    date,
    amount,
    kind,
    accountId: 'bank',
    counterpartAccountId: null,
    categoryId: null,
    note: '',
    createdAt: `${date}T00:00:${String(n % 60).padStart(2, '0')}`,
    ...extra,
  }
}
const TODAY = '2026-11-30'
const q = (all: Transaction[], filter: Partial<Parameters<typeof spendQuery>[3]> = {}) =>
  spendQuery(all, categories, accounts, { from: '2026-11-01', to: '2026-11-30', ...filter }, TODAY)

describe('spendQuery', () => {
  const all = [
    tx('2026-11-02', 1000, 'expense', {
      categoryId: 'food',
      note: 'Swiggy dinner',
      labels: ['Goa Trip'],
    }),
    tx('2026-11-03', 400, 'refund', { categoryId: 'food', note: 'Friend share' }),
    tx('2026-11-05', 5000, 'expense', { categoryId: 'rent' }),
    tx('2026-11-06', 9000, 'income', { categoryId: 'pay' }),
    tx('2026-11-07', 700, 'transfer', { counterpartAccountId: 'friend' }),
    tx('2026-11-08', 250, 'expense', { adjustment: true }),
    tx('2026-10-20', 2000, 'expense', { categoryId: 'food' }),
    tx('2026-10-25', 300, 'expense'),
  ]

  it("label filter matches any of an entry's labels, including the Unnecessary marker", () => {
    const rows = [
      tx('2026-11-02', 100, 'expense', { categoryId: 'food', labels: ['Swiggy', 'Unnecessary'] }),
      tx('2026-11-03', 200, 'expense', { categoryId: 'food', labels: ['Swiggy'] }),
      tx('2026-11-04', 400, 'expense', { categoryId: 'food', labels: ['unnecessary'] }),
      tx('2026-11-05', 800, 'expense', { categoryId: 'food' }),
    ]
    expect(q(rows, { labels: ['swiggy'] }).total).toBe(300)
    expect(q(rows, { labels: ['Unnecessary'] }).total).toBe(500)
    expect(q(rows, { labels: ['Unnecessary', 'Swiggy'] }).count).toBe(3)
  })

  it('defaults to spent: expenses minus money back, no adjustments', () => {
    const r = q(all)
    expect(r.total).toBe(1000 - 400 + 5000)
    expect(r.count).toBe(3)
    expect(r.entries[0]!.date).toBe('2026-11-05')
  })

  it('totals received and moved, and mixes kinds', () => {
    expect(q(all, { kinds: ['received'] }).total).toBe(9000)
    expect(q(all, { kinds: ['moved'] }).total).toBe(700)
    expect(q(all, { kinds: ['spent', 'received'] }).total).toBe(5600 + 9000)
  })

  it('filters by category (null = uncategorized), group, labels, accounts, text', () => {
    expect(q(all, { categoryIds: ['food'] }).total).toBe(600)
    expect(q(all, { categoryIds: [null], includeAdjustments: false }).count).toBe(0)
    expect(q(all, { groups: ['commitments'] }).total).toBe(5000)
    expect(q(all, { labels: ['goa TRIP'] }).count).toBe(1)
    expect(q(all, { kinds: ['moved'], accountIds: ['friend'] }).count).toBe(1)
    expect(q(all, { text: 'swiggy' }).count).toBe(1)
    expect(q(all, { text: 'RENT' }).total).toBe(5000)
    expect(q(all, { text: 'hdfc' }).count).toBe(3)
  })

  it('includes adjustments only when asked', () => {
    expect(q(all, { includeAdjustments: true }).count).toBe(4)
    expect(q(all, { includeAdjustments: true }).total).toBe(5600 + 250)
  })

  it('compares a calendar month with the month before', () => {
    const r = q(all)
    expect(r.previous).toMatchObject({
      from: '2026-10-01',
      to: '2026-10-31',
      total: 2300,
      count: 2,
    })
  })

  it('zero-fills every month touched', () => {
    const r = q(all, { from: '2026-08-15', to: '2026-11-30' })
    expect(r.months.map((m) => m.key)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11'])
    expect(r.months.map((m) => m.total)).toEqual([0, 0, 2300, 5600])
  })

  it('splits by category, largest first', () => {
    const r = q(all)
    expect(r.byCategory).toEqual([
      { categoryId: 'rent', total: 5000, count: 1 },
      { categoryId: 'food', total: 600, count: 2 },
    ])
  })

  it('finds gaps of 7+ days with nothing of any kind, capped at today', () => {
    const r = q(all)
    // entries on 2,3,5,6,7,8: then 9..30 is empty (22 days); only today-capped.
    expect(r.gaps).toEqual([{ from: '2026-11-09', to: '2026-11-30', days: 22 }])
    expect(q(all, { kinds: ['received'] }).gaps).toEqual(r.gaps) // other kinds still count as activity
    expect(
      spendQuery(all, categories, accounts, { from: '2026-11-01', to: '2026-12-31' }, '2026-11-15')
        .gaps,
    ).toEqual([{ from: '2026-11-09', to: '2026-11-15', days: 7 }])
  })
})

describe('periodRange', () => {
  it('presets', () => {
    expect(periodRange('this_month', '2026-11-30')).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(periodRange('last_month', '2026-03-10')).toMatchObject({
      from: '2026-02-01',
      to: '2026-02-28',
    })
    expect(periodRange('last_60', '2026-11-30')).toMatchObject({
      from: '2026-10-02',
      to: '2026-11-30',
    })
    expect(periodRange('last_90', '2026-11-30')).toMatchObject({
      from: '2026-09-02',
      to: '2026-11-30',
    })
    expect(periodRange('three_months', '2026-11-30')).toMatchObject({
      from: '2026-09-01',
      to: '2026-11-30',
    })
    expect(periodRange('three_months', '2026-01-15').from).toBe('2025-11-01')
  })
})

describe('previousWindow', () => {
  it('compares a calendar month with the month before', () => {
    expect(previousWindow('2026-10-01', '2026-10-31')).toEqual({
      prevFrom: '2026-09-01',
      prevTo: '2026-09-30',
    })
    expect(previousWindow('2026-03-01', '2026-03-31')).toEqual({
      prevFrom: '2026-02-01',
      prevTo: '2026-02-28',
    })
  })
  it('compares this month so far with the same days of last month', () => {
    expect(previousWindow('2026-11-01', '2026-11-12')).toEqual({
      prevFrom: '2026-10-01',
      prevTo: '2026-10-12',
    })
  })
  it('compares three months with the three before', () => {
    expect(previousWindow('2026-09-01', '2026-11-30')).toEqual({
      prevFrom: '2026-06-01',
      prevTo: '2026-08-31',
    })
  })
  it('compares a rolling window with the same number of days before it', () => {
    expect(previousWindow('2026-10-02', '2026-11-30')).toEqual({
      prevFrom: '2026-08-03',
      prevTo: '2026-10-01',
    })
  })
})
