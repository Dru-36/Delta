/** What the sorting screen says and lists, from the ledger and the waiting alerts (pure, tested). */
import type { InboxItem } from '../../life/features/finance/capture/inbox'
import { looseEntries } from '../../life/features/finance/capture/sorter'
import type { Transaction } from '../../life/features/finance/types'

const WORDS = [
  'All sorted',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
]

/** "Three to sort", "All sorted", "14 to sort". */
export const sortTitle = (left: number): string =>
  left === 0 ? WORDS[0]! : `${WORDS[left] ?? left} to sort`

export interface SortLists {
  /** Payments from the bank that need a category (or an account). */
  asking: InboxItem[]
  /** Logged payments that still have no category. */
  loose: Transaction[]
  /** Everything else the bank reported: card bills, transfers, money in, money back, unreadable. */
  other: InboxItem[]
  /** The day's payments that came from the bank and have a category. */
  filed: Transaction[]
  /** The day's payments the owner logged. */
  added: Transaction[]
  /** How many things wait for the owner. */
  left: number
  /** Payments made on the day, sorted or not. */
  payments: number
}

const newest = (a: Transaction, b: Transaction) => b.createdAt.localeCompare(a.createdAt)

const isPlainPayment = (item: InboxItem) =>
  item.parsed !== null && item.kind === 'expense' && item.replaces.length === 0

/** The sorting screen's lists for a day. */
export function sortLists(
  items: InboxItem[],
  transactions: Transaction[],
  date: string,
  today: string,
): SortLists {
  const asking = items.filter(isPlainPayment)
  const other = items.filter((item) => !isPlainPayment(item))
  const loose = looseEntries(transactions, today)
  const day = transactions
    .filter((tx) => tx.date === date && tx.kind === 'expense' && !tx.adjustment)
    .sort(newest)
  const sorted = day.filter((tx) => tx.categoryId)
  return {
    asking,
    loose,
    other,
    filed: sorted.filter((tx) => tx.captureId),
    added: sorted.filter((tx) => !tx.captureId),
    left: asking.length + loose.length + other.length,
    payments: day.length + asking.filter((item) => item.date === date).length,
  }
}

/** "8 payments today · 5 filed". `when` is "today" or "on 25 Dec". */
export function sortSubLine(lists: SortLists, when: string): string {
  if (lists.payments === 0) return `No payments ${when}`
  const filed = lists.filed.length + lists.added.length
  return `${lists.payments} ${lists.payments === 1 ? 'payment' : 'payments'} ${when} · ${filed} filed`
}

/** How many things wait to be sorted, for the badge lines on Today and Money. */
export const toSortCount = (
  items: InboxItem[],
  transactions: Transaction[],
  today: string,
): number => items.length + looseEntries(transactions, today).length

export const toSortLine = (n: number): string => `${n} ${n === 1 ? 'payment' : 'payments'} to sort`
