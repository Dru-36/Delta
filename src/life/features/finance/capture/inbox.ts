/**
 * Capture inbox
 * -------------
 * Bank alerts collected by the owner's free Google Apps Script inbox
 * (public/arc-inbox.txt, served at /arc-inbox.txt) become suggested ledger lines. The script keeps raw
 * text; Arc parses it here, so a parser fix re-reads old alerts.
 *
 * An alert leaves the inbox when it is added (the transaction keeps its
 * `captureId`), linked to an entry logged by hand, or skipped (its id is kept
 * in the synced settings). Account and category are guessed from what the
 * owner did before, and every confirmation teaches the next guess.
 *
 * Besides spending and money in, an item can be a card bill payment, money
 * back (a refund, against the category it was spent in), or a transfer: cash
 * taken out at an ATM (bank to the owner's cash account), or a move between two
 * of the owner's own bank accounts, seen as a debit alert and a credit alert
 * for the same amount a few days apart (paired into one line, like a card bill).
 */

import type { Account, AppSettings, Category, Transaction } from '../types'
import { sortPayment } from './sorter'
import {
  looksLikeCardBill,
  looksLikeMoneyAlert,
  merchantKey,
  parseAlert,
  parseStatement,
  type BankKey,
  type ParsedAlert,
  type ParsedStatement,
} from './alertParser'

export interface RawAlert {
  id: string
  /** ISO timestamp the alert arrived. */
  receivedAt: string
  source: 'sms' | 'email' | string
  sender: string
  text: string
}

/** What an inbox item will be logged as. */
export type InboxKind = Transaction['kind']

export interface InboxItem {
  alert: RawAlert
  /** null when the alert could not be read: the inbox shows its text to add by hand. */
  parsed: ParsedAlert | null
  /** What it will be logged as: an ATM withdrawal or a move between own accounts is a "transfer". null when unreadable. */
  kind: InboxKind | null
  date: string
  /** The account touched. On a payment or transfer: the one the money left. */
  accountId: string | null
  categoryId: string | null
  /** On a card bill payment: the card paid (accountId is then the bank or cash it was paid from). On a transfer: the destination. */
  counterpartAccountId: string | null
  note: string
  /** An entry already logged by hand that looks like this alert (same amount and kind, within a day). */
  match: Transaction | null
  /** The other alert for the same card payment (the bank's and the card's), handled together with this one. */
  paired: RawAlert[]
  /**
   * Entries captured from these alerts before Arc could read card payments,
   * refunds or ATM withdrawals, logged as the wrong kind. Adding turns the
   * first into the right kind and deletes the rest, so nothing counts twice.
   */
  replaces: Transaction[]
  /** Three likely categories for a payment, best first. */
  likely: string[]
  /** Another alert for the same amount came minutes before: one payment reported twice, or two alike. */
  repeat: boolean
  /** The account is known for certain, not guessed. */
  accountSure: boolean
}

/** How close two alerts for the same amount must be to look like one payment. */
const REPEAT_MS = 10 * 60_000

/** True for a payment that can be filed without asking: read, one clear account and category, nothing odd. */
export function isSurePayment(item: InboxItem): boolean {
  return (
    item.kind === 'expense' &&
    item.parsed !== null &&
    item.accountSure &&
    item.categoryId !== null &&
    !item.match &&
    !item.repeat &&
    item.paired.length === 0 &&
    item.replaces.length === 0 &&
    !looksLikeCardBill(item.parsed.merchant)
  )
}

/** The kind an alert is logged as. */
export function inboxKind(parsed: ParsedAlert): InboxKind {
  return parsed.kind === 'withdrawal' ? 'transfer' : parsed.kind
}

/** How far apart the bank's and the card's alerts for one bill payment can arrive. */
const PAIR_DAYS = 3

const BANK_NAME: Record<BankKey, RegExp> = {
  axis: /axis/i,
  icici: /icici/i,
  sbi: /\bsbi\b|state bank/i,
  hdfc: /hdfc/i,
  kotak: /kotak/i,
}

/** The key a confirmed alert teaches: bank, card or account, last digits. */
export function accountKey(parsed: Pick<ParsedAlert, 'bank' | 'instrument' | 'last4'>): string {
  return `${parsed.bank ?? '?'}|${parsed.instrument}|${parsed.last4 ?? '?'}`
}

export function guessAccount(
  parsed: ParsedAlert,
  accounts: Account[],
  learned: Record<string, string> = {},
): string | null {
  const known = learned[accountKey(parsed)]
  if (known && accounts.some((account) => account.id === known)) return known
  const wanted = parsed.instrument === 'card' ? 'credit_card' : 'bank'
  const sameBank = accounts.filter(
    (account) =>
      !account.archivedAt &&
      account.type === wanted &&
      parsed.bank &&
      BANK_NAME[parsed.bank].test(account.name),
  )
  return sameBank.length === 1
    ? (sameBank[0]!.id as string)
    : ((sameBank[0]?.id as string | undefined) ?? null)
}

/**
 * The account an alert is surely from: what a confirmation taught, or the only
 * account of that bank and kind. null when it could be any of several.
 */
function confidentAccount(
  parsed: ParsedAlert,
  accounts: Account[],
  learned: Record<string, string>,
): string | null {
  const known = learned[accountKey(parsed)]
  if (known && accounts.some((account) => account.id === known && !account.archivedAt)) return known
  const wanted = parsed.instrument === 'card' ? 'credit_card' : 'bank'
  const same = accounts.filter(
    (account) =>
      !account.archivedAt &&
      account.type === wanted &&
      parsed.bank &&
      BANK_NAME[parsed.bank].test(account.name),
  )
  return same.length === 1 ? (same[0]!.id as string) : null
}

/** The owner's cash account: the first one that is not archived. */
export function cashAccountId(accounts: Account[]): string | null {
  return (
    (accounts.find((account) => !account.archivedAt && account.type === 'cash')?.id as
      string | undefined) ?? null
  )
}

function newestFirst(rows: Transaction[]): Transaction[] {
  return [...rows].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt),
  )
}

/**
 * Both sides of a card bill payment: the bank or cash it left, and the card
 * paid. The alert names one side; the other comes from the payee ("SBI CARD"),
 * past payments, or the only account that fits.
 */
export function guessPaymentAccounts(
  parsed: ParsedAlert,
  accounts: Account[],
  history: Transaction[],
  learned: Record<string, string> = {},
): { accountId: string | null; counterpartAccountId: string | null } {
  const live = accounts.filter((account) => !account.archivedAt)
  const cards = live.filter((account) => account.type === 'credit_card')
  const sources = live.filter((account) => account.type !== 'credit_card')
  const payments = newestFirst(history.filter((tx) => tx.kind === 'payment'))
  const exists = (id: string | null | undefined) =>
    id && live.some((account) => account.id === id) ? id : null

  if (parsed.instrument === 'card') {
    const card = guessAccount(parsed, accounts, learned)
    const source =
      exists(payments.find((tx) => tx.counterpartAccountId === card)?.accountId) ??
      (sources.filter((a) => a.type === 'bank').length === 1
        ? (sources.find((a) => a.type === 'bank')?.id as string)
        : null)
    return { accountId: source, counterpartAccountId: card }
  }
  const source = guessAccount(parsed, accounts, learned)
  const named = parsed.cardBank
    ? cards.filter((card) => BANK_NAME[parsed.cardBank as BankKey].test(card.name))
    : []
  const card =
    (named[0]?.id as string | undefined) ??
    exists(payments.find((tx) => tx.accountId === source)?.counterpartAccountId) ??
    (cards.length === 1 ? (cards[0]!.id as string) : null)
  return { accountId: source, counterpartAccountId: card }
}

/**
 * The bank's "statement generated" alerts, by the card they are for, so a
 * card's bill in Arc can be checked against the bank's.
 */
export function statementsByCard(
  alerts: RawAlert[],
  accounts: Account[],
  learned: Record<string, string> = {},
): Map<string, { receivedOn: string; statement: ParsedStatement }[]> {
  const byCard = new Map<string, { receivedOn: string; statement: ParsedStatement }[]>()
  for (const alert of alerts) {
    const statement = parseStatement(alert.text, alert.sender)
    if (!statement) continue
    const cardId = guessAccount(
      {
        kind: 'expense',
        amount: statement.totalDue,
        merchant: '',
        bank: statement.bank,
        instrument: 'card',
        last4: statement.last4,
        date: null,
        balance: null,
        availableLimit: null,
      },
      accounts,
      learned,
    )
    if (!cardId) continue
    const list = byCard.get(cardId) ?? []
    list.push({ receivedOn: localDate(alert.receivedAt), statement })
    byCard.set(cardId, list)
  }
  return byCard
}

/**
 * The expense category last used for this merchant (newest first), if any.
 * Categories, when given, rule out any that are not expense categories.
 */
export function guessCategory(
  merchant: string,
  history: Transaction[],
  categories?: Category[],
): string | null {
  const key = merchantKey(merchant)
  if (!key) return null
  const incomeIds = new Set(
    (categories ?? [])
      .filter((category) => category.kind === 'income')
      .map((category) => category.id),
  )
  const hit = [...history]
    .filter((tx) => tx.kind === 'expense' && tx.categoryId && !incomeIds.has(tx.categoryId))
    .sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt))
    .find((tx) => {
      const other = merchantKey(tx.note)
      return other && (other === key || other.startsWith(key) || key.startsWith(other))
    })
  return hit?.categoryId ?? null
}

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y!, m! - 1, d! + delta)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function localDate(iso: string): string {
  const date = new Date(iso)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * Turns collected alerts into inbox items, oldest first, leaving out any
 * already added, linked or skipped, and any that are not money moving.
 */
export function buildInbox(
  alerts: RawAlert[],
  transactions: Transaction[],
  accounts: Account[],
  settings: Pick<AppSettings, 'captureDismissed' | 'captureAccounts'>,
  categories: Category[] = [],
): InboxItem[] {
  const handled = new Map(
    transactions.filter((tx) => tx.captureId).map((tx) => [tx.captureId as string, tx]),
  )
  const skipped = new Set(settings.captureDismissed ?? [])
  const claimed = new Set<string>()
  const items: InboxItem[] = []
  const near = (a: string, b: string, days: number) =>
    a >= shiftDay(b, -days) && a <= shiftDay(b, days)
  const learnedAccounts = settings.captureAccounts ?? {}
  /** Payments seen so far, handled or not, to notice one reported twice. */
  const seen: { amount: number; at: number }[] = []

  for (const alert of [...alerts].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))) {
    if (skipped.has(alert.id)) continue
    const parsed = parseAlert(alert.text, alert.sender)
    const at = Date.parse(alert.receivedAt)
    const repeat =
      parsed?.kind === 'expense' &&
      seen.some((s) => s.amount === parsed.amount && Math.abs(at - s.at) <= REPEAT_MS)
    if (parsed?.kind === 'expense') seen.push({ amount: parsed.amount, at })
    const logged = handled.get(alert.id)
    // Logged before Arc read card payments, refunds or ATM withdrawals (as money in or spending): offer to fix it rather than hiding it.
    const wanted = parsed ? inboxKind(parsed) : null
    const wronglyLogged = Boolean(
      logged &&
      wanted &&
      wanted !== 'expense' &&
      wanted !== 'income' &&
      logged.kind !== wanted &&
      (logged.kind === 'expense' || logged.kind === 'income'),
    )
    if (logged && !wronglyLogged) continue
    // Never dropped silently: an alert Arc can't read still shows (as text) if it looks like money moving.
    if (!parsed && !looksLikeMoneyAlert(alert.text)) continue
    const date = parsed?.date ?? localDate(alert.receivedAt)

    // The other side of a card payment already logged from its own alert: nothing new to add.
    if (
      !logged &&
      parsed?.kind === 'payment' &&
      transactions.some(
        (tx) =>
          tx.kind === 'payment' &&
          tx.captureId &&
          tx.amount === parsed.amount &&
          near(tx.date, date, PAIR_DAYS),
      )
    ) {
      continue
    }

    const window = parsed?.kind === 'payment' ? PAIR_DAYS : 1
    const match =
      (parsed &&
        !logged &&
        transactions.find(
          (tx) =>
            !tx.captureId &&
            !claimed.has(tx.id as string) &&
            tx.kind === inboxKind(parsed) &&
            tx.amount === parsed.amount &&
            near(tx.date, date, window),
        )) ||
      null
    if (match) claimed.add(match.id as string)

    const sides =
      parsed?.kind === 'payment'
        ? guessPaymentAccounts(parsed, accounts, transactions, settings.captureAccounts)
        : {
            accountId: parsed ? guessAccount(parsed, accounts, settings.captureAccounts) : null,
            counterpartAccountId: null,
          }
    if (parsed?.kind === 'withdrawal') {
      // Cash out of the bank into the owner's cash account (left empty for the owner to pick when there is none).
      sides.accountId = parsed.instrument === 'account' ? sides.accountId : null
      sides.counterpartAccountId = cashAccountId(accounts)
    }
    const sorted =
      parsed?.kind === 'expense'
        ? sortPayment(parsed.merchant, parsed.amount, transactions, categories)
        : null
    const surely = parsed ? confidentAccount(parsed, accounts, learnedAccounts) : null
    const item: InboxItem = {
      alert,
      parsed,
      kind: wanted,
      date,
      accountId: sides.accountId,
      categoryId: sorted
        ? sorted.sure
        : parsed?.kind === 'refund'
          ? guessCategory(parsed.merchant, transactions, categories)
          : null,
      counterpartAccountId: sides.counterpartAccountId,
      note:
        parsed?.kind === 'payment'
          ? 'Card bill'
          : parsed?.kind === 'withdrawal'
            ? 'ATM withdrawal'
            : (parsed?.merchant ?? ''),
      match,
      paired: [],
      replaces: logged ? [logged] : [],
      likely: sorted?.likely ?? [],
      repeat,
      accountSure: surely !== null && surely === sides.accountId,
    }

    // The bank's alert and the card's alert for one payment become one line, with both sides known.
    const partner =
      parsed?.kind === 'payment'
        ? items.find(
            (other) =>
              other.parsed?.kind === 'payment' &&
              other.paired.length === 0 &&
              other.parsed.instrument !== parsed.instrument &&
              other.parsed.amount === parsed.amount &&
              near(other.date, date, PAIR_DAYS),
          )
        : undefined
    if (partner) {
      const fromBank = parsed?.instrument === 'account' ? item : partner
      const fromCard = fromBank === item ? partner : item
      partner.paired.push(alert)
      partner.accountId = fromBank.accountId ?? fromCard.accountId
      partner.counterpartAccountId = fromCard.counterpartAccountId ?? fromBank.counterpartAccountId
      partner.replaces = [...partner.replaces, ...item.replaces]
      partner.match = partner.match ?? item.match
      continue
    }

    // A debit from one of the owner's bank accounts and a credit to another, same amount: one move, not spending plus income.
    const learned = settings.captureAccounts ?? {}
    const mate = ownAccountMate(item, items, accounts, learned, near)
    if (mate) {
      const debit = item.parsed?.kind === 'expense' ? item : mate
      const credit = debit === item ? mate : item
      mate.kind = 'transfer'
      mate.accountId = confidentAccount(debit.parsed as ParsedAlert, accounts, learned)
      mate.counterpartAccountId = confidentAccount(credit.parsed as ParsedAlert, accounts, learned)
      mate.categoryId = null
      mate.date = debit.date
      mate.note = 'Moved between accounts'
      mate.paired.push(alert)
      continue
    }
    items.push(item)
  }
  return items
}

/**
 * The earlier item that is the other half of a move between the owner's own
 * bank accounts, if any. Conservative: both are plain debit/credit alerts from
 * bank accounts that are surely known and differ, nothing is already logged or
 * matched, and neither names a card bill.
 */
function ownAccountMate(
  item: InboxItem,
  items: InboxItem[],
  accounts: Account[],
  learned: Record<string, string>,
  near: (a: string, b: string, days: number) => boolean,
): InboxItem | undefined {
  const parsed = item.parsed
  if (
    !parsed ||
    parsed.instrument !== 'account' ||
    (parsed.kind !== 'expense' && parsed.kind !== 'income')
  )
    return undefined
  if (item.match || item.replaces.length > 0 || looksLikeCardBill(parsed.merchant)) return undefined
  const mine = confidentAccount(parsed, accounts, learned)
  if (!mine) return undefined
  return items.find((other) => {
    const op = other.parsed
    if (
      !op ||
      other.kind === 'transfer' ||
      other.paired.length > 0 ||
      other.match ||
      other.replaces.length > 0
    )
      return false
    if (
      op.instrument !== 'account' ||
      op.kind === parsed.kind ||
      (op.kind !== 'expense' && op.kind !== 'income')
    )
      return false
    if (
      op.amount !== parsed.amount ||
      !near(other.date, item.date, PAIR_DAYS) ||
      looksLikeCardBill(op.merchant)
    )
      return false
    const theirs = confidentAccount(op, accounts, learned)
    return Boolean(theirs) && theirs !== mine
  })
}

const WHERE_TO_COPY =
  'Copy your Web app URL from Deploy → Manage deployments in the Apps Script project.'

/**
 * What is wrong with an inbox link, in words, or null when it looks right.
 * The link is the Apps Script web app URL (…/macros/s/<long id>/exec) with
 * ?token=<token> on the end.
 */
export function captureLinkProblem(url: string): string | null {
  const link = url.trim()
  if (/…|\.\.\.|<|>/.test(link)) return `That's still the example link, not yours. ${WHERE_TO_COPY}`
  if (!/^https:\/\/script\.google\.com\//.test(link))
    return `The link should start with https://script.google.com/. ${WHERE_TO_COPY}`
  if (/\/dev(?:\?|$)/.test(link))
    return "That's the test (/dev) link. Use the Web app URL that ends in /exec."
  const id = link.match(/\/(?:a\/)?macros\/(?:[^/]+\/)?s\/([^/?]+)\/exec\b/)?.[1]
  if (!id) return `The link should end in /exec before the token. ${WHERE_TO_COPY}`
  if (id.length < 30) return `The ID in that link is too short to be real. ${WHERE_TO_COPY}`
  const token = link.match(/[?&]token=([^&]+)/)?.[1]
  if (!token) return 'Add ?token= and your token to the end of the link.'
  if (token.length < 10)
    return 'That token looks too short. Copy it again from the script (Project Settings → Script Properties → TOKEN).'
  return null
}

/** Fetches alerts from the owner's Apps Script inbox. The URL carries its own secret token. */
export async function fetchAlerts(url: string, signal?: AbortSignal): Promise<RawAlert[]> {
  const problem = captureLinkProblem(url)
  if (problem) throw new Error(problem)
  let response: Response
  try {
    response = await fetch(url, { signal, redirect: 'follow' })
  } catch {
    // The browser hides why (no access, wrong link, blocked): name the usual causes.
    throw new Error(
      typeof navigator !== 'undefined' && !navigator.onLine
        ? "Offline: the inbox will be checked when you're back online."
        : `Couldn't reach your inbox. Check the link is your own (${WHERE_TO_COPY.toLowerCase().replace(/\.$/, '')}) and that the web app's "Who has access" is set to Anyone.`,
    )
  }
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? `Google says that link doesn't exist. ${WHERE_TO_COPY}`
        : `The inbox answered with an error (${response.status}).`,
    )
  let body: { ok?: boolean; error?: string; items?: RawAlert[] }
  try {
    body = (await response.json()) as typeof body
  } catch {
    throw new Error(
      'The link opened a Google page instead of your inbox. Set "Who has access" to Anyone, deploy again, and use the new /exec URL.',
    )
  }
  if (!body.ok)
    throw new Error(
      body.error === 'bad token'
        ? "The inbox link's token is wrong."
        : (body.error ?? 'The inbox did not answer.'),
    )
  return (body.items ?? []).filter((item) => item && item.id && item.text)
}

/** What the owner has picked on one waiting row (falling back to what Arc guessed). */
export interface InboxChoice {
  accountId: string
  categoryId: string
  /** The card paid on a card bill payment, or the destination of a move. */
  cardId: string
}

/** True when a row has everything it needs to be added. */
export function isInboxRowReady(
  item: Pick<InboxItem, 'parsed' | 'kind'>,
  choice: InboxChoice,
  ctx: { cashBankIds: string[]; hasExpenseCategories: boolean },
): boolean {
  if (!item.parsed || !item.kind || !choice.accountId) return false
  if (item.kind === 'payment')
    return Boolean(choice.cardId) && ctx.cashBankIds.includes(choice.accountId)
  if (item.kind === 'transfer') {
    return (
      Boolean(choice.cardId) &&
      choice.cardId !== choice.accountId &&
      ctx.cashBankIds.includes(choice.accountId) &&
      ctx.cashBankIds.includes(choice.cardId)
    )
  }
  if (item.kind === 'income') return true
  return Boolean(choice.categoryId) || !ctx.hasExpenseCategories
}

/** The rows "Add the N ready" adds: complete ones only. Fixes of an entry already logged are confirmed one by one. */
export function readyInboxItems(
  items: InboxItem[],
  choiceFor: (item: InboxItem) => InboxChoice,
  ctx: { cashBankIds: string[]; hasExpenseCategories: boolean },
): InboxItem[] {
  return items.filter(
    (item) => item.replaces.length === 0 && isInboxRowReady(item, choiceFor(item), ctx),
  )
}
