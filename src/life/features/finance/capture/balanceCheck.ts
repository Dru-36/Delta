/**
 * Balance check
 * -------------
 * Most bank alerts end with the balance ("Avl Bal INR 82,000") and card
 * alerts with the available limit. Arc works out every account's figure from
 * the opening balance plus every entry, so comparing the two shows whether
 * anything is missing, however it was missed (no SMS, UPI Lite, an alert Arc
 * couldn't read, cash taken from that account…).
 *
 * For each account, the newest alert that states a figure is compared with
 * Arc's figure as of that alert: entries dated up to the alert's day, except
 * captured entries whose own alert arrived after it. A card's figure is what
 * is owed: its limit minus the available limit.
 */

import { derivedBalance } from '../ledger'
import type { Account, Transaction } from '../types'
import { parseAlert } from './alertParser'
import { guessAccount, type RawAlert } from './inbox'

export interface BalanceCheck {
  accountId: string
  accountName: string
  kind: 'bank' | 'card'
  /** What the bank says: the balance for a bank account, what is owed for a card (paise). */
  bankFigure: number
  /** What Arc says, worked out as of the same alert (paise). */
  arcFigure: number
  /** arcFigure − bankFigure. For a bank account a positive gap means spending is missing; for a card, a negative one does. */
  difference: number
  /** When the bank stated its figure (the alert's arrival, ISO). */
  asOf: string
  alertId: string
}

function localDate(iso: string): string {
  const date = new Date(iso)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function balanceChecks(
  alerts: RawAlert[],
  accounts: Account[],
  transactions: Transaction[],
  learned: Record<string, string> = {},
): BalanceCheck[] {
  const arrival = new Map(alerts.map((alert) => [alert.id, alert.receivedAt]))
  const capturedAccount = new Map(
    transactions.filter((tx) => tx.captureId).map((tx) => [tx.captureId as string, tx.accountId]),
  )
  const newest = new Map<string, { alert: RawAlert; figure: number; kind: 'bank' | 'card' }>()

  for (const alert of alerts) {
    const parsed = parseAlert(alert.text, alert.sender)
    if (!parsed) continue
    const accountId = capturedAccount.get(alert.id) ?? guessAccount(parsed, accounts, learned)
    const account = accounts.find((row) => row.id === accountId && !row.archivedAt)
    if (!account?.id) continue
    let figure: number | null = null
    let kind: 'bank' | 'card' = 'bank'
    if (account.type === 'credit_card') {
      if (parsed.availableLimit == null || account.creditLimit == null) continue
      figure = account.creditLimit - parsed.availableLimit
      kind = 'card'
    } else if (parsed.balance != null) {
      figure = parsed.balance
    }
    if (figure == null) continue
    const current = newest.get(account.id)
    if (!current || alert.receivedAt > current.alert.receivedAt)
      newest.set(account.id, { alert, figure, kind })
  }

  const checks: BalanceCheck[] = []
  for (const [accountId, { alert, figure, kind }] of newest) {
    const account = accounts.find((row) => row.id === accountId) as Account
    const day = localDate(alert.receivedAt)
    const upToAlert = transactions.filter((tx) => {
      if (tx.date > day) return false
      const capturedAt = tx.captureId ? arrival.get(tx.captureId) : undefined
      return !capturedAt || capturedAt <= alert.receivedAt
    })
    const arcFigure = derivedBalance(account, upToAlert)
    checks.push({
      accountId,
      accountName: account.name,
      kind,
      bankFigure: figure,
      arcFigure,
      difference: arcFigure - figure,
      asOf: alert.receivedAt,
      alertId: alert.id,
    })
  }
  return checks.sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference))
}

/** The opening balance that would make Arc agree with the bank (for "Match the bank"). */
export function matchedOpeningBalance(account: Account, check: BalanceCheck): number {
  return account.openingBalance - check.difference
}
