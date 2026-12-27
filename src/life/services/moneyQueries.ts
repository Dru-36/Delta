/**
 * Live reads for the Money screens. Each hook is a useLiveQuery over Delta's tables, so a screen
 * updates when an entry, account, category or plan changes (here or from sync). A hook returns
 * undefined until its first read.
 * useMoneyData (accounts with derived balances, categories, month plans, entries, settings),
 * useTransaction, usePlannedLine (the spend line a planned day opened on), useTrainingDates (dates a
 * workout was done, for the cross-insight), useCaptureInbox (fetched alerts turned into items).
 */
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addDays, toLocalDate } from '../../domain/dates'
import { buildInbox, type InboxItem, type RawAlert } from '../features/finance/capture/inbox'
import type {
  Account,
  AppSettings,
  BudgetMonth,
  Category,
  Transaction,
} from '../features/finance/types'
import {
  allAccounts,
  allBudgetRows,
  allCategories,
  allTransactions,
  getTransaction,
  withBalances,
} from './moneyData'
import {
  captureSnapshot,
  refreshCapture,
  subscribeCapture,
  type CaptureState,
} from './moneyCapture'
import { getSettings } from './settings'
import { getDay, isLive, lifeDb } from './store'

export interface MoneyData {
  /** Active accounts with their ledger balances: cash, bank, owed to me, cards. */
  accounts: Account[]
  /** Archived accounts, with balances. */
  archived: Account[]
  categories: Category[]
  budgetRows: BudgetMonth[]
  transactions: Transaction[]
  settings: AppSettings
}

/** Everything the Money screens read, in one live query. */
export function useMoneyData(): MoneyData | undefined {
  return useLiveQuery(async () => {
    const [accounts, categories, budgetRows, transactions, settings] = await Promise.all([
      allAccounts(),
      allCategories(),
      allBudgetRows(),
      allTransactions(),
      getSettings(),
    ])
    const all = withBalances(accounts, transactions)
    return {
      accounts: all.filter((a) => !a.archivedAt),
      archived: all.filter((a) => a.archivedAt),
      categories,
      budgetRows,
      transactions,
      settings,
    }
  }, [])
}

/** One live entry; null when it is gone. */
export function useTransaction(id: string | undefined): Transaction | null | undefined {
  return useLiveQuery(async () => (id ? ((await getTransaction(id)) ?? null) : null), [id])
}

/** The spend line the day was planned with (paise), or null when the day was not planned. */
export function usePlannedLine(date: string): number | null | undefined {
  return useLiveQuery(async () => {
    const day = await getDay(date)
    return day?.planAt ? day.safeToSpendPaise : null
  }, [date])
}

/** Local dates from one day to another (both included) with a finished workout. */
export function useTrainingDates(from: string, to: string): Set<string> | undefined {
  return useLiveQuery(async () => {
    const rows = await lifeDb()
      .workout_session.where('started_at')
      .between(addDays(from, -1), `${addDays(to, 1)}T23:59:59.999Z`, true, true)
      .toArray()
    const dates = new Set<string>()
    // started_at is UTC; widen the read by a day each side and keep the local dates in range.
    for (const row of rows.filter(isLive)) {
      if (!row.finished_at) continue
      const date = toLocalDate(new Date(row.started_at))
      if (date >= from && date <= to) dates.add(date)
    }
    return dates
  }, [from, to])
}

/** A fetch younger than this is reused when another screen opens. */
const STALE_MS = 45_000
/** While the app is open and visible, check this often. */
const POLL_MS = 2 * 60_000

export interface CaptureInbox {
  enabled: boolean
  /** Every collected alert, handled or not. */
  alerts: RawAlert[]
  items: InboxItem[]
  status: CaptureState['status']
  error: string | null
  fetchedAt: number
  refresh: () => void
}

/**
 * The capture inbox as screens see it: alerts collected when a screen showing them opens, when the
 * app comes back to the foreground and every couple of minutes while open, turned into items
 * against the live ledger.
 */
export function useCaptureInbox(data: MoneyData | undefined): CaptureInbox {
  const url = data?.settings.captureUrl?.trim() || null
  const snapshot = useSyncExternalStore(subscribeCapture, captureSnapshot)

  useEffect(() => {
    if (!url) return
    const check = () => {
      const now = captureSnapshot()
      if (document.visibilityState === 'hidden' || now.status === 'loading') return
      if (now.url === url && Date.now() - now.fetchedAt < STALE_MS) return
      void refreshCapture(url).catch(() => undefined)
    }
    check()
    const timer = window.setInterval(check, POLL_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
    }
  }, [url])

  const items = useMemo(
    () =>
      url && data && snapshot.url === url
        ? buildInbox(
            snapshot.alerts,
            data.transactions,
            [...data.accounts, ...data.archived],
            data.settings,
            data.categories,
          )
        : [],
    [url, snapshot, data],
  )

  return {
    enabled: Boolean(url),
    alerts: url && snapshot.url === url ? snapshot.alerts : [],
    items,
    status: snapshot.status,
    error: snapshot.error,
    fetchedAt: snapshot.fetchedAt,
    refresh: () => {
      if (url) void refreshCapture(url).catch(() => undefined)
    },
  }
}
