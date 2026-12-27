/**
 * Money reads: Arc's accounts, categories, month plans and transactions as its domain types, from
 * Delta's tables. Soft-deleted rows are left out. An account's balance is never stored: it is worked
 * out here from its opening balance and every live posting (the ledger's derivedBalance).
 * Also the deterministic id of a category's plan for one month, so every device writes one row.
 */
import { v5 as uuidv5 } from 'uuid'
import { derivedBalance } from '../features/finance/ledger'
import type { Account, BudgetMonth, Category, Transaction } from '../features/finance/types'
import { accountFromRow, budgetMonthFromRow, categoryFromRow, transactionFromRow } from '../rows'
import { isLive, lifeDb, liveRows } from './store'

const MONEY_NAMESPACE = 'b3e1d7a2-5c4f-4e8b-9a61-2f0d8c7e5b14'

/** One budget_month per category, year and month, the same id on every device. */
export const budgetMonthId = (categoryId: string, year: number, monthIndex: number): string =>
  uuidv5(`budgetmonth:${categoryId}:${year}:${monthIndex}`, MONEY_NAMESPACE)

/** Cash first, then bank, owed to me, cards; by name within a type. */
const TYPE_RANK: Record<Account['type'], number> = {
  cash: 0,
  bank: 1,
  receivable: 2,
  credit_card: 3,
}

export async function allAccounts(): Promise<Account[]> {
  return (await liveRows('account')).map(accountFromRow)
}

export async function allCategories(): Promise<Category[]> {
  return (await liveRows('money_category'))
    .map(categoryFromRow)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export async function allBudgetRows(): Promise<BudgetMonth[]> {
  return (await liveRows('budget_month')).map(budgetMonthFromRow)
}

export async function allTransactions(): Promise<Transaction[]> {
  return (await liveRows('money_transaction')).map(transactionFromRow)
}

/** Accounts with their ledger balance, sorted cash, bank, owed to me, cards. */
export function withBalances(accounts: Account[], transactions: Transaction[]): Account[] {
  return accounts
    .map((account) => ({ ...account, balance: derivedBalance(account, transactions) }))
    .sort((a, b) => TYPE_RANK[a.type] - TYPE_RANK[b.type] || a.name.localeCompare(b.name))
}

/** Accounts with balances; archived ones only when asked for. */
export async function accountsWithBalances(includeArchived = false): Promise<Account[]> {
  const [accounts, transactions] = await Promise.all([allAccounts(), allTransactions()])
  return withBalances(
    accounts.filter((a) => includeArchived || !a.archivedAt),
    transactions,
  )
}

/** A live account (balance = opening balance; use accountsWithBalances for the real figure). */
export async function getAccount(id: string): Promise<Account | undefined> {
  const row = await lifeDb().account.get(id)
  return row && isLive(row) ? accountFromRow(row) : undefined
}

export async function getCategory(id: string): Promise<Category | undefined> {
  const row = await lifeDb().money_category.get(id)
  return row && isLive(row) ? categoryFromRow(row) : undefined
}

export async function getTransaction(id: string): Promise<Transaction | undefined> {
  const row = await lifeDb().money_transaction.get(id)
  return row && isLive(row) ? transactionFromRow(row) : undefined
}

/** Live transactions dated from one day to another, both included: newest first. */
export async function listTransactionsInRange(start: string, end: string): Promise<Transaction[]> {
  const rows = await lifeDb()
    .money_transaction.where('date')
    .between(start, end, true, true)
    .toArray()
  return rows
    .filter(isLive)
    .map(transactionFromRow)
    .sort((a, b) =>
      a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date),
    )
}
