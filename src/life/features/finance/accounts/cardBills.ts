/**
 * Card bills
 * ----------
 * A card's spending adds up through a billing cycle; on the statement day the
 * bank closes the cycle into a bill, due on the due day. Arc works out the
 * same bill from the ledger, so paying it can be checked against it:
 *
 *  - Bill: what was owed on the statement day (everything spent, refunded and
 *    paid up to then, plus what was owed at the start), the way a bank
 *    states it. An unpaid part of an older bill carries into it.
 *  - Paid: payments to the card after the statement day.
 *  - Unbilled: spending (less refunds) since the statement day, which goes on
 *    the next bill.
 *
 * Pure: no database. Dates are ISO (YYYY-MM-DD) strings, compared as text.
 */

import { derivedBalance } from '../ledger'
import type { Account, Transaction } from '../types'
import type { ParsedStatement } from '../capture/alertParser'

export interface CardBill {
  /** The day the bill was generated (the last day it covers). */
  statementDate: string
  /** The first day it covers (the day after the previous statement). */
  periodStart: string
  dueDate: string | null
  /** What was owed on the statement day (paise). */
  amount: number
  /** Spending less refunds within this bill's period (paise). */
  spent: number
  /** Payments to the card since the statement day (paise). */
  paid: number
  /** What is still to pay on this bill (paise, never below 0). */
  remaining: number
  status: 'nothing' | 'paid' | 'due' | 'overdue'
}

export interface CardCycle {
  lastBill: CardBill
  /** Spending less refunds since the last statement (paise). */
  unbilled: number
  nextStatementDate: string
  /** Everything owed today (paise). */
  outstanding: number
}

type Row = Pick<Transaction, 'date' | 'kind' | 'amount' | 'accountId' | 'counterpartAccountId'>

function iso(year: number, monthIndex: number, day: number): string {
  // Normalise month overflow, then clamp the day to the month's length ("31st" in February).
  const first = new Date(year, monthIndex, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`
}

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number)
  return [y!, m! - 1, d!]
}

function addDays(date: string, days: number): string {
  const [y, m, d] = parts(date)
  const next = new Date(y, m, d + days)
  return iso(next.getFullYear(), next.getMonth(), next.getDate())
}

/** The most recent statement day on or before `today`. */
export function lastStatementDate(statementDay: number, today: string): string {
  const [y, m] = parts(today)
  const thisMonth = iso(y, m, statementDay)
  return thisMonth <= today ? thisMonth : iso(y, m - 1, statementDay)
}

/** The bill's due date: the first due day after its statement. */
export function dueDateFor(statementDate: string, dueDay: number | null): string | null {
  if (!dueDay) return null
  const [y, m] = parts(statementDate)
  const sameMonth = iso(y, m, dueDay)
  return sameMonth > statementDate ? sameMonth : iso(y, m + 1, dueDay)
}

/** Spending on the card less refunds to it, for entries in (after, upTo]. */
function spendBetween(cardId: string, rows: Row[], after: string, upTo: string): number {
  let total = 0
  for (const tx of rows) {
    if (tx.accountId !== cardId || tx.date <= after || tx.date > upTo) continue
    if (tx.kind === 'expense') total += tx.amount
    else if (tx.kind === 'income' || tx.kind === 'refund') total -= tx.amount
  }
  return total
}

/**
 * The card's last bill, what is unbilled, and what is owed in all. Null for an
 * account that is not a card or has no statement day set.
 */
export function cardCycle(card: Account, transactions: Row[], today: string): CardCycle | null {
  if (card.type !== 'credit_card' || !card.statementDayOfMonth || card.id == null) return null
  const cardId = card.id
  const statementDate = lastStatementDate(card.statementDayOfMonth, today)
  const [y, m] = parts(statementDate)
  const previousStatement = iso(y, m - 1, card.statementDayOfMonth)
  const nextStatementDate = iso(y, m + 1, card.statementDayOfMonth)
  const dueDate = dueDateFor(statementDate, card.dueDayOfMonth)

  const amount = derivedBalance(
    card,
    transactions.filter((tx) => tx.date <= statementDate),
  )
  const paid = transactions
    .filter(
      (tx) =>
        tx.kind === 'payment' &&
        tx.counterpartAccountId === cardId &&
        tx.date > statementDate &&
        tx.date <= today,
    )
    .reduce((sum, tx) => sum + tx.amount, 0)
  const remaining = Math.max(0, amount - paid)
  const status: CardBill['status'] =
    amount <= 0
      ? 'nothing'
      : remaining <= 0
        ? 'paid'
        : dueDate && today > dueDate
          ? 'overdue'
          : 'due'

  return {
    lastBill: {
      statementDate,
      periodStart: addDays(previousStatement, 1),
      dueDate,
      amount,
      spent: spendBetween(cardId, transactions, previousStatement, statementDate),
      paid,
      remaining,
      status,
    },
    unbilled: spendBetween(cardId, transactions, statementDate, today),
    nextStatementDate,
    outstanding: derivedBalance(card, transactions),
  }
}

export interface BillCheck {
  /** What the bank's statement alert says the bill is (paise). */
  bankAmount: number
  /** Arc's bill minus the bank's: negative means card spending is missing from Arc. */
  difference: number
}

/** Below this, Arc and the bank agree (rounding, a few rupees of fees). */
export const BILL_TOLERANCE = 100_00

/**
 * Compares Arc's last bill with the bank's statement alert for it: the newest
 * statement that arrived on or after the statement day (within 10 days).
 */
export function checkBill(
  bill: CardBill,
  statements: { receivedOn: string; statement: ParsedStatement }[],
): BillCheck | null {
  const until = addDays(bill.statementDate, 10)
  const fit = statements
    .filter((row) => row.receivedOn >= bill.statementDate && row.receivedOn <= until)
    .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn))[0]
  if (!fit) return null
  return { bankAmount: fit.statement.totalDue, difference: bill.amount - fit.statement.totalDue }
}
