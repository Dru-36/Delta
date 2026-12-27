/**
 * Tags
 * ----
 * A category says what was bought; a tag says what it was for ("Portugal", "Wedding"), across
 * categories. The owner's tags live in settings (`moneyTags`). One with dates carries every
 * everyday payment made in them by itself: that is worked out when reading, never written, so
 * changing the dates changes the payments at once. Only what the owner sets by hand is stored, as a
 * mark among the entry's labels: "#Portugal" puts it on, "-#Portugal" takes it off.
 * Pure; writes are in services/moneyTags.ts.
 */
import { findCategory, isApartCategory } from './capture/sorter'
import { isTagMark, labelKey, normalizeLabel } from './labels'
import { spendDelta } from './ledger'
import type { Category, MoneyTag, Transaction } from './types'

export const MAX_TAG_NAME = 24

export const tagKey = labelKey
const onMark = (name: string) => `#${normalizeLabel(name)}`
const offMark = (name: string) => `-#${normalizeLabel(name)}`
const same = (a: string, b: string) => labelKey(a) === labelKey(b)

export const findTag = (tags: MoneyTag[] | undefined, name: string | null): MoneyTag | undefined =>
  name ? tags?.find((t) => same(t.name, name)) : undefined

/** Newest first: the trip being planned or just taken is the one wanted. */
export const sortedTags = (tags: MoneyTag[] | undefined): MoneyTag[] =>
  [...(tags ?? [])].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || a.name.localeCompare(b.name),
  )

/** What stops a tag being saved, in plain words, or null. `was` is its name before an edit. */
export function tagProblem(
  tag: { name: string; from?: string; to?: string },
  tags: MoneyTag[] | undefined,
  categories: Pick<Category, 'name'>[],
  was?: string,
): string | null {
  const name = normalizeLabel(tag.name)
  if (!name) return 'Give the tag a name.'
  if (name.length > MAX_TAG_NAME) return `Keep the name to ${MAX_TAG_NAME} characters.`
  if (!/\p{L}/u.test(name) || name.includes('#')) return 'Use letters in the name, without a #.'
  if (same(name, 'Avoidable') || same(name, 'Unnecessary'))
    return 'Avoidable is already on every payment.'
  if (categories.some((c) => same(c.name, name)))
    return `${name} is already a category. Pick another name.`
  if (tags?.some((t) => same(t.name, name) && !(was && same(t.name, was))))
    return `You already have a tag called ${name}.`
  if (Boolean(tag.from) !== Boolean(tag.to)) return 'Add both days, or neither.'
  if (tag.from && tag.to && tag.from > tag.to) return 'The last day is before the first.'
  return null
}

/** Bills that would have come anyway, trip or not. */
const REGULAR = ['House bills', 'Subscriptions']

/** The ids of categories a tag's dates never pick up: regular bills, loans, investments. */
export function untaggedCategories(categories: Category[]): Set<string> {
  const regular = new Set(REGULAR.map((n) => findCategory(n, categories)?.id))
  return new Set(
    categories.filter((c) => c.id && (isApartCategory(c) || regular.has(c.id))).map((c) => c.id!),
  )
}

type Taggable = Pick<
  Transaction,
  'date' | 'kind' | 'categoryId' | 'labels' | 'adjustment' | 'recurring'
>

/** Payments and money back can carry a tag; moves, income and balance fixes can't. */
export const canTag = (tx: Pick<Transaction, 'kind' | 'adjustment'>): boolean =>
  (tx.kind === 'expense' || tx.kind === 'refund') && !tx.adjustment

/** Whether the tag's dates put it on this entry. Money back may be for anything, so it is by hand. */
export const inTagDates = (tx: Taggable, tag: MoneyTag, untagged: Set<string>): boolean =>
  Boolean(tag.from && tag.to) &&
  tx.kind === 'expense' &&
  !tx.adjustment &&
  !tx.recurring &&
  tx.date >= tag.from! &&
  tx.date <= tag.to! &&
  !(tx.categoryId && untagged.has(tx.categoryId))

/** Whether an entry carries the tag: the owner's own mark first, then the dates. */
export function hasTag(tx: Taggable, tag: MoneyTag, untagged: Set<string>): boolean {
  if (!canTag(tx)) return false
  const marks = tx.labels ?? []
  if (marks.some((l) => same(l, offMark(tag.name)))) return false
  return marks.some((l) => same(l, onMark(tag.name))) || inTagDates(tx, tag, untagged)
}

/** The entry's labels with the tag put on or taken off, storing a mark only where the dates differ. */
export function labelsWithTag(
  tx: Taggable,
  tag: MoneyTag,
  on: boolean,
  untagged: Set<string>,
): string[] {
  const rest = (tx.labels ?? []).filter(
    (l) => !same(l, onMark(tag.name)) && !same(l, offMark(tag.name)),
  )
  if (on === inTagDates(tx, tag, untagged)) return rest
  return [...rest, on ? onMark(tag.name) : offMark(tag.name)]
}

/** The labels with a tag's marks renamed, or dropped when `next` is null. */
export function relabelTag(labels: string[], name: string, next: string | null): string[] {
  return labels.flatMap((l) => {
    if (same(l, onMark(name))) return next ? [onMark(next)] : []
    if (same(l, offMark(name))) return next ? [offMark(next)] : []
    return [l]
  })
}

/** Labels that belong to the entry whatever its category: Avoidable is handled by the caller. */
export const tagMarks = (labels: string[] | undefined): string[] => (labels ?? []).filter(isTagMark)

/** Every entry with the tag, newest first. */
export function taggedEntries(
  transactions: Transaction[],
  tag: MoneyTag,
  categories: Category[],
): Transaction[] {
  const untagged = untaggedCategories(categories)
  return transactions
    .filter((tx) => hasTag(tx, tag, untagged))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
}

export interface TagSummary {
  /** Paise, money back taken off. */
  total: number
  count: number
  byCategory: { name: string; total: number }[]
  /** Only for a tag with dates that have begun. */
  days: { away: number; outside: number; perDay: number; count: number } | null
}

const nextDay = 86_400_000
const dayCount = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / nextDay) + 1

export function tagSummary(
  entries: Transaction[],
  tag: MoneyTag,
  categories: Category[],
  today: string,
): TagSummary {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  const sum = (txs: Transaction[]) => txs.reduce((s, tx) => s + spendDelta(tx), 0)
  const totals = new Map<string, number>()
  for (const tx of entries) {
    const name = (tx.categoryId && names.get(tx.categoryId)) || 'No category'
    totals.set(name, (totals.get(name) ?? 0) + spendDelta(tx))
  }
  const total = sum(entries)
  let days: TagSummary['days'] = null
  if (tag.from && tag.to && tag.from <= today) {
    const away = sum(entries.filter((tx) => tx.date >= tag.from! && tx.date <= tag.to!))
    // While the trip is on, the days so far.
    const n = dayCount(tag.from, tag.to < today ? tag.to : today)
    days = { away, outside: total - away, perDay: Math.round(away / n), count: n }
  }
  return {
    total,
    count: entries.length,
    byCategory: [...totals]
      .map(([name, t]) => ({ name, total: t }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    days,
  }
}

/**
 * Payments that may belong to a tag but its dates don't reach: made before its first day (any day
 * without dates), in the last `withinDays` before it. Trips first, then newest.
 */
export function earlierPayments(
  transactions: Transaction[],
  tag: MoneyTag,
  categories: Category[],
  today: string,
  withinDays = 365,
): Transaction[] {
  const untagged = untaggedCategories(categories)
  const trips = findCategory('Trips', categories)?.id
  const start = tag.from && tag.from < today ? tag.from : today
  const oldest = new Date(Date.parse(`${start}T00:00Z`) - withinDays * nextDay)
    .toISOString()
    .slice(0, 10)
  const first = (tx: Transaction) => Number(trips !== undefined && tx.categoryId === trips)
  return transactions
    .filter(
      (tx) =>
        tx.kind === 'expense' &&
        canTag(tx) &&
        !(tx.categoryId && untagged.has(tx.categoryId)) &&
        tx.date >= oldest &&
        tx.date <= today &&
        (!tag.from || tx.date < tag.from),
    )
    .sort(
      (a, b) =>
        first(b) - first(a) ||
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt),
    )
}

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

export interface HashWords {
  /** The line without its tags. */
  line: string
  /** Names of the owner's tags in it. */
  tags: string[]
  /** Names of tags that don't exist yet. */
  fresh: string[]
}

/**
 * Tags typed into a one-line entry: "240 lunch cash #portugal". "#srilanka" and "#sri-lanka" both
 * find Sri Lanka. A # before a category's name is just the category, and "#12" is a number.
 */
export function readHashtags(
  line: string,
  tags: MoneyTag[] | undefined,
  categories: Pick<Category, 'name'>[],
): HashWords {
  const found = new Map<string, string>()
  const fresh = new Map<string, string>()
  const rest = line.replace(
    /(^|\s)#([\p{L}\p{N}_-]*\p{L}[\p{L}\p{N}_-]*)/gu,
    (_all, before: string, word: string) => {
      const known = tags?.find((t) => squash(t.name) === squash(word))
      if (known) {
        found.set(tagKey(known.name), known.name)
        return before
      }
      const spaced = normalizeLabel(word.replace(/[_-]+/g, ' '))
      const name = spaced.slice(0, 1).toUpperCase() + spaced.slice(1)
      if (tagProblem({ name }, tags, categories)) return `${before}${spaced}`
      fresh.set(tagKey(name), name)
      return before
    },
  )
  return {
    line: found.size + fresh.size > 0 ? rest.replace(/\s+/g, ' ').trim() : rest,
    tags: [...found.values()],
    fresh: [...fresh.values()],
  }
}
