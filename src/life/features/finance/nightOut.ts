/**
 * Nights out from Money: a day with Alcohol, Entertainment or Going out spend (or a film, a
 * party or a bar under Fun, or Drinks under Food & Drinks). Pure; shared by Ask (what nights out cost), the evening review's guess and a
 * habit's "Why it slipped".
 */
import { spendDelta } from './ledger'
import type { Category, Transaction } from './types'

/** Fun holds nights out and games alike, so there the label or the name has to say which. */
const NIGHT_LABELS = new Set(['movies', 'parties & events'])
const NIGHT_WORDS =
  /\b(movies?|cinema|bookmyshow|pvr|inox|concert|party|club|pub|bar|drinks|cocktails?)\b/i

const NIGHT_CATEGORIES = new Set(['alcohol', 'entertainment', 'going out'])
const key = (s: string) => s.trim().toLowerCase()

/** Spend that makes a day a night out. */
export function isNightSpend(
  tx: Pick<Transaction, 'labels'> & { note?: string },
  catName: string | undefined,
): boolean {
  const cat = key(catName ?? '')
  if (NIGHT_CATEGORIES.has(cat)) return true
  if (cat === 'fun')
    return (
      (tx.labels ?? []).some((l) => NIGHT_LABELS.has(key(l))) || NIGHT_WORDS.test(tx.note ?? '')
    )
  return cat === 'food & drinks' && (tx.labels ?? []).some((l) => key(l) === 'drinks')
}

/** Dates from `from` to `to` (both included) with night-out spend. */
export function nightOutDates(
  transactions: Transaction[],
  categories: Category[],
  from: string,
  to: string,
): Set<string> {
  const names = new Map(categories.filter((c) => c.id != null).map((c) => [c.id as string, c.name]))
  const out = new Set<string>()
  for (const tx of transactions) {
    const date = tx.date.slice(0, 10)
    if (date < from || date > to || tx.kind !== 'expense' || spendDelta(tx) === 0) continue
    if (isNightSpend(tx, tx.categoryId ? names.get(tx.categoryId) : undefined)) out.add(date)
  }
  return out
}
