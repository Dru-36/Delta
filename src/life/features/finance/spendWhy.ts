/**
 * Why money was spent, and who it was spent with. Pure data and counting, no database.
 *
 * Every new spend (an expense that is not a balance fix) needs a why, picked by the owner
 * each time (never pre-picked). "With whom" is optional. "Avoidable" is the existing
 * Unnecessary marker on the entry's labels, shown as a switch; it is independent of the why.
 * Entries saved before 6 Dec 2026 have no why and are counted apart as "no why".
 */
import { entryLabel, isMarkedUnnecessary } from './labels'
import type { Transaction } from './types'

export type SpendWhy =
  | 'need'
  | 'planned'
  | 'commitment'
  | 'family_home'
  | 'social'
  | 'convenience'
  | 'treat'
  | 'impulse'
  | 'unexpected'

export const SPEND_WHYS: SpendWhy[] = [
  'need',
  'planned',
  'commitment',
  'family_home',
  'social',
  'convenience',
  'treat',
  'impulse',
  'unexpected',
]

export const SPEND_WHY_LABEL: Record<SpendWhy, string> = {
  need: 'Need',
  planned: 'Planned',
  commitment: 'Commitment',
  family_home: 'Family & home',
  social: 'Social',
  convenience: 'Convenience',
  treat: 'Treat',
  impulse: 'Impulse',
  unexpected: 'Unexpected',
}

/** One line on each why, for hints and for Ask Arc's prompt. */
export const SPEND_WHY_HINT: Record<SpendWhy, string> = {
  need: 'Had to: basics, travel to work, medicine',
  planned: 'Decided in advance, in the plan',
  commitment: 'Owed: EMIs, investments, bills',
  family_home: 'For family or the house',
  social: 'Because of plans with people',
  convenience: 'Paid to save time or effort',
  treat: 'A craving or a treat',
  impulse: 'Saw it, wanted it, bought it',
  unexpected: 'Repairs, fines, emergencies',
}

/**
 * The whys that usually hold avoidable spend, drawn red on the Money page.
 * This only colours bars: what counts as Avoidable is always the owner's own switch.
 */
export const RISKY_WHYS: ReadonlySet<SpendWhy> = new Set<SpendWhy>([
  'social',
  'convenience',
  'treat',
  'impulse',
])

export type WithWhom = 'alone' | 'friends' | 'family' | 'colleagues'

export const WITH_WHOM: WithWhom[] = ['alone', 'friends', 'family', 'colleagues']

export const WITH_WHOM_LABEL: Record<WithWhom, string> = {
  alone: 'Alone',
  friends: 'Friends',
  family: 'Family',
  colleagues: 'Colleagues',
}

export function isSpendWhy(value: unknown): value is SpendWhy {
  return typeof value === 'string' && (SPEND_WHYS as string[]).includes(value)
}

export function isWithWhom(value: unknown): value is WithWhom {
  return typeof value === 'string' && (WITH_WHOM as string[]).includes(value)
}

/** True for an entry that must carry a why when it is saved: a spend that is not a balance fix. */
export function needsWhy(tx: Pick<Transaction, 'kind' | 'adjustment'>): boolean {
  return tx.kind === 'expense' && !tx.adjustment
}

/** True when a spend is missing its why. Entries that don't need one are never missing it. */
export function missingWhy(tx: Pick<Transaction, 'kind' | 'adjustment' | 'why'>): boolean {
  return needsWhy(tx) && !isSpendWhy(tx.why)
}

export interface WhyLabelTotal {
  label: string
  paise: number
  count: number
}

export interface WhyTotal {
  why: SpendWhy
  paise: number
  count: number
  /** Avoidable (the owner's switch) within this why. */
  avoidablePaise: number
  /** By the entry's label, largest first. Entries with no label count under "No label". */
  labels: WhyLabelTotal[]
  /** By who it was with, largest first. Only entries that recorded it. */
  withWhom: Array<{ withWhom: WithWhom; paise: number; count: number; days: number }>
}

export interface WhyBreakdown {
  /** Every spend counted (no balance fixes). */
  totalPaise: number
  /** Whys with spend, largest first. */
  whys: WhyTotal[]
  /** Spends with no why: entries from before whys existed. */
  noWhy: { paise: number; count: number }
  /** Everything the owner switched to Avoidable, with or without a why. */
  avoidable: { paise: number; count: number }
  /** Spend by who it was with across all whys, largest first. */
  withWhom: Array<{ withWhom: WithWhom; paise: number; count: number; days: number }>
}

type SpendLike = Pick<
  Transaction,
  'kind' | 'adjustment' | 'amount' | 'labels' | 'why' | 'withWhom' | 'date'
>

function byWith(entries: SpendLike[]) {
  const map = new Map<WithWhom, { paise: number; count: number; days: Set<string> }>()
  for (const tx of entries) {
    if (!isWithWhom(tx.withWhom)) continue
    const slot = map.get(tx.withWhom) ?? { paise: 0, count: 0, days: new Set<string>() }
    slot.paise += tx.amount
    slot.count += 1
    slot.days.add(tx.date)
    map.set(tx.withWhom, slot)
  }
  return WITH_WHOM.filter((w) => map.has(w))
    .map((w) => ({
      withWhom: w,
      paise: map.get(w)!.paise,
      count: map.get(w)!.count,
      days: map.get(w)!.days.size,
    }))
    .sort((a, b) => b.paise - a.paise)
}

/** Spend by why (with labels and people under each), the no-why remainder, and the avoidable total. */
export function whyBreakdown(entries: SpendLike[]): WhyBreakdown {
  const spends = entries.filter(needsWhy)
  const groups = new Map<SpendWhy, SpendLike[]>()
  const noWhy = { paise: 0, count: 0 }
  const avoidable = { paise: 0, count: 0 }
  let totalPaise = 0
  for (const tx of spends) {
    totalPaise += tx.amount
    if (isMarkedUnnecessary(tx)) {
      avoidable.paise += tx.amount
      avoidable.count += 1
    }
    if (!isSpendWhy(tx.why)) {
      noWhy.paise += tx.amount
      noWhy.count += 1
      continue
    }
    groups.set(tx.why, [...(groups.get(tx.why) ?? []), tx])
  }
  const whys: WhyTotal[] = [...groups.entries()]
    .map(([why, list]) => {
      const labels = new Map<string, WhyLabelTotal>()
      for (const tx of list) {
        const label = entryLabel(tx) ?? 'No label'
        const slot = labels.get(label) ?? { label, paise: 0, count: 0 }
        slot.paise += tx.amount
        slot.count += 1
        labels.set(label, slot)
      }
      return {
        why,
        paise: list.reduce((sum, tx) => sum + tx.amount, 0),
        count: list.length,
        avoidablePaise: list.filter(isMarkedUnnecessary).reduce((sum, tx) => sum + tx.amount, 0),
        labels: [...labels.values()].sort((a, b) => b.paise - a.paise),
        withWhom: byWith(list),
      }
    })
    .sort((a, b) => b.paise - a.paise || SPEND_WHYS.indexOf(a.why) - SPEND_WHYS.indexOf(b.why))
  return { totalPaise, whys, noWhy, avoidable, withWhom: byWith(spends) }
}
