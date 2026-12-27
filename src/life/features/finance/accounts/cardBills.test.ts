import { describe, expect, it } from 'vitest'
import { cardCycle, checkBill, dueDateFor, lastStatementDate } from './cardBills'
import type { Account, Transaction } from '../types'

const card: Account = {
  id: 'card',
  name: 'SBI RM',
  type: 'credit_card',
  openingBalance: 0,
  balance: 0,
  creditLimit: 200_000_00,
  dueDayOfMonth: 5,
  statementDayOfMonth: 15,
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
}

let n = 0
const tx = (
  date: string,
  kind: Transaction['kind'],
  rupees: number,
  over: Partial<Transaction> = {},
): Transaction => ({
  id: `t${++n}`,
  date,
  amount: rupees * 100,
  kind,
  accountId: kind === 'payment' ? 'bank' : 'card',
  counterpartAccountId: kind === 'payment' ? 'card' : null,
  categoryId: null,
  note: '',
  createdAt: `${date}T10:00:00.000Z`,
  ...over,
})

describe('statement and due dates', () => {
  it('finds the last statement day on or before today', () => {
    expect(lastStatementDate(15, '2026-11-20')).toBe('2026-11-15')
    expect(lastStatementDate(15, '2026-11-15')).toBe('2026-11-15')
    expect(lastStatementDate(15, '2026-11-10')).toBe('2026-10-15')
    expect(lastStatementDate(15, '2026-01-03')).toBe('2025-12-15')
  })

  it("clamps a statement day past the month's end", () => {
    expect(lastStatementDate(31, '2026-03-01')).toBe('2026-02-28')
  })

  it('puts the due date after the statement', () => {
    expect(dueDateFor('2026-11-15', 5)).toBe('2026-12-05')
    expect(dueDateFor('2026-11-02', 22)).toBe('2026-11-22')
    expect(dueDateFor('2026-11-15', null)).toBeNull()
  })
})

describe('cardCycle', () => {
  const history = [
    tx('2026-10-20', 'expense', 8_000),
    tx('2026-11-02', 'expense', 12_500),
    tx('2026-11-10', 'income', 500), // refund
    tx('2026-11-18', 'expense', 3_000), // after the statement: next bill
  ]

  it('builds the bill from spending in the cycle, and keeps later spending unbilled', () => {
    const cycle = cardCycle(card, history, '2026-11-20')!
    expect(cycle.lastBill).toMatchObject({
      statementDate: '2026-11-15',
      periodStart: '2026-10-16',
      dueDate: '2026-12-05',
      amount: 20_000_00,
      spent: 20_000_00,
      paid: 0,
      remaining: 20_000_00,
      status: 'due',
    })
    expect(cycle.unbilled).toBe(3_000_00)
    expect(cycle.outstanding).toBe(23_000_00)
    expect(cycle.nextStatementDate).toBe('2026-12-15')
  })

  it('marks the bill paid when payments after the statement cover it', () => {
    const cycle = cardCycle(card, [...history, tx('2026-11-25', 'payment', 20_000)], '2026-11-26')!
    expect(cycle.lastBill).toMatchObject({ paid: 20_000_00, remaining: 0, status: 'paid' })
    expect(cycle.outstanding).toBe(3_000_00)
  })

  it('carries an unpaid part of the previous bill into the next one', () => {
    const rows = [
      tx('2026-10-01', 'expense', 10_000),
      tx('2026-10-20', 'payment', 6_000), // paid part of the Oct 15 bill
      tx('2026-11-01', 'expense', 2_000),
    ]
    const cycle = cardCycle(card, rows, '2026-11-20')!
    expect(cycle.lastBill.amount).toBe(6_000_00) // 4,000 left over + 2,000 new
    expect(cycle.lastBill.spent).toBe(2_000_00)
  })

  it('says overdue after the due date, and nothing for an empty bill', () => {
    expect(cardCycle(card, history, '2026-12-07')!.lastBill.status).toBe('overdue')
    expect(cardCycle(card, [], '2026-11-20')!.lastBill.status).toBe('nothing')
  })

  it('includes what was already owed when the card was added', () => {
    const cycle = cardCycle({ ...card, openingBalance: 1_000_00 }, history, '2026-11-20')!
    expect(cycle.lastBill.amount).toBe(21_000_00)
  })

  it('needs a statement day', () => {
    expect(cardCycle({ ...card, statementDayOfMonth: null }, history, '2026-11-20')).toBeNull()
  })
})

describe('checkBill', () => {
  const bill = cardCycle(card, [tx('2026-11-02', 'expense', 18_400)], '2026-11-20')!.lastBill
  const statement = (receivedOn: string, rupees: number) => ({
    receivedOn,
    statement: {
      bank: 'sbi' as const,
      last4: '4321',
      totalDue: rupees * 100,
      minimumDue: null,
      dueDate: null,
    },
  })

  it("shows how far Arc's bill is from the bank's", () => {
    expect(checkBill(bill, [statement('2026-11-16', 20_000)])).toEqual({
      bankAmount: 20_000_00,
      difference: -1_600_00,
    })
  })

  it('ignores statements for another cycle', () => {
    expect(
      checkBill(bill, [statement('2026-10-16', 9_000), statement('2026-12-16', 9_000)]),
    ).toBeNull()
  })
})
