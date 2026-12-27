/**
 * Ledger math
 * -----------
 * All stored money is integer paise (₹1 = 100). Posting rules live here so
 * screens never invent their own plus/minus logic — and tests can cover them.
 */

import type { Account, AccountType, Category, CategoryGroup, Transaction } from './types'

/** Turns a rupee amount typed in a form into paise, rounded to the nearest paisa. */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0
  return Math.round(rupees * 100)
}

/** Paise → rupees for number inputs (not for display — use formatINR). */
export function paiseToRupees(paise: number): number {
  return paise / 100
}

/** Empty-friendly value for <input type="number"> bound to paise. */
export function paiseInputValue(paise: number): string {
  if (!paise) return ''
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2)
}

export type PostingRole = 'primary' | 'counterpart'

/**
 * How this account's stored figure should move for one posting.
 * Cash/bank/receivable store "you have / owed to you" (positive = good).
 * Cards store "you owe". The adjustment flag never changes balance math.
 *
 * - expense: cash/bank/receivable -amount, card +amount.
 * - income and refund ("money back"): cash/bank/receivable +amount, card -amount.
 * - payment: source -amount; the card being paid (counterpart) -amount.
 * - transfer: source -amount; destination (counterpart, never a card) +amount.
 */
export function postingDelta(args: {
  accountType: AccountType
  kind: Transaction['kind']
  amountPaise: number
  role: PostingRole
}): number {
  const { accountType, kind, amountPaise, role } = args
  const isCard = accountType === 'credit_card'

  if (role === 'counterpart') {
    // Transfer: the destination gains. Payment: the card being paid owes less.
    return kind === 'transfer' ? amountPaise : -amountPaise
  }
  if (kind === 'expense') {
    return isCard ? amountPaise : -amountPaise
  }
  if (kind === 'income' || kind === 'refund') {
    return isCard ? -amountPaise : amountPaise
  }
  // Payment / transfer primary = the account the money left.
  return -amountPaise
}

/** A transfer moves money between the owner's own non-card accounts (incl. lending/repayment). */
export function validateTransfer(source: Account, dest: Account): string | null {
  if (source.type === 'credit_card' || dest.type === 'credit_card') {
    return 'Cards are paid with a card payment, not a transfer.'
  }
  if (source.id != null && source.id === dest.id) {
    return 'Source and destination must be different accounts.'
  }
  return null
}

export function validatePayment(source: Account, card: Account): string | null {
  if (source.type === 'credit_card') {
    return 'Pay a card from cash or bank, not from another card.'
  }
  if (card.type !== 'credit_card') {
    return 'Pick a credit card to pay.'
  }
  if (source.id != null && source.id === card.id) {
    return 'Source and card must be different accounts.'
  }
  return null
}

/**
 * Opening balance plus every posting that touches this account.
 */
export function derivedBalance(
  account: Account,
  transactions: Pick<Transaction, 'accountId' | 'counterpartAccountId' | 'kind' | 'amount'>[],
): number {
  const id = account.id
  if (id == null) return account.openingBalance
  let balance = account.openingBalance
  for (const tx of transactions) {
    if (tx.accountId === id) {
      balance += postingDelta({
        accountType: account.type,
        kind: tx.kind,
        amountPaise: tx.amount,
        role: 'primary',
      })
    } else if (tx.counterpartAccountId === id) {
      balance += postingDelta({
        accountType: account.type,
        kind: tx.kind,
        amountPaise: tx.amount,
        role: 'counterpart',
      })
    }
  }
  return balance
}

export interface BudgetMonthRow {
  id?: string
  categoryId: string
  year: number
  monthIndex: number
  amount: number
}

// ---------------------------------------------------------------------------
// Spend rules. "Spent" everywhere = expenses minus money back, no balance fixes.
// ---------------------------------------------------------------------------

type SpendTx = Pick<Transaction, 'kind' | 'amount' | 'adjustment' | 'categoryId'>

/** Contribution of one entry to "spent": expense +amount, refund -amount, all else 0; adjustments 0. */
export function spendDelta(tx: Pick<Transaction, 'kind' | 'amount' | 'adjustment'>): number {
  if (tx.adjustment) return 0
  if (tx.kind === 'expense') return tx.amount
  if (tx.kind === 'refund') return -tx.amount
  return 0
}

/** Income that is the owner's earnings (not a balance fix, not a reimbursement-type category). */
export function isEarnings(
  tx: Pick<Transaction, 'kind' | 'adjustment' | 'categoryId'>,
  categoriesById: Map<string, Category>,
): boolean {
  if (tx.kind !== 'income' || tx.adjustment) return false
  const category = tx.categoryId == null ? undefined : categoriesById.get(tx.categoryId)
  return category == null || category.earnings !== false
}

/** A category's group; uncategorized (or unknown) counts as "lifestyle". */
export function categoryGroupOf(
  categoryId: string | null | undefined,
  categoriesById: Map<string, Category>,
): CategoryGroup {
  if (categoryId == null) return 'lifestyle'
  return categoriesById.get(categoryId)?.group ?? 'lifestyle'
}

/** Whether an entry eats into today's spend line (commitments are fixed bills, not daily spending). */
export function countsOnDailyLine(tx: SpendTx, categoriesById: Map<string, Category>): boolean {
  return spendDelta(tx) !== 0 && categoryGroupOf(tx.categoryId, categoriesById) !== 'commitments'
}

/** Sum of countsOnDailyLine spend for these entries. */
export function dailyLineSpend(txs: SpendTx[], categoriesById: Map<string, Category>): number {
  return txs.reduce(
    (sum, tx) => (countsOnDailyLine(tx, categoriesById) ? sum + spendDelta(tx) : sum),
    0,
  )
}

// ---------------------------------------------------------------------------
// Budget plan
// ---------------------------------------------------------------------------

/** Amount planned for a category in a month (explicit row, else category default). */
export function budgetForMonth(
  categoryId: string,
  defaultAmount: number,
  year: number,
  monthIndex: number,
  rows: BudgetMonthRow[],
): number {
  const hit = rows.find(
    (row) => row.categoryId === categoryId && row.year === year && row.monthIndex === monthIndex,
  )
  return hit?.amount ?? defaultAmount
}

/**
 * The plan for a category in a month.
 * - income categories: never planned (0).
 * - month period: explicit BudgetMonth row, else category.monthlyBudget.
 * - year period: round(monthlyBudget / 12) (monthlyBudget holds the yearly amount; rows ignored).
 * - rollover (month period only): plus max(0, last month's plan - last month's spend) when
 *   `prevMonthSpent` is given. One month back only; never compounds, never negative.
 */
export function planForMonth(
  category: Pick<Category, 'id' | 'monthlyBudget' | 'kind' | 'period' | 'rollover'>,
  year: number,
  monthIndex: number,
  budgetRows: BudgetMonthRow[],
  opts?: { prevMonthSpent?: number },
): number {
  if (category.kind === 'income' || category.id == null) return 0
  if (category.period === 'year') return Math.round(category.monthlyBudget / 12)
  const base = budgetForMonth(category.id, category.monthlyBudget, year, monthIndex, budgetRows)
  if (category.rollover && opts?.prevMonthSpent != null) {
    const prev = new Date(year, monthIndex - 1, 1)
    const prevPlan = budgetForMonth(
      category.id,
      category.monthlyBudget,
      prev.getFullYear(),
      prev.getMonth(),
      budgetRows,
    )
    return base + Math.max(0, prevPlan - opts.prevMonthSpent)
  }
  return base
}

/** Net position across accounts (derived balances). */
export interface NetPosition {
  cashBank: number
  owedToMe: number
  /** Σ max(0, card balance): what cards currently ask for. */
  cardDues: number
  /** cashBank + owedToMe − Σ card balances. A card in credit (negative owed) therefore adds to net. */
  net: number
}

export function netPosition(accounts: Pick<Account, 'type' | 'balance'>[]): NetPosition {
  let cashBank = 0
  let owedToMe = 0
  let cardDues = 0
  let cardOwed = 0
  for (const account of accounts) {
    if (account.type === 'credit_card') {
      cardDues += Math.max(0, account.balance)
      cardOwed += account.balance
    } else if (account.type === 'receivable') owedToMe += account.balance
    else cashBank += account.balance
  }
  return { cashBank, owedToMe, cardDues, net: cashBank + owedToMe - cardOwed }
}
