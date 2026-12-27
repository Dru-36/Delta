import { describe, expect, it } from 'vitest'
import type { Category, Transaction } from '../types'
import {
  apartCategories,
  categoryByWords,
  findCategory,
  looseEntries,
  pickerCategories,
  sortPayment,
} from './sorter'

const cat = (name: string, over: Partial<Category> = {}): Category => ({
  id: name,
  name,
  monthlyBudget: 0,
  color: 'x',
  createdAt: 'x',
  ...over,
})
const NEW = [
  'Trips',
  'Shopping',
  'Fun',
  'Health & self-care',
  'Family',
  'Subscriptions',
  'House bills',
  'Transport',
  'Alcohol',
  'Healthy food & supplements',
  'Groceries',
  'Food',
].map((n) => cat(n))
const OLD = [
  'Food',
  'Groceries & supplies',
  'Alcohol',
  'Transport',
  'House bills',
  'Subscriptions & memberships',
  'Self-care',
  'Entertainment',
  'Hobbies & sports',
  'Clothes & shoes',
  'Gadgets',
  'Gifts & occasions',
].map((n) => cat(n))
const REST = [
  cat('Loan EMI', { apart: true }),
  cat('Investments'),
  cat('Not logged'),
  cat('Salary', { kind: 'income' }),
]
let n = 0
const tx = (note: string, categoryId: string | null, over: Partial<Transaction> = {}) =>
  ({
    id: `t${++n}`,
    date: '2026-11-01',
    amount: 20_000,
    kind: 'expense',
    accountId: 'a',
    counterpartAccountId: null,
    categoryId,
    note,
    createdAt: `2026-11-01T10:00:${String(n % 60).padStart(2, '0')}.000Z`,
    ...over,
  }) as Transaction

describe('the categories offered', () => {
  it('are the twelve in order, then the owner’s own; never apart, untracked or income', () => {
    expect(pickerCategories([...REST, cat('Pets'), ...NEW]).map((c) => c.name)).toEqual([
      'Food',
      'Groceries',
      'Healthy food & supplements',
      'Alcohol',
      'Transport',
      'House bills',
      'Subscriptions',
      'Family',
      'Health & self-care',
      'Fun',
      'Shopping',
      'Trips',
      'Pets',
    ])
    expect(apartCategories([...REST, ...NEW]).map((c) => c.name)).toEqual([
      'Loan EMI',
      'Investments',
    ])
  })

  it('finds a category by its new or its older name', () => {
    expect(findCategory('Self-care', NEW)?.name).toBe('Health & self-care')
    expect(findCategory('Groceries', OLD)?.name).toBe('Groceries & supplies')
    expect(findCategory('Shopping', OLD, 'Gadgets')?.name).toBe('Gadgets')
    expect(findCategory('Shopping', NEW, 'Gadgets')?.name).toBe('Shopping')
    expect(findCategory('Pets', NEW)).toBeUndefined()
  })
})

describe('everyday words', () => {
  it.each([
    ['Indian petrol pump', 'Transport', 'Transport'],
    ['Swiggy Instamart', 'Groceries', 'Groceries & supplies'],
    ['Swiggy', 'Food', 'Food'],
    ['City Pharmacy', 'Health & self-care', 'Self-care'],
    ['Whey protein', 'Healthy food & supplements', 'Self-care'],
    ['Movie night', 'Fun', 'Entertainment'],
    ['Badminton', 'Fun', 'Hobbies & sports'],
    ['Zara', 'Shopping', 'Clothes & shoes'],
    ['Restaurants of India', 'Food', 'Food'],
  ])('%s goes to %s', (text, now, before) => {
    expect(categoryByWords(text, NEW)?.name).toBe(now)
    expect(categoryByWords(text, OLD)?.name).toBe(before)
  })
  it('a word inside another word does not count', () => {
    expect(categoryByWords('Barbara Rentala', NEW)).toBeUndefined()
  })
})

describe('sortPayment', () => {
  it('files a place where it was last filed, even against the everyday words', () => {
    expect(sortPayment('Blue Door', 100, [tx('Blue Door', 'Alcohol')], NEW).sure).toBe('Alcohol')
    expect(sortPayment('Corner Cafe', 100, [tx('Corner Cafe', 'Family')], NEW).sure).toBe('Family')
  })
  it('a longer name of the same place counts; a short shared start does not', () => {
    const history = [tx('Blue Door', 'Alcohol')]
    expect(sortPayment('BLUE DOOR PRIVATE LTD', 100, history, NEW).sure).toBe('Alcohol')
    expect(sortPayment('Bluebird', 100, history, NEW).sure).toBeNull()
    expect(sortPayment('Ravi Stores', 100, [tx('Ravi', 'Family')], NEW).sure).toBeNull()
  })
  it('asks when the last few there went to different categories, offering those first', () => {
    const history = [
      tx('Blue Door', 'Alcohol', { date: '2026-10-01' }),
      tx('Blue Door', 'Food', { date: '2026-10-02' }),
    ]
    const sorted = sortPayment('Blue Door', 20_000, history, NEW)
    expect(sorted.sure).toBeNull()
    expect(sorted.likely.slice(0, 2)).toEqual(['Food', 'Alcohol'])
  })
  it('only the last three count, so a change of mind is learned', () => {
    const history = [
      tx('Blue Door', 'Food', { date: '2026-09-01' }),
      ...['02', '03', '04'].map((d) => tx('Blue Door', 'Alcohol', { date: `2026-10-${d}` })),
    ]
    expect(sortPayment('Blue Door', 100, history, NEW).sure).toBe('Alcohol')
  })
  it('an unknown name asks, with three likely categories by size of payment', () => {
    const history = [
      ...Array.from({ length: 4 }, () => tx('Tea', 'Food', { amount: 5_000 })),
      ...Array.from({ length: 4 }, () => tx('Fuel', 'Transport', { amount: 40_000 })),
    ]
    const small = sortPayment('RAVI K', 6_000, history, NEW)
    expect(small.sure).toBeNull()
    expect(small.likely).toHaveLength(3)
    expect(small.likely[0]).toBe('Food')
    expect(sortPayment('RAVI K', 45_000, history, NEW).likely[0]).toBe('Transport')
  })
  it('ignores entries without a category, balance fixes and untracked money', () => {
    const history = [
      tx('Blue Door', null),
      tx('Blue Door', 'Food', { adjustment: true }),
      tx('Blue Door', 'Not logged'),
    ]
    expect(sortPayment('Blue Door', 100, history, [...NEW, ...REST]).sure).toBeNull()
  })
  it('with nothing to go on it still offers three', () => {
    expect(sortPayment('', 100, [], NEW)).toEqual({
      sure: null,
      likely: ['Food', 'Groceries', 'Healthy food & supplements'],
    })
  })
})

describe('looseEntries', () => {
  it('are payments without a category from the last two weeks', () => {
    const rows = [
      tx('a', null, { date: '2026-12-20' }),
      tx('old', null, { date: '2026-12-01' }),
      tx('filed', 'Food', { date: '2026-12-20' }),
      tx('fix', null, { date: '2026-12-20', adjustment: true }),
      tx('in', null, { date: '2026-12-20', kind: 'income' }),
    ]
    expect(looseEntries(rows, '2026-12-24').map((t) => t.note)).toEqual(['a'])
  })
})
