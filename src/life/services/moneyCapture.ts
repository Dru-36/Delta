/**
 * The capture inbox: bank SMS and email alerts the owner's own Google Apps Script web app collects
 * (free; the link with its secret token is settings.captureUrl), fetched straight from the browser.
 * The alerts held in memory are a small store screens subscribe to (moneyQueries' useCaptureInbox);
 * nothing raw is written. An alert leaves the inbox when it is added (the entry keeps its captureId),
 * linked to an entry logged by hand, or skipped (its id goes into settings.captureDismissed).
 * Confirming teaches which account a bank and its last digits mean (settings.captureAccounts).
 *
 * A payment that is surely sorted files itself (fileSure). It is written with an id made from its
 * alert and stamped with the time of the payment, so two devices filing the same alert make one
 * entry, and anything the owner changed or deleted elsewhere always wins over it.
 */
import { v5 as uuidv5 } from 'uuid'
import { supabase } from '../../auth/supabase'
import { parseAlert } from '../features/finance/capture/alertParser'
import {
  accountKey,
  buildInbox,
  captureLinkProblem,
  fetchAlerts,
  isSurePayment,
  type InboxItem,
  type RawAlert,
} from '../features/finance/capture/inbox'
import { UNNECESSARY } from '../features/finance/labels'
import { allAccounts, allCategories, allTransactions } from './moneyData'
import {
  createTransaction,
  deleteTransaction,
  setCaptureId,
  updateTransaction,
} from './moneyTransactions'
import { savePhoneTimes } from './phoneTimes'
import { savePhoneUse } from './phoneUse'
import { ensureSettings, getSettings, updateSettings } from './settings'
import { isLive, lifeDb, lifeRepo } from './store'

/** How many skipped alert ids the settings row keeps. */
export const MAX_DISMISSED = 500

export interface CaptureState {
  url: string | null
  alerts: RawAlert[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  fetchedAt: number
}

let state: CaptureState = { url: null, alerts: [], status: 'idle', error: null, fetchedAt: 0 }
const listeners = new Set<() => void>()

function set(next: Partial<CaptureState>): void {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

export function subscribeCapture(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const captureSnapshot = (): CaptureState => state

/** Forgets fetched alerts (tests, or when the link is cleared). */
export function resetCapture(): void {
  set({ url: null, alerts: [], status: 'idle', error: null, fetchedAt: 0 })
}

/**
 * Collects alerts now, setting the phone's own messages (its first unlock and last use for habits,
 * and its sessions for the Phone card) apart from the money ones. Resolves with how many money alerts came back; rejects with a
 * plain-words reason.
 */
export async function refreshCapture(
  url: string,
  fetcher: typeof fetchAlerts = fetchAlerts,
): Promise<number> {
  set({ url, status: 'loading', error: null })
  try {
    const all = await fetcher(url)
    const alerts = all.filter((alert) => alert.source !== 'phone')
    await savePhoneTimes(all).catch(() => false)
    await savePhoneUse(all).catch(() => false)
    // Filed before screens hear of them, so a payment that needs nothing never flashes by.
    state = { ...state, alerts }
    await fileSure().catch(() => 0)
    set({ alerts, status: 'ready', fetchedAt: Date.now() })
    return alerts.length
  } catch (err) {
    set({
      status: 'error',
      error: err instanceof Error ? err.message : 'Could not reach the inbox.',
    })
    throw err
  }
}

/** Saves the inbox link (checked first); an empty link turns capture off. */
export async function setCaptureUrl(url: string): Promise<void> {
  const link = url.trim()
  if (link) {
    const issue = captureLinkProblem(link)
    if (issue) throw new Error(issue)
  } else resetCapture()
  await updateSettings({ captureUrl: link || undefined })
}

/** Sets (or, with null, forgets) which account a bank alert key means. */
export async function setCaptureAccount(key: string, accountId: string | null): Promise<void> {
  await lifeRepo().transact(async () => {
    const learned = { ...((await ensureSettings()).captureAccounts ?? {}) }
    if (accountId) learned[key] = accountId
    else delete learned[key]
    await updateSettings({ captureAccounts: learned })
  })
}

export interface InboxEntryChoice {
  accountId: string
  counterpartAccountId?: string | null
  categoryId: string | null
  note: string
  amount: number
  kind: 'expense' | 'income' | 'payment' | 'refund' | 'transfer'
  date: string
}

/* ---- Avoidable, tapped before a payment has a category ---- */

const MARKS = 'delta:avoidableWaiting'

/** Alerts still waiting that the owner already marked avoidable. Kept on this device until filed. */
export function waitingAvoidable(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(MARKS) ?? '[]')
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

export function markWaitingAvoidable(alertId: string, on: boolean): void {
  const ids = waitingAvoidable()
  if (on) ids.add(alertId)
  else ids.delete(alertId)
  try {
    localStorage.setItem(MARKS, JSON.stringify([...ids].slice(-MAX_DISMISSED)))
  } catch {
    // Storage may be blocked; the mark can be set again once the payment is filed.
  }
}

/* ---- Payments that file themselves ---- */

const CAPTURE_NAMESPACE = '0b1f6a52-93c4-4d0e-8a77-2f5e6c1d9b30'
/** The entry a bank alert becomes, the same id on every device. */
export const captureEntryId = (alertId: string) => uuidv5(`capture:${alertId}`, CAPTURE_NAMESPACE)

/** Older alerts than this always wait: a deleted entry is only remembered for 30 days. */
const FILE_WITHIN_DAYS = 14

/** The time of the payment, never later than now. */
function paidAt(receivedAt: string): string {
  const at = Date.parse(receivedAt)
  return new Date(Number.isFinite(at) ? Math.min(at, Date.now()) : Date.now()).toISOString()
}

/** Whether this device has everything other devices logged, so nothing is filed a second time. */
async function ledgerIsHere(): Promise<boolean> {
  if (!supabase) return true
  return (await lifeDb().meta.get('lastPull:money_transaction')) !== undefined
}

/**
 * An alert tied to an entry logged by hand on another device, after this one had filed it: the hand
 * entry stays and the one filed by itself goes.
 */
async function dropTwins(): Promise<void> {
  const rows = (await lifeDb().money_transaction.toArray()).filter((r) => isLive(r) && r.capture_id)
  const seen = new Map<string, number>()
  for (const r of rows) seen.set(r.capture_id!, (seen.get(r.capture_id!) ?? 0) + 1)
  for (const r of rows)
    if (seen.get(r.capture_id!)! > 1 && r.id === captureEntryId(r.capture_id!))
      await deleteTransaction(r.id)
}

let filing: Promise<unknown> = Promise.resolve()

/**
 * Files every collected payment whose account and category are certain. The rest stay in the inbox.
 * One the owner deleted is not filed again. Runs one at a time; resolves with how many it filed.
 */
export function fileSure(now: Date = new Date()): Promise<number> {
  const run = filing.catch(() => 0).then(() => fileSureNow(now))
  filing = run
  return run
}

async function fileSureNow(now: Date): Promise<number> {
  const { alerts } = state
  if (alerts.length === 0 || !(await ledgerIsHere())) return 0
  await dropTwins()
  const [accounts, categories, transactions, settings] = await Promise.all([
    allAccounts(),
    allCategories(),
    allTransactions(),
    getSettings(),
  ])
  const oldest = now.getTime() - FILE_WITHIN_DAYS * 86_400_000
  const sure = buildInbox(alerts, transactions, accounts, settings, categories).filter(
    (item) => isSurePayment(item) && Date.parse(item.alert.receivedAt) >= oldest,
  )
  let filed = 0
  for (const item of sure) {
    const done = await lifeRepo().transact(async () => {
      const id = captureEntryId(item.alert.id)
      // Any row at all, deleted ones too: another tab filed it, or the owner took it out.
      if (await lifeDb().money_transaction.get(id)) return false
      const known = await lifeDb()
        .money_transaction.filter((r) => r.capture_id === item.alert.id)
        .count()
      if (known > 0) return false
      await createTransaction(
        {
          date: item.date,
          amount: item.parsed!.amount,
          kind: 'expense',
          accountId: item.accountId!,
          categoryId: item.categoryId,
          note: item.note,
          captureId: item.alert.id,
          labels: waitingAvoidable().has(item.alert.id) ? [UNNECESSARY] : undefined,
        },
        { id, at: paidAt(item.alert.receivedAt) },
      )
      return true
    })
    if (!done) continue
    markWaitingAvoidable(item.alert.id, false)
    filed += 1
  }
  return filed
}

async function dismiss(ids: string[]): Promise<void> {
  const dismissed = new Set((await ensureSettings()).captureDismissed ?? [])
  ids.forEach((id) => dismissed.add(id))
  await updateSettings({ captureDismissed: [...dismissed].slice(-MAX_DISMISSED) })
}

/**
 * Adds an inbox item to the ledger and learns which account its bank and digits mean. A card
 * payment or a move between own accounts is one entry for both its alerts (the other is set aside);
 * an entry captured earlier as the wrong kind is corrected in place instead of added again.
 */
export async function addFromInbox(item: InboxItem, choice: InboxEntryChoice): Promise<string> {
  const avoidable = choice.kind === 'expense' && waitingAvoidable().has(item.alert.id)
  const added = await lifeRepo().transact(async () => {
    const counterpart =
      choice.kind === 'payment' || choice.kind === 'transfer'
        ? (choice.counterpartAccountId ?? null)
        : null
    const input = {
      date: choice.date,
      amount: choice.amount,
      kind: choice.kind,
      accountId: choice.accountId,
      counterpartAccountId: counterpart,
      categoryId: choice.kind === 'expense' || choice.kind === 'refund' ? choice.categoryId : null,
      note: choice.note,
    }
    const [fix, ...duplicates] = item.replaces
    let id: string
    if (fix?.id) {
      await updateTransaction(fix.id, { ...input, recurring: fix.recurring })
      for (const extra of duplicates) if (extra.id) await deleteTransaction(extra.id)
      id = fix.id
    } else {
      // The alert's own id, unless an entry with it was deleted before: then a new one.
      const own = captureEntryId(item.alert.id)
      const taken = await lifeDb().money_transaction.get(own)
      if (taken && isLive(taken)) return own
      id = await createTransaction(
        {
          ...input,
          captureId: item.alert.id,
          labels: avoidable ? [UNNECESSARY] : undefined,
        },
        taken ? {} : { id: own },
      )
    }

    // The paired alert has no entry of its own: keep it out of the inbox.
    const pairedIds = item.paired.map((a) => a.id).filter((pid) => pid !== fix?.captureId)
    if (pairedIds.length > 0) await dismiss(pairedIds)

    const settings = await ensureSettings()
    const learned = { ...(settings.captureAccounts ?? {}) }
    let changed = false
    for (const alert of [item.alert, ...item.paired]) {
      const parsed = alert === item.alert ? item.parsed : parseAlert(alert.text, alert.sender)
      if (!parsed) continue
      // A card's own payment alert teaches the card; the credit half of a move teaches where it
      // landed; every other alert teaches the account it came from.
      const learnt =
        (parsed.kind === 'payment' && parsed.instrument === 'card') ||
        (input.kind === 'transfer' && parsed.kind === 'income')
          ? input.counterpartAccountId
          : input.accountId
      const key = accountKey(parsed)
      if (learnt && learned[key] !== learnt) {
        learned[key] = learnt
        changed = true
      }
    }
    if (changed) await updateSettings({ captureAccounts: learned })
    return id
  })
  markWaitingAvoidable(item.alert.id, false)
  // What was just taught may settle others from the same place.
  void fileSure().catch(() => 0)
  return added
}

/** The alert is the entry already logged by hand: tie them together so neither shows again. */
export async function linkToExisting(item: InboxItem): Promise<void> {
  if (!item.match?.id) return
  const matchId = item.match.id
  await lifeRepo().transact(async () => {
    await setCaptureId(matchId, item.alert.id)
    if (item.paired.length > 0) await dismiss(item.paired.map((a) => a.id))
  })
}

/** Skips the alert, and the other alert of a card payment with it. */
export async function skipAlert(item: InboxItem): Promise<void> {
  await dismiss([item.alert.id, ...item.paired.map((a) => a.id)])
}

/** Undoes a skip. */
export async function unskipAlert(item: InboxItem): Promise<void> {
  const ids = new Set([item.alert.id, ...item.paired.map((a) => a.id)])
  const dismissed = ((await ensureSettings()).captureDismissed ?? []).filter((id) => !ids.has(id))
  await updateSettings({ captureDismissed: dismissed })
}
