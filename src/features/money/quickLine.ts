/** Reading the one-line entry for the Add screen: what to fall back on, and what the full form gets. */
import type { QuickParse } from '../../life/features/finance/capture/quickLog'
import { readHashtags } from '../../life/features/finance/tags'
import type { Account, AppSettings, Category, Transaction } from '../../life/features/finance/types'

/** What the one-line screen hands to the full form. */
export interface FullFormState {
  line: string
  avoidable: boolean
  categoryId: string | null
  /** Tag marks put on or taken off by hand. */
  marks: string[]
}

/** The line as read, with the tags typed in it: the owner's own, and names not made yet. */
export interface LineRead extends QuickParse {
  tags: string[]
  fresh: string[]
}

type Reader = (
  text: string,
  accounts: Account[],
  categories: Category[],
  history: Transaction[],
) => QuickParse

/** The line read as a payment. With no account named it was cash; with no cash account, the first one. */
export function readLine(
  line: string,
  data: {
    accounts: Account[]
    categories: Category[]
    transactions: Transaction[]
    settings?: Pick<AppSettings, 'moneyTags'>
  },
  read: Reader,
): LineRead {
  const spending = data.categories.filter((c) => c.kind !== 'income')
  const typed = readHashtags(line, data.settings?.moneyTags, data.categories)
  const parsed = read(typed.line, data.accounts, spending, data.transactions)
  const usual = data.accounts.find((a) => a.type === 'cash') ?? data.accounts[0]
  return {
    ...parsed,
    accountId: parsed.accountId ?? usual?.id ?? null,
    tags: typed.tags,
    fresh: typed.fresh,
  }
}

export function isFullFormState(state: unknown): state is FullFormState {
  return typeof state === 'object' && state !== null && 'line' in state
}
