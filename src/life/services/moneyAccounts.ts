/**
 * Account service: create, edit, archive and restore money accounts (cash, bank, credit card,
 * receivable "Owed to me"), and save a balance tally. The opening balance is what the owner types;
 * the current balance is always derived from the ledger and never written. Card fields (limit, due
 * day, statement day) are kept only on cards; the due-back date only on receivables. As Arc's
 * accountService.
 */
import { withTally } from '../features/finance/insights/balancesOverview'
import type { Account, AccountType } from '../features/finance/types'
import { accountToRow } from '../rows'
import { getAccount } from './moneyData'
import { ensureSettings, updateSettings } from './settings'
import { lifeRepo } from './store'

export interface AccountInput {
  name: string
  type: AccountType
  /** Paise. Cash/bank: what you had. Card: what you already owed. Receivable: what they owe. */
  openingBalance: number
  creditLimit: number | null
  dueDayOfMonth: number | null
  /** Left out: an update keeps the stored statement day. */
  statementDayOfMonth?: number | null
  /** Receivable only: when they are due to pay back, ISO date. */
  dueBack?: string | null
  notes: string
}

function problem(input: AccountInput): string | null {
  if (!input.name.trim()) return 'An account needs a name.'
  if (!Number.isInteger(input.openingBalance)) return 'Enter the starting balance in rupees.'
  const day = (d: number | null | undefined) =>
    d == null || (Number.isInteger(d) && d >= 1 && d <= 31)
  if (input.type === 'credit_card') {
    if (input.creditLimit != null && input.creditLimit < 0)
      return 'A credit limit cannot be negative.'
    if (!day(input.dueDayOfMonth) || !day(input.statementDayOfMonth))
      return 'Days of the month run from 1 to 31.'
  }
  return null
}

/** The type-dependent fields, as Arc keeps them: card fields on cards, due-back on receivables. */
function typed(input: AccountInput, keepStatementDay: number | null | undefined) {
  const card = input.type === 'credit_card'
  return {
    creditLimit: card ? input.creditLimit : null,
    dueDayOfMonth: card ? input.dueDayOfMonth : null,
    statementDayOfMonth: card
      ? input.statementDayOfMonth !== undefined
        ? input.statementDayOfMonth
        : (keepStatementDay ?? null)
      : null,
    dueBack: input.type === 'receivable' ? (input.dueBack ?? null) : null,
  }
}

export async function createAccount(input: AccountInput): Promise<string> {
  const issue = problem(input)
  if (issue) throw new Error(issue)
  const account: Account = {
    name: input.name.trim(),
    type: input.type,
    openingBalance: input.openingBalance,
    balance: input.openingBalance,
    ...typed(input, null),
    notes: input.notes.trim(),
    createdAt: new Date().toISOString(),
  }
  const { id: _id, ...columns } = accountToRow(account)
  return (await lifeRepo().insert('account', columns)).id
}

export async function updateAccount(id: string, input: AccountInput): Promise<void> {
  const issue = problem(input)
  if (issue) throw new Error(issue)
  await lifeRepo().transact(async () => {
    const existing = await getAccount(id)
    if (!existing) throw new Error('That account is gone.')
    const { id: _id, ...columns } = accountToRow({
      ...existing,
      name: input.name.trim(),
      type: input.type,
      openingBalance: input.openingBalance,
      ...typed(input, existing.statementDayOfMonth),
      notes: input.notes.trim(),
    })
    await lifeRepo().update('account', id, columns)
  })
}

/** Soft-archive: the account leaves the lists; its transactions stay and still count. */
export async function archiveAccount(id: string): Promise<void> {
  await lifeRepo().update('account', id, { archived_at: new Date().toISOString() })
}

/** Brings an archived account back (Undo after archiving). */
export async function restoreAccount(id: string): Promise<void> {
  await lifeRepo().update('account', id, { archived_at: null })
}

/** A card's used share of its limit, 0–100+, or null when it is not a card or has no limit. */
export function creditUtilizationPercent(account: Account): number | null {
  if (account.type !== 'credit_card' || !account.creditLimit || account.creditLimit <= 0)
    return null
  return (account.balance / account.creditLimit) * 100
}

/** Saves "my bank app says ₹X" against what the ledger showed, in the synced settings. */
export async function saveBalanceTally(
  accountId: string,
  bankPaise: number,
  arcPaise: number,
  at = new Date().toISOString(),
): Promise<void> {
  const current = await ensureSettings()
  await updateSettings({
    balanceTallies: withTally(current.balanceTallies, accountId, { bankPaise, arcPaise, at }),
  })
}
