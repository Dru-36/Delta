/**
 * Loans
 * -----
 * A loan is "₹X left as of a date". Expense entries in the loan's category
 * (and carrying its label, if set) dated after that date pay it down. Stored
 * in settings (`loans`). `loanLeft` is pure.
 */

import { labelKey } from './labels'
import type { Loan, Transaction } from './types'

export type LoanInput = Omit<Loan, 'id'>

/** What is still owed: leftPaise minus later EMIs (expenses, not balance fixes), never below 0. */
export function loanLeft(
  loan: Loan,
  transactions: Pick<
    Transaction,
    'kind' | 'amount' | 'adjustment' | 'date' | 'categoryId' | 'labels'
  >[],
): number {
  const wanted = loan.label ? labelKey(loan.label) : null
  let paid = 0
  for (const tx of transactions) {
    if (
      tx.kind !== 'expense' ||
      tx.adjustment ||
      tx.date <= loan.asOf ||
      tx.categoryId !== loan.categoryId
    )
      continue
    if (wanted && !(tx.labels ?? []).some((label) => labelKey(label) === wanted)) continue
    paid += tx.amount
  }
  return Math.max(0, loan.leftPaise - paid)
}

// addLoan/updateLoan/removeLoan (Arc's Dexie settings writers) were dropped; rewritten against Delta's storage later.
