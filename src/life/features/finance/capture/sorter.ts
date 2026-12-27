/**
 * Sorting payments into categories, with no typing and no AI.
 *
 * Three steps, first match wins:
 *  1. The same place before: when the last few payments there all went to one category, that one.
 *     When they disagree, ask.
 *  2. Everyday words in the name ("petrol", "pharmacy", "biryani").
 *  3. Otherwise ask, with three likely categories first (where payments of about this size went).
 *
 * Only the twelve everyday categories are offered when picking; loans, investments, money lent and
 * income stay out of the way. Each everyday category also answers to the older, longer names it
 * replaces, so this works the same before and after a ledger's categories are merged.
 * Pure: what to do with a sure or unsure payment is in services/moneyCapture.ts.
 */
import { merchantKey } from '../labels'
import { APART_CATEGORIES } from '../spendingMap'
import type { Category, Transaction } from '../types'

interface Everyday {
  name: string
  /** Older names this category takes the place of. */
  was: string[]
}

/** The everyday categories, in the order they are offered. */
export const EVERYDAY_CATEGORIES: Everyday[] = [
  { name: 'Food', was: ['Food & Drinks', 'Food & dining'] },
  { name: 'Groceries', was: ['Groceries & supplies', 'Groceries & Home'] },
  { name: 'Healthy food & supplements', was: [] },
  { name: 'Alcohol', was: [] },
  { name: 'Transport', was: [] },
  { name: 'House bills', was: ['Bills & utilities'] },
  { name: 'Subscriptions', was: ['Subscriptions & memberships'] },
  { name: 'Family', was: [] },
  { name: 'Health & self-care', was: ['Self-care', 'Health & Fitness'] },
  { name: 'Fun', was: ['Entertainment', 'Hobbies & sports', 'Going out'] },
  { name: 'Shopping', was: ['Clothes & shoes', 'Gadgets', 'Gifts & occasions'] },
  { name: 'Trips', was: ['Travel'] },
]

const low = (s: string) => s.trim().toLowerCase()
const APART = new Set([...APART_CATEGORIES, 'Commitments'].map(low))
const NEVER = new Set(['not logged', 'untracked'])

const everydayOf = (name: string): number =>
  EVERYDAY_CATEGORIES.findIndex(
    (e) => low(e.name) === low(name) || e.was.some((w) => low(w) === low(name)),
  )

const isSpending = (c: Category) => c.id != null && c.kind !== 'income'
export const isApartCategory = (c: Pick<Category, 'name' | 'apart'>): boolean =>
  c.apart ?? APART.has(low(c.name))

/** The categories offered when sorting: everyday ones in their order, then the owner's own. */
export function pickerCategories(categories: Category[]): Category[] {
  const rank = (c: Category) => {
    const at = everydayOf(c.name)
    return at === -1 ? EVERYDAY_CATEGORIES.length : at
  }
  return categories
    .filter((c) => isSpending(c) && !isApartCategory(c) && !NEVER.has(low(c.name)))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

/** Money that isn't day-to-day spending (Loan EMI, Investments, Money lent), offered last. */
export const apartCategories = (categories: Category[]): Category[] =>
  categories.filter((c) => isSpending(c) && isApartCategory(c))

/**
 * The live category for a name: that name, else the everyday category that took its place, else an
 * older name of it. `first` is tried before the general older names ("Gadgets" for a charger).
 */
export function findCategory<T extends { name: string }>(
  name: string,
  categories: T[],
  first?: string,
): T | undefined {
  const named = (n: string | undefined) =>
    n ? categories.find((c) => low(c.name) === low(n)) : undefined
  const everyday = EVERYDAY_CATEGORIES[everydayOf(name)]
  return (
    named(name) ??
    named(first) ??
    named(everyday?.name) ??
    everyday?.was.map(named).find((c) => c !== undefined)
  )
}

/** [category, the older category these words belonged to, the words]. The first match wins. */
const WORDS: [string, string | undefined, string][] = [
  ['Family', undefined, 'amma appa mom mum dad papa mother father'],
  [
    'Transport',
    undefined,
    'petrol fuel diesel hpcl bpcl iocl auto cab taxi uber ola rapido shuttle metro parking fastag toll tyre tyres puncture',
  ],
  ['House bills', undefined, 'rent electricity water broadband wifi'],
  [
    'Subscriptions',
    undefined,
    'subscription membership gym netflix spotify hotstar prime youtube pass',
  ],
  [
    'Trips',
    undefined,
    'airbnb hotel oyo makemytrip goibibo irctc redbus indigo flight flights hostel',
  ],
  [
    'Groceries',
    undefined,
    'instamart blinkit zepto bigbasket mart supermarket dmart grocery groceries kirana vegetables milk',
  ],
  [
    'Healthy food & supplements',
    'Self-care',
    'supplement supplements whey protein creatine electrolyte electrolytes',
  ],
  [
    'Health & self-care',
    undefined,
    'pharmacy medicals medical medicine medicines apollo pharmeasy hospital clinic dentist salon haircut wellness skincare',
  ],
  [
    'Alcohol',
    undefined,
    'bar pub brewery brewing wines liquor beer beers whisky cocktail cocktails',
  ],
  ['Fun', 'Entertainment', 'movie movies bookmyshow pvr inox cinema concert party'],
  [
    'Fun',
    'Hobbies & sports',
    'valorant steam playstation playo badminton cricket football turf bowling',
  ],
  ['Shopping', 'Clothes & shoes', 'textile textiles myntra ajio zara zudio shoes clothes shirt'],
  ['Shopping', 'Gadgets', 'croma charger headphones'],
  ['Shopping', 'Gifts & occasions', 'jewellery ring gift gifts'],
  ['Shopping', 'Clothes & shoes', 'amazon flipkart'],
  [
    'Food',
    undefined,
    'restaurant cafe coffee tea chai lunch dinner breakfast brunch snack snacks biryani biriyani dosa idli tiffin tiffins chaat chaats samosa pav vada juice sweets sweet bakery waffle waffles froyo pizza burger kfc dominos swiggy zomato food foods eat bites',
  ],
]
const LOOKUP = WORDS.map(([name, was, words]) => ({ name, was, words: words.split(' ') }))

const tokens = (text: string) => text.toLowerCase().match(/[a-z]+/g) ?? []

/** The category everyday words in a name point to, if the ledger has it. */
export function categoryByWords(text: string, categories: Category[]): Category | undefined {
  const found = tokens(text)
  const spending = categories.filter(isSpending)
  for (const { name, was, words } of LOOKUP) {
    // A long word also matches with an ending ("restaurants").
    if (found.some((t) => words.some((w) => t === w || (w.length >= 6 && t.startsWith(w)))))
      return findCategory(name, spending, was)
  }
  return undefined
}

/** How many of the latest payments at a place must agree. */
const AGREE = 3

const newest = (a: Transaction, b: Transaction) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)

/** The same place: the same name, or one is the other with more words after it. */
function samePlace(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 5) return false
  return a.startsWith(`${b} `) || b.startsWith(`${a} `)
}

export interface Sorted {
  /** The category to file under without asking, or null when the owner should say. */
  sure: string | null
  /** Three likely categories, best first, for when it asks. */
  likely: string[]
}

/** Where a payment belongs: surely, or the three likeliest places. `amount` is paise. */
export function sortPayment(
  name: string,
  amount: number,
  history: Transaction[],
  categories: Category[],
): Sorted {
  const byId = new Map(categories.filter(isSpending).map((c) => [c.id as string, c]))
  const past = history
    .filter((tx) => {
      const cat = tx.categoryId ? byId.get(tx.categoryId) : undefined
      return tx.kind === 'expense' && !tx.adjustment && cat && !NEVER.has(low(cat.name))
    })
    .sort(newest)

  const key = merchantKey(name)
  const here = key
    ? past.filter((tx) => {
        const other = merchantKey(tx.note)
        return other && samePlace(key, other)
      })
    : []
  const latest = here.slice(0, AGREE).map((tx) => tx.categoryId as string)
  const agreed = latest.length > 0 && new Set(latest).size === 1
  const sure = agreed
    ? latest[0]!
    : here.length > 0
      ? null
      : (categoryByWords(name, categories)?.id ?? null)

  const before = sure && !latest.includes(sure) ? [sure] : latest
  return { sure, likely: likelyCategories(amount, before, past, categories) }
}

/** Places it went before, then where payments of about this size go, then the everyday order. */
function likelyCategories(
  amount: number,
  before: string[],
  past: Transaction[],
  categories: Category[],
): string[] {
  const offered = pickerCategories(categories).map((c) => c.id as string)
  const score = new Map<string, number>()
  for (const tx of past) {
    const gap = Math.log((amount + 100) / (tx.amount + 100))
    const id = tx.categoryId as string
    score.set(id, (score.get(id) ?? 0) + Math.exp(-(gap * gap) / 0.5))
  }
  const bySize = offered.filter((id) => score.has(id)).sort((a, b) => score.get(b)! - score.get(a)!)
  return [
    ...new Set([...before.filter((id) => offered.includes(id)), ...bySize, ...offered]),
  ].slice(0, 3)
}

/** How long an entry left without a category keeps asking. */
const LOOSE_DAYS = 14

/** Logged payments that still have no category, from the last two weeks, newest first. */
export function looseEntries(transactions: Transaction[], today: string): Transaction[] {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number]
  const at = new Date(y, m - 1, d - LOOSE_DAYS)
  const from = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
  return transactions
    .filter(
      (tx) =>
        tx.kind === 'expense' &&
        !tx.adjustment &&
        !tx.categoryId &&
        tx.date >= from &&
        tx.date <= today,
    )
    .sort(newest)
}
