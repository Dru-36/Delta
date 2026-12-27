import { describe, expect, it } from 'vitest'
import { isNightSpend, nightOutDates } from './nightOut'
import type { Category, Transaction } from './types'

const tx = (date: string, categoryId: string, extra: Partial<Transaction> = {}): Transaction =>
  ({
    date,
    amount: 50000,
    kind: 'expense',
    accountId: 'a',
    counterpartAccountId: null,
    categoryId,
    note: '',
    ...extra,
  }) as Transaction
const cats = [
  { id: 'c-ent', name: 'Entertainment' },
  { id: 'c-food', name: 'Food & Drinks' },
  { id: 'c-rent', name: 'Rent' },
] as Category[]

describe('nightOutDates', () => {
  it('finds days with night spend, drinks under food included', () => {
    const out = nightOutDates(
      [
        tx('2026-12-01', 'c-ent'),
        tx('2026-12-02', 'c-food', { labels: ['Drinks'] }),
        tx('2026-12-03', 'c-food'),
        tx('2026-12-04', 'c-rent'),
        tx('2026-12-05', 'c-ent', { kind: 'refund' }),
        tx('2026-12-09', 'c-ent'),
      ],
      cats,
      '2026-12-01',
      '2026-12-08',
    )
    expect([...out]).toEqual(['2026-12-01', '2026-12-02'])
  })
  it('isNightSpend reads the category name', () => {
    expect(isNightSpend({}, 'Alcohol')).toBe(true)
    expect(isNightSpend({}, 'Groceries')).toBe(false)
    // Fun holds films and games alike.
    expect(isNightSpend({ note: 'Movie tickets' }, 'Fun')).toBe(true)
    expect(isNightSpend({ labels: ['Parties & events'] }, 'Fun')).toBe(true)
    expect(isNightSpend({ note: 'Badminton court' }, 'Fun')).toBe(false)
  })
})
