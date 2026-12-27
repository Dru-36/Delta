import { describe, expect, it } from 'vitest'
import { missingWhy, needsWhy, whyBreakdown } from './spendWhy'
import type { Transaction } from './types'

const tx = (p: Partial<Transaction>): Transaction => ({
  date: '2026-12-06',
  amount: 10000,
  kind: 'expense',
  accountId: 'a',
  counterpartAccountId: null,
  categoryId: 'c',
  note: '',
  createdAt: '',
  ...p,
})

describe('spend why', () => {
  it('needs a why only on spends that are not balance fixes', () => {
    expect(needsWhy(tx({}))).toBe(true)
    expect(needsWhy(tx({ adjustment: true }))).toBe(false)
    expect(needsWhy(tx({ kind: 'income' }))).toBe(false)
    expect(missingWhy(tx({}))).toBe(true)
    expect(missingWhy(tx({ why: 'social' }))).toBe(false)
    expect(missingWhy(tx({ kind: 'transfer' }))).toBe(false)
  })

  it('breaks spend down by why, label and people, with no-why and avoidable apart', () => {
    const b = whyBreakdown([
      tx({
        amount: 300000,
        why: 'social',
        labels: ['Bars & pubs', 'Unnecessary'],
        withWhom: 'friends',
        date: '2026-12-06',
      }),
      tx({
        amount: 100000,
        why: 'social',
        labels: ['Dinner out'],
        withWhom: 'friends',
        date: '2026-12-07',
      }),
      tx({ amount: 50000, why: 'convenience', labels: ['Ordered in'], withWhom: 'alone' }),
      tx({ amount: 40000, labels: ['Eating out', 'Unnecessary'] }),
      tx({ amount: 999999, kind: 'income', why: 'social' }),
      tx({ amount: 777777, adjustment: true }),
    ])
    expect(b.totalPaise).toBe(490000)
    expect(b.whys.map((w) => [w.why, w.paise, w.count])).toEqual([
      ['social', 400000, 2],
      ['convenience', 50000, 1],
    ])
    expect(b.whys[0]!.avoidablePaise).toBe(300000)
    expect(b.whys[0]!.labels[0]).toEqual({ label: 'Bars & pubs', paise: 300000, count: 1 })
    expect(b.whys[0]!.withWhom).toEqual([{ withWhom: 'friends', paise: 400000, count: 2, days: 2 }])
    expect(b.noWhy).toEqual({ paise: 40000, count: 1 })
    expect(b.avoidable).toEqual({ paise: 340000, count: 2 })
    expect(b.withWhom.map((w) => w.withWhom)).toEqual(['friends', 'alone'])
  })
})
