import { describe, expect, it } from 'vitest'
import { matchesAvoidableFilter } from './avoidableFilter'
import { parseActivityFilter, serializeActivityFilter } from './activityFilter'
import { spendQuery } from '../insights/spendQuery'
import type { Transaction } from '../types'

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

describe('Avoidable filter', () => {
  const avoidable = tx({ labels: ['Bars', 'Unnecessary'] })
  const plain = tx({})

  it('passes everything when off, only Avoidable entries when on', () => {
    expect(matchesAvoidableFilter(plain, { avoidable: false })).toBe(true)
    expect(matchesAvoidableFilter(avoidable, { avoidable: true })).toBe(true)
    expect(matchesAvoidableFilter(plain, { avoidable: true })).toBe(false)
  })
  it('round-trips through the URL, and old why / with params are ignored', () => {
    const f = parseActivityFilter('avoid=1&acct=x', '2026-12-10')
    expect(f).toMatchObject({ avoidable: true, accountId: 'x' })
    expect(serializeActivityFilter(f)).toBe('acct=x&avoid=1')
    const old = parseActivityFilter('why=treat&with=colleagues', '2026-12-10')
    expect(old).toMatchObject({ avoidable: false })
    expect(serializeActivityFilter(old)).toBe('')
  })
  it('search ignores why and with-whom, and extra narrows the totals', () => {
    const rows = [
      tx({ id: '1', why: 'impulse', note: 'x' }),
      tx({ id: '2', withWhom: 'colleagues', note: 'y', labels: ['Unnecessary'] }),
    ]
    const run = (text: string) =>
      spendQuery(
        rows,
        [],
        [],
        { from: '2026-12-01', to: '2026-12-31', text },
        '2026-12-31',
      ).entries.map((e) => e.id)
    expect(run('impuls')).toEqual([])
    expect(run('colleag')).toEqual([])
    const only = spendQuery(
      rows,
      [],
      [],
      {
        from: '2026-12-01',
        to: '2026-12-31',
        extra: (t) => matchesAvoidableFilter(t, { avoidable: true }),
      },
      '2026-12-31',
    )
    expect(only.count).toBe(1)
  })
})
