/** Small helpers shared by the answer builders. Pure. */
import { formatWholeINR } from '../../../life/shared/lib/money'
import { SPENDING_MAP } from '../../../life/features/finance/spendingMap'
import type { Category } from '../../../life/features/finance/types'
import type { Answer, Area, Fact, IntentKind, Row } from '../askTypes'
import { datesText } from '../periods'

export const keyOf = (s: string) => s.trim().toLowerCase()
export const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${plural(n, one, many)}`
export const oneDecimal = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
export const rupees = formatWholeINR
export const round1 = (n: number) => Math.round(n * 10) / 10
export const mean = (xs: number[]): number | null =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
/** Paise to whole rupees, for facts. */
export const toRupees = (paise: number) => Math.round(paise / 100)
export const hoursMin = (min: number) => `${Math.floor(min / 60)} h ${Math.round(min % 60)} min`

/** At least this many days on each side before a comparison is more than thin. */
export const WEAK_DAYS = 5
export const PATTERN = 'A pattern, not proof.'
export const THIN = 'Few days, so this is thin.'

/** "From 31 entries · 1–31 Dec". */
export const fromLine = (n: number, one: string, from: string, to: string, many?: string) =>
  `From ${count(n, one, many)} · ${datesText(from, to)}`

const APART_NAMES = new Set(
  [...SPENDING_MAP.filter((c) => c.apart).map((c) => c.name), 'Commitments', 'Money lent'].map(
    keyOf,
  ),
)
/** Tracked apart from spending (Loan EMI, Investments, Money lent). */
export const isApart = (c: Pick<Category, 'name' | 'apart'> | undefined | null): boolean =>
  c ? (c.apart ?? APART_NAMES.has(keyOf(c.name))) : false

export function blank(kind: IntentKind, area: Area, tag: string, headline: string): Answer {
  return { kind, area, tag, headline, rows: [], source: '', notes: [], facts: [] }
}

export function row(label: string, value: string, extra: Partial<Row> = {}): Row {
  return { label, value, ...extra }
}

export function fact(label: string, value: number | null | undefined, unit?: string): Fact[] {
  return value == null || !Number.isFinite(value)
    ? []
    : [{ label, value: round1(value), ...(unit ? { unit } : {}) }]
}

export function unknownAnswer(reason: string): Answer {
  return blank('unknown', 'unknown', 'Ask', reason)
}
