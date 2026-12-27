import { describe, expect, it } from 'vitest'
import {
  accountsTotal,
  cardsAndDebt,
  everyMonth,
  monthHeader,
  whereTheRestWent,
  worthKnowing,
  byId,
} from './moneyOverview'
import type { Account, Category, Transaction } from '../types'

const cat = (id: string, name: string, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  monthlyBudget: 0,
  color: '',
  createdAt: '',
  ...extra,
})
const categories: Category[] = [
  cat('com', 'Commitments', { group: 'commitments' }),
  cat('sub', 'Subscriptions'),
  cat('food', 'Food & Drinks', { monthlyBudget: 500_000 }),
  cat('shop', 'Shopping'),
  cat('pay', 'Salary', { kind: 'income' }),
]
const lookup = byId(categories)
let n = 0
const tx = (date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => {
  n += 1
  return {
    id: `t${n}`,
    date,
    amount,
    kind: 'expense',
    accountId: 'bank',
    counterpartAccountId: null,
    categoryId: null,
    note: '',
    createdAt: '',
    ...extra,
  }
}
const R = (x: number) => x * 100

describe('monthHeader', () => {
  it('nets refunds, ignores adjustments, computes saved', () => {
    const txs = [
      tx('2026-11-02', R(1000), { categoryId: 'food' }),
      tx('2026-11-03', R(200), { kind: 'refund', categoryId: 'food' }),
      tx('2026-11-04', R(999), { adjustment: true }),
      tx('2026-11-05', R(5000), { kind: 'income', categoryId: 'pay' }),
      tx('2026-10-05', R(7000)),
    ]
    expect(monthHeader(txs, lookup, 2026, 10)).toEqual({
      spent: R(800),
      earned: R(5000),
      saved: R(4200),
      savedPct: 84,
    })
  })
  it('savedPct is null with no earnings', () => {
    expect(monthHeader([tx('2026-11-02', 100)], lookup, 2026, 10).savedPct).toBeNull()
  })
})

describe('everyMonth', () => {
  const txs = [
    tx('2026-09-05', R(50000), { categoryId: 'com', labels: ['Loan EMI'] }),
    tx('2026-10-05', R(50000), { categoryId: 'com', labels: ['Loan EMI'] }),
    tx('2026-11-05', R(12000), { categoryId: 'com', labels: ['Rent'] }),
    tx('2026-10-05', R(12000), { categoryId: 'com', labels: ['Rent', 'Unnecessary'] }),
    tx('2026-09-05', R(12000), { categoryId: 'com', labels: ['Rent'] }),
    tx('2026-11-07', R(199), { categoryId: 'sub' }),
    tx('2026-11-08', R(500), { categoryId: 'food' }),
  ]
  it('builds label rows with notLogged on the last column', () => {
    const em = everyMonth(txs, categories, 2026, 10)
    expect(em.keys).toEqual(['2026-09', '2026-10', '2026-11'])
    const emi = em.rows.find((r) => r.label === 'Loan EMI')!
    expect(emi.months.map((m) => m.total)).toEqual([R(50000), R(50000), 0])
    expect(emi.months[2]!.notLogged).toBe(true)
    const rent = em.rows.find((r) => r.label === 'Rent')!
    expect(rent.months[2]!.notLogged).toBe(false)
    const subs = em.rows.find((r) => r.categoryId === 'sub')!
    expect(subs.label).toBeNull()
    expect(em.rows.some((r) => r.categoryId === 'food')).toBe(false)
    expect(em.totals[2]!.total).toBe(R(12000) + R(199))
  })
  it('falls back to the commitments group when no category is named Commitments', () => {
    const cats = [cat('bills', 'Bills', { group: 'commitments' }), cat('food', 'Food')]
    const em = everyMonth([tx('2026-11-01', 100, { categoryId: 'bills' })], cats, 2026, 10)
    expect(em.rows).toHaveLength(1)
  })
})

describe('whereTheRestWent', () => {
  it('lists other expense categories, with plans and over flags', () => {
    const txs = [
      tx('2026-11-02', R(6000), { categoryId: 'food' }),
      tx('2026-11-03', R(1000), { kind: 'refund', categoryId: 'food' }),
      tx('2026-11-04', R(3000), { categoryId: 'shop' }),
      tx('2026-11-05', R(900), { categoryId: 'com' }),
      tx('2026-11-06', R(100), { categoryId: 'shop', adjustment: true }),
      tx('2026-11-07', R(200)),
    ]
    const rows = whereTheRestWent(txs, categories, [], 2026, 10)
    expect(rows.map((r) => [r.name, r.spent, r.plan, r.over])).toEqual([
      ['Food & Drinks', R(5000), R(5000), false],
      ['Shopping', R(3000), 0, false],
      ['Untracked', R(200), 0, false],
    ])
  })
})

describe('cardsAndDebt / accountsTotal', () => {
  const acc = (
    id: string,
    type: Account['type'],
    balance: number,
    extra: Partial<Account> = {},
  ): Account => ({
    id,
    name: id,
    type,
    balance,
    openingBalance: 0,
    creditLimit: null,
    dueDayOfMonth: null,
    notes: '',
    createdAt: '',
    ...extra,
  })
  const accounts = [
    acc('cashA', 'cash', R(100)),
    acc('bank', 'bank', R(900)),
    acc('friend', 'receivable', R(500)),
    acc('hdfc', 'credit_card', R(3000), { creditLimit: R(100000), dueDayOfMonth: 5 }),
    acc('axis', 'credit_card', -R(200), { dueDayOfMonth: 20 }),
  ]
  const loan = {
    id: 'l1',
    name: 'Car',
    leftPaise: R(10000),
    asOf: '2026-10-01',
    emiPaise: R(500),
    categoryId: 'com',
    label: null,
  }
  it('reports cards, loans reduced by later EMIs, and total owed', () => {
    const r = cardsAndDebt(
      accounts,
      [tx('2026-11-01', R(500), { categoryId: 'com' })],
      { loans: [loan] },
      '2026-11-10',
    )
    expect(r.cards.find((c) => c.id === 'axis')).toMatchObject({
      inCredit: true,
      owed: -R(200),
      dueDate: '2026-11-20',
    })
    expect(r.cards.find((c) => c.id === 'hdfc')).toMatchObject({
      inCredit: false,
      dueDate: '2026-12-05',
      limit: R(100000),
    })
    expect(r.loans).toEqual([{ id: 'l1', name: 'Car', left: R(9500), emi: R(500) }])
    expect(r.totalOwed).toBe(R(3000) + R(9500))
  })
  it('accountsTotal counts only cash and bank', () => {
    const r = accountsTotal(accounts)
    expect(r.total).toBe(R(1000))
    expect(r.accounts).toHaveLength(2)
  })
})

describe('worthKnowing', () => {
  it('prioritises not-logged, then one-buy, then over plan, then untracked; max 3', () => {
    const txs = [
      tx('2026-09-05', R(50000), { categoryId: 'com', labels: ['Loan EMI'] }),
      tx('2026-10-05', R(50000), { categoryId: 'com', labels: ['Loan EMI'] }),
      tx('2026-11-02', R(38000), { categoryId: 'shop', note: 'SAMPLE TEXTILES' }),
      tx('2026-11-03', R(1000), { categoryId: 'shop' }),
      tx('2026-11-04', R(3000), { categoryId: 'food' }),
      tx('2026-11-04', R(4000), { categoryId: 'food' }),
      tx('2026-11-04', R(4403), { categoryId: 'food' }),
      tx('2026-11-05', R(22569)),
    ]
    const notes = worthKnowing(txs, categories, [], 2026, 10, '2026-11-30')
    expect(notes).toHaveLength(3)
    expect(notes[0]!.text).toBe('Loan EMI · ₹50,000 in Sep and Oct · not logged in Nov')
    expect(notes[1]!.text).toBe('Shopping was ₹39,000, mostly one buy: SAMPLE TEXTILES')
    expect(notes[2]!.text).toContain('Food & Drinks: 3 entries, ₹11,403 — 2.3× your ₹5,000 plan')
  })
  it('reports the untracked share when nothing else applies', () => {
    const txs = [tx('2026-11-02', R(2000), { categoryId: 'food' }), tx('2026-11-03', R(1000))]
    expect(worthKnowing(txs, categories, [], 2026, 10, '2026-11-30').map((n) => n.text)).toEqual([
      "₹1,000 (33%) of November's spending is untracked",
    ])
  })
})
