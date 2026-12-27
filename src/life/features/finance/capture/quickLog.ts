/**
 * Quick logging
 * -------------
 * Log a by-hand expense (mostly cash) in one line:
 * `parseQuickEntry("240 lunch cash")`: amount, then words; a word naming an
 * account ("cash", "axis", "icici card", "upi") or a category picks it; the rest is
 * the note. The category falls back to what that note was last filed under.
 */

import type { Account, Category, Transaction } from '../types'
import { guessCategory } from './inbox'

export interface QuickParse {
  /** Paise, or null when the line has no number. */
  amount: number | null
  note: string
  accountId: string | null
  categoryId: string | null
}

/** Words that never pick an account on their own. */
const ACCOUNT_FILLER = new Set([
  'account',
  'bank',
  'salary',
  'alternate',
  'utility',
  'credit',
  'the',
  'my',
])

function words(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !ACCOUNT_FILLER.has(word))
}

/** The category a word names: its whole name, then its first word, then any word of it. */
function categoryNamed(word: string, categories: Category[]): Category | undefined {
  return (
    categories.find((row) => row.name.trim().toLowerCase() === word) ??
    categories.find((row) => words(row.name)[0] === word) ??
    categories.find((row) => words(row.name).some((name) => name === word || name.startsWith(word)))
  )
}

export function parseQuickEntry(
  text: string,
  accounts: Account[],
  categories: Category[],
  /** Past entries to file the note by. */
  history: Transaction[] = [],
  /** Past entries that say which card or bank "card" and "upi" mean. */
  used: Transaction[] = history,
): QuickParse {
  const active = accounts.filter((account) => !account.archivedAt)
  let amount: number | null = null
  let accountId: string | null = null
  let categoryId: string | null = null
  const wantsCard = /\bcard\b/i.test(text)
  const wantsUpi = /\bupi\b/i.test(text)
  const rest: string[] = []

  for (const token of text.trim().split(/\s+/).filter(Boolean)) {
    const number = token
      .replace(/^(?:₹|rs\.?|inr)/i, '')
      .replace(/(?:rs|₹|\/-)$/i, '')
      .replace(/,/g, '')
    if (amount == null && /^\d+(?:\.\d{1,2})?$/.test(number)) {
      amount = Math.round(Number(number) * 100)
      continue
    }
    const word = token.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (word === 'card' || word === 'upi') continue
    if (!accountId && word.length >= 3) {
      const named = active.filter((account) => words(account.name).includes(word))
      const pick =
        named.length > 1
          ? named.find((account) => (account.type === 'credit_card') === wantsCard)
          : named[0]
      if (pick?.id) {
        accountId = String(pick.id)
        continue
      }
    }
    if (!categoryId && word.length >= 3) {
      const category = categoryNamed(word, categories)
      if (category?.id) {
        categoryId = String(category.id)
        continue
      }
    }
    rest.push(token)
  }

  // "card" or "upi" alone: the one used last.
  if (!accountId && (wantsCard || wantsUpi)) {
    const type = wantsCard ? 'credit_card' : 'bank'
    const fits = active.filter((account) => account.type === type)
    const last = [...used]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .find((tx) => fits.some((account) => account.id === tx.accountId))
    accountId = last?.accountId ?? (fits[0]?.id as string | undefined) ?? null
  }

  const joined = rest.join(' ')
  const note = joined ? joined[0]!.toUpperCase() + joined.slice(1) : ''
  return {
    amount,
    note,
    accountId,
    categoryId: categoryId ?? (note ? guessCategory(note, history) : null),
  }
}
