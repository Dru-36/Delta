/**
 * Labels
 * ------
 * Free-form tags on money entries ("Goa trip", "Swiggy"). Names keep the
 * casing they were first typed in but match case-insensitively. The owner's
 * registry lives in settings (`moneyLabels`); labels that only exist on
 * transactions still show up. Pure helpers here; writes are in labelService.ts.
 */

import type { AppSettings, CategoryGroup, Transaction } from './types'

type Registry = NonNullable<AppSettings['moneyLabels']>

/** The marker label that can sit on any entry in addition to its category label. */
export const UNNECESSARY = 'Unnecessary'

/** Trims and collapses inner whitespace. */
export function normalizeLabel(name: string): string {
  return name.replace(/\s+/g, ' ').trim()
}

/** Case-insensitive key for matching labels. */
export function labelKey(name: string): string {
  return normalizeLabel(name).toLowerCase()
}

/** A tag set by hand on an entry ("#Portugal", or "-#Portugal" taken off), kept with its labels (tags.ts). */
export const isTagMark = (label: string): boolean => /^-?#/.test(label.trim())

/** Union of two label lists, deduped case-insensitively, keeping the first casing seen. */
export function mergeLabels(a: readonly string[] = [], b: readonly string[] = []): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of [...a, ...b]) {
    const name = normalizeLabel(raw)
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out
}

export interface LabelInfo {
  name: string
  group?: CategoryGroup
  /** Number of transactions carrying it. */
  count: number
}

/** Registry labels plus labels seen on transactions; the registry's name and group win. Sorted by name. */
export function allLabels(
  settings: Pick<AppSettings, 'moneyLabels'> | undefined,
  transactions: Pick<Transaction, 'labels'>[],
): LabelInfo[] {
  const map = new Map<string, LabelInfo>()
  for (const entry of settings?.moneyLabels ?? []) {
    const name = normalizeLabel(entry.name)
    if (!name) continue
    const key = name.toLowerCase()
    if (!map.has(key))
      map.set(key, { name, ...(entry.group ? { group: entry.group } : {}), count: 0 })
  }
  for (const tx of transactions) {
    for (const raw of mergeLabels(tx.labels)) {
      if (isTagMark(raw)) continue
      const key = raw.toLowerCase()
      const hit = map.get(key)
      if (hit) hit.count += 1
      else map.set(key, { name: raw, count: 1 })
    }
  }
  return [...map.values()].sort((x, y) => x.name.localeCompare(y.name))
}

/** A note reduced to its merchant: lowercase, " - ..." suffix dropped, digits/punctuation removed. */
export function merchantKey(note: string): string {
  return note
    .toLowerCase()
    .split(' - ')[0]!
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface LabelSuggestion {
  merchant: string
  count: number
  total: number
}

/** Merchants seen at least `minCount` times with no label on any of their entries. Biggest total first. */
export function suggestLabels(
  transactions: Pick<Transaction, 'note' | 'labels' | 'amount' | 'kind' | 'adjustment'>[],
  minCount = 3,
): LabelSuggestion[] {
  const groups = new Map<string, { count: number; total: number; labelled: boolean }>()
  for (const tx of transactions) {
    if (tx.kind !== 'expense' || tx.adjustment) continue
    const merchant = merchantKey(tx.note ?? '')
    if (!merchant) continue
    const row = groups.get(merchant) ?? { count: 0, total: 0, labelled: false }
    row.count += 1
    row.total += tx.amount
    if (tx.labels?.some((l) => !isTagMark(l))) row.labelled = true
    groups.set(merchant, row)
  }
  return [...groups.entries()]
    .filter(([, row]) => row.count >= minCount && !row.labelled)
    .map(([merchant, row]) => ({ merchant, count: row.count, total: row.total }))
    .sort((x, y) => y.total - x.total)
}

/** Registry helpers used by the service (pure so they are testable). Entries are keyed by (category, name). */
export function registryWith(
  registry: Registry | undefined,
  name: string,
  group?: CategoryGroup,
  categoryId?: string | null,
): Registry {
  const clean = normalizeLabel(name)
  const cat = categoryId ?? null
  const rest = (registry ?? []).filter(
    (entry) =>
      !((entry.categoryId ?? null) === cat && labelKey(entry.name) === clean.toLowerCase()),
  )
  return [
    ...rest,
    { name: clean, ...(cat ? { categoryId: cat } : {}), ...(group ? { group } : {}) },
  ]
}

/** True for the "Unnecessary" marker  (case-insensitive). */
export function isUnnecessary(label: string): boolean {
  return labelKey(label) === UNNECESSARY.toLowerCase()
}

/** The entry's category label: its first label that is not the Unnecessary marker. */
export function entryLabel(tx: Pick<Transaction, 'labels'>): string | null {
  for (const raw of tx.labels ?? []) {
    const name = normalizeLabel(raw)
    if (name && !isUnnecessary(name) && !isTagMark(name)) return name
  }
  return null
}

export function isMarkedUnnecessary(tx: Pick<Transaction, 'labels'>): boolean {
  return (tx.labels ?? []).some(isUnnecessary)
}

export interface CategoryLabel {
  name: string
  count: number
  /** Latest ISO date an entry carried it ("" when none). */
  lastUsed: string
}

/**
 * Labels of one category: registry labels with that categoryId plus labels
 * seen on its entries (never the Unnecessary marker, never a retired label). Most used first, then name.
 */
export function labelsForCategory(
  settings: Pick<AppSettings, 'moneyLabels'> | undefined,
  transactions: Pick<Transaction, 'labels' | 'categoryId' | 'date'>[],
  categoryId: string | null,
): CategoryLabel[] {
  const map = new Map<string, CategoryLabel>()
  // Retired labels stay on old entries but are no longer offered.
  const retired = new Set<string>()
  for (const entry of settings?.moneyLabels ?? []) {
    const name = normalizeLabel(entry.name)
    if (
      !name ||
      isUnnecessary(name) ||
      (entry.categoryId ?? null) !== categoryId ||
      entry.categoryId == null
    )
      continue
    const key = name.toLowerCase()
    if (entry.retired) {
      retired.add(key)
      continue
    }
    if (!map.has(key)) map.set(key, { name, count: 0, lastUsed: '' })
  }
  for (const tx of transactions) {
    if ((tx.categoryId ?? null) !== categoryId) continue
    for (const raw of mergeLabels(tx.labels)) {
      if (isUnnecessary(raw) || isTagMark(raw)) continue
      const key = raw.toLowerCase()
      if (retired.has(key)) continue
      const hit = map.get(key) ?? { name: raw, count: 0, lastUsed: '' }
      hit.count += 1
      if (tx.date > hit.lastUsed) hit.lastUsed = tx.date
      map.set(key, hit)
    }
  }
  return [...map.values()].sort((x, y) => y.count - x.count || x.name.localeCompare(y.name))
}

export interface RetiredLabel {
  name: string
  /** Entries of the category still carrying it. */
  count: number
}

/** Labels of one category the owner retired: kept on old entries, not offered when logging. Most used first. */
export function retiredLabelsForCategory(
  settings: Pick<AppSettings, 'moneyLabels'> | undefined,
  transactions: Pick<Transaction, 'labels' | 'categoryId'>[],
  categoryId: string | null,
): RetiredLabel[] {
  const out: RetiredLabel[] = []
  const seen = new Set<string>()
  for (const entry of settings?.moneyLabels ?? []) {
    const name = normalizeLabel(entry.name)
    const key = name.toLowerCase()
    if (!name || !entry.retired || isUnnecessary(name) || seen.has(key)) continue
    if ((entry.categoryId ?? null) !== categoryId || categoryId == null) continue
    seen.add(key)
    const count = transactions.filter(
      (tx) =>
        (tx.categoryId ?? null) === categoryId &&
        mergeLabels(tx.labels).some((l) => l.toLowerCase() === key),
    ).length
    out.push({ name, count })
  }
  return out.sort((x, y) => y.count - x.count || x.name.localeCompare(y.name))
}

/** The registry with one category label marked retired (or brought back). Adds the entry when the registry never listed it. */
export function registryWithRetired(
  registry: Registry | undefined,
  categoryId: string,
  name: string,
  retired: boolean,
): Registry {
  const clean = normalizeLabel(name)
  const key = clean.toLowerCase()
  const list = registry ?? []
  const hit = list.some(
    (entry) => (entry.categoryId ?? null) === categoryId && labelKey(entry.name) === key,
  )
  if (!hit) return retired ? [...list, { name: clean, categoryId, retired: true }] : [...list]
  return list.map((entry) => {
    if ((entry.categoryId ?? null) !== categoryId || labelKey(entry.name) !== key) return entry
    const { retired: _old, ...rest } = entry
    return retired ? { ...rest, retired: true } : rest
  })
}
