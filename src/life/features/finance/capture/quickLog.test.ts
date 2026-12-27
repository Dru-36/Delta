import { describe, expect, it } from 'vitest'
import { parseQuickEntry } from './quickLog'
import type { Account, Category, Transaction } from '../types'

const account = (id: string, name: string, type: Account['type']): Account => ({
  id,
  name,
  type,
  openingBalance: 0,
  balance: 0,
  creditLimit: null,
  dueDayOfMonth: null,
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
})
const accounts = [
  account('cash', 'Wallet cash', 'cash'),
  account('axis', 'Axis - Salary Account', 'bank'),
  account('icici', 'ICICI - Alternate', 'bank'),
  account('icici-card', 'ICICI Black', 'credit_card'),
]
const category = (id: string, name: string): Category => ({
  id,
  name,
  monthlyBudget: 0,
  color: 'x',
  createdAt: 'x',
})
const categories = [
  category('food', 'Food & dining'),
  category('travel', 'Travel'),
  category('groceries', 'Groceries'),
]
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't',
  date: '2026-11-01',
  amount: 2000,
  kind: 'expense',
  accountId: 'cash',
  counterpartAccountId: null,
  categoryId: 'food',
  note: 'Chai',
  createdAt: '2026-11-01T16:00:00.000Z',
  ...over,
})

describe('parseQuickEntry', () => {
  it('reads amount, account and note from one line', () => {
    expect(parseQuickEntry('240 lunch cash', accounts, categories)).toEqual({
      amount: 24000,
      note: 'Lunch',
      accountId: 'cash',
      categoryId: null,
    })
  })

  it("picks a category named in the line, and a card over a bank when 'card' is said", () => {
    expect(parseQuickEntry('₹1,200 travel cab icici card', accounts, categories)).toEqual({
      amount: 120000,
      note: 'Cab',
      accountId: 'icici-card',
      categoryId: 'travel',
    })
    expect(parseQuickEntry('500 groceries icici', accounts, categories).accountId).toBe('icici')
  })

  it('files the note where it was last filed when no category is named', () => {
    const history = [tx({ note: 'Lunch', categoryId: 'food' })]
    expect(parseQuickEntry('240 lunch', accounts, categories, history).categoryId).toBe('food')
  })

  it('leaves the amount empty when the line has no number', () => {
    expect(parseQuickEntry('chai cash', accounts, categories).amount).toBeNull()
  })

  it("'card' or 'upi' alone is the one used last, else the first of its kind", () => {
    expect(parseQuickEntry('400 petrol card', accounts, categories)).toMatchObject({
      accountId: 'icici-card',
      note: 'Petrol',
    })
    const used = [tx({ accountId: 'icici', date: '2026-11-05' })]
    expect(parseQuickEntry('90 tea upi', accounts, categories, used)).toMatchObject({
      accountId: 'icici',
      note: 'Tea',
    })
  })

  it('a word picks the category it names whole or starts, before one that only contains it', () => {
    const more = [category('healthy', 'Healthy food & supplements'), ...categories]
    expect(parseQuickEntry('90 food', accounts, more).categoryId).toBe('food')
  })
})
