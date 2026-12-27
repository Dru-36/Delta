import { describe, expect, it } from 'vitest'
import type { InboxItem } from '../../life/features/finance/capture/inbox'
import type { Transaction } from '../../life/features/finance/types'
import { readLine } from './quickLine'
import { sortLists, sortSubLine, sortTitle, toSortCount, toSortLine } from './sortView'

const TODAY = '2026-12-26'
let n = 0
const tx = (over: Partial<Transaction>) =>
  ({
    id: `t${++n}`,
    date: TODAY,
    amount: 5000,
    kind: 'expense',
    accountId: 'a',
    counterpartAccountId: null,
    categoryId: 'food',
    note: 'x',
    createdAt: `2026-12-26T0${n % 10}:00:00.000Z`,
    ...over,
  }) as Transaction
const item = (over: Partial<InboxItem>) =>
  ({ parsed: {}, kind: 'expense', date: TODAY, replaces: [], ...over }) as InboxItem

describe('the sorting screen', () => {
  it('counts in words', () => {
    expect([0, 1, 3, 10, 14].map(sortTitle)).toEqual([
      'All sorted',
      'One to sort',
      'Three to sort',
      'Ten to sort',
      '14 to sort',
    ])
    expect([1, 2].map(toSortLine)).toEqual(['1 payment to sort', '2 payments to sort'])
  })
  it('splits what needs the owner from what is filed', () => {
    const items = [
      item({}),
      item({ date: '2026-12-25' }),
      item({ kind: 'payment' }),
      item({ parsed: null, kind: null }),
      item({ replaces: [tx({})] }),
    ]
    const rows = [
      tx({ captureId: 'c1' }),
      tx({}),
      tx({ categoryId: null, note: 'loose' }),
      tx({ date: '2026-12-25', captureId: 'c2' }),
      tx({ kind: 'income', captureId: 'c3' }),
      tx({ adjustment: true }),
    ]
    const lists = sortLists(items, rows, TODAY, TODAY)
    expect(lists.asking).toHaveLength(2)
    expect(lists.other).toHaveLength(3)
    expect(lists.loose.map((t) => t.note)).toEqual(['loose'])
    expect(lists.filed.map((t) => t.captureId)).toEqual(['c1'])
    expect(lists.added).toHaveLength(1)
    expect(lists.left).toBe(6)
    expect(toSortCount(items, rows, TODAY)).toBe(6)
    // Today: one asking, one loose, two filed. Yesterday's are not today's payments.
    expect(sortSubLine(lists, 'today')).toBe('4 payments today · 2 filed')
    expect(sortSubLine(sortLists([], [], TODAY, TODAY), 'today')).toBe('No payments today')
  })
})

describe('readLine', () => {
  const accounts = [
    { id: 'bank', type: 'bank' },
    { id: 'cash', type: 'cash' },
  ] as never[]
  const read =
    (accountId: string | null) => (_: string, __: unknown, cats: { name: string }[]) => ({
      amount: 1,
      note: cats.map((c) => c.name).join(),
      accountId,
      categoryId: null,
    })
  const data = {
    accounts,
    categories: [{ name: 'Food' }, { name: 'Salary', kind: 'income' }] as never[],
    transactions: [],
  }
  it('falls back to cash, then to the first account; income categories are never offered', () => {
    expect(readLine('', data, read(null))).toMatchObject({ accountId: 'cash', note: 'Food' })
    expect(readLine('', data, read('bank')).accountId).toBe('bank')
    expect(readLine('', { ...data, accounts: [accounts[0]!] }, read(null)).accountId).toBe('bank')
    expect(readLine('', { ...data, accounts: [] }, read(null)).accountId).toBeNull()
  })
})
