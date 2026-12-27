import { describe, expect, it } from 'vitest'
import { loanLeft } from './loans'
import type { Loan, Transaction } from './types'

const loan: Loan = {
  id: 'l1',
  name: 'Car loan',
  leftPaise: 1_000_000,
  asOf: '2026-10-15',
  emiPaise: 50_000,
  categoryId: 'c',
  label: 'Car',
}
const tx = (date: string, amount: number, extra: Partial<Transaction> = {}) =>
  ({ date, amount, kind: 'expense', categoryId: 'c', labels: ['car'], ...extra }) as Transaction

describe('loanLeft', () => {
  it('is reduced by later EMIs only', () => {
    expect(
      loanLeft(loan, [
        tx('2026-10-15', 50_000),
        tx('2026-10-16', 50_000),
        tx('2026-11-16', 50_000),
      ]),
    ).toBe(900_000)
  })
  it('ignores adjustments, other categories, other labels and non-expenses', () => {
    expect(
      loanLeft(loan, [
        tx('2026-11-01', 1, { adjustment: true }),
        tx('2026-11-01', 1, { categoryId: 'x' }),
        tx('2026-11-01', 1, { labels: ['Bike'] }),
        tx('2026-11-01', 1, { kind: 'refund' }),
      ]),
    ).toBe(1_000_000)
  })
  it('counts the whole category when no label is set, and never goes below 0', () => {
    const noLabel = { ...loan, label: null }
    expect(loanLeft(noLabel, [tx('2026-11-01', 400_000, { labels: undefined })])).toBe(600_000)
    expect(loanLeft(noLabel, [tx('2026-11-01', 5_000_000)])).toBe(0)
  })
})
