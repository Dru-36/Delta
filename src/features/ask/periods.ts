/** Periods for Ask: presets, the words a question uses, and the dates line under an answer. */
import { periodRange } from '../../life/features/finance/insights/spendQuery'
import { formatShortDate } from '../../life/shared/lib/dates'
import { parseISODate, toISODate } from '../../life/shared/lib/money'
import type { Period } from './askTypes'

export const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]
const MONTH_LABEL = MONTHS.map((m) => m[0]!.toUpperCase() + m.slice(1))

export const thisMonth = (today: string): Period => periodRange('this_month', today)
export const lastMonth = (today: string): Period => periodRange('last_month', today)

export function shiftDate(iso: string, delta: number): string {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + delta)
  return toISODate(d)
}

export function lastDays(n: number, today: string): Period {
  return { from: shiftDate(today, -(n - 1)), to: today, label: `Last ${n} days` }
}

/** Monday to Sunday, capped at today. offset 0 = this week, -1 = last week. */
export function weekPeriod(today: string, offset = 0): Period {
  const d = parseISODate(today)
  const sinceMonday = (d.getDay() + 6) % 7
  const from = shiftDate(today, -sinceMonday + offset * 7)
  const end = shiftDate(from, 6)
  return {
    from,
    to: end > today ? today : end,
    label: offset === 0 ? 'This week' : offset === -1 ? 'Last week' : `${-offset} weeks ago`,
  }
}

/** A whole calendar month; the current month ends today. */
export function monthPeriod(year: number, monthIndex: number, today: string): Period {
  const from = toISODate(new Date(year, monthIndex, 1))
  const end = toISODate(new Date(year, monthIndex + 1, 0))
  return { from, to: end > today ? today : end, label: `${MONTH_LABEL[monthIndex]} ${year}` }
}

export function yearPeriod(year: number, today: string, label?: string): Period {
  const end = `${year}-12-31`
  return { from: `${year}-01-01`, to: end > today ? today : end, label: label ?? String(year) }
}

export const isRealDate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISODate(parseISODate(s)) === s

export function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = shiftDate(d, 1)) out.push(d)
  return out
}

export const dayCount = (from: string, to: string): number =>
  Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86_400_000) + 1

/** The same period with its end no later than today. */
export const capPeriod = (p: Period, today: string): Period =>
  p.to > today ? { ...p, to: today } : p

/** The period of the same length just before. */
export function previousPeriod(p: Period): Period {
  const n = dayCount(p.from, p.to)
  return { from: shiftDate(p.from, -n), to: shiftDate(p.from, -1), label: 'The period before' }
}

/**
 * The period a question's words name, or null when it names none: "today", "yesterday", "this or
 * last week", "this or last month", a month name, "this or last year", "last N days or weeks".
 */
export function periodFromWords(text: string, today: string): Period | null {
  const t = text.toLowerCase()
  const days = t.match(/\b(?:last|past)\s+(\d{1,3})\s+days?\b/)
  if (days) {
    const n = Number(days[1])
    if (n >= 1 && n <= 366) return lastDays(n, today)
  }
  const weeks = t.match(/\b(?:last|past)\s+(\d{1,2})\s+weeks?\b/)
  if (weeks) {
    const n = Number(weeks[1])
    if (n >= 1 && n <= 52) return { ...lastDays(n * 7, today), label: `Last ${n} weeks` }
  }
  if (/\btoday\b/.test(t)) return { from: today, to: today, label: 'Today' }
  if (/\byesterday\b/.test(t)) {
    const y = shiftDate(today, -1)
    return { from: y, to: y, label: 'Yesterday' }
  }
  if (/\b(this|my|the) week\b|\bweek so far\b/.test(t)) return weekPeriod(today, 0)
  if (/\blast week\b|\bprevious week\b/.test(t)) return weekPeriod(today, -1)
  if (/\b(this|my|the) month\b/.test(t)) return thisMonth(today)
  if (/\blast month\b|\bprevious month\b/.test(t)) return lastMonth(today)
  const now = parseISODate(today)
  if (/\bthis year\b/.test(t)) return yearPeriod(now.getFullYear(), today, 'This year')
  if (/\blast year\b/.test(t)) return yearPeriod(now.getFullYear() - 1, today, 'Last year')
  for (let i = 0; i < 12; i += 1) {
    const name = MONTHS[i]!
    const short = name.slice(0, 3)
    const re = new RegExp(
      `\\b(?:in |for |during )?(${name}|${short === 'may' ? 'may' : `${short}\\.?`})\\b(?:\\s+(\\d{4}))?`,
    )
    const m = t.match(re)
    // "may" is also a verb: only take it after in/for/during or before a year.
    if (!m) continue
    if (name === 'may' && !/\b(in|for|during) may\b|\bmay \d{4}\b/.test(t)) continue
    const year = m[2]
      ? Number(m[2])
      : i <= now.getMonth()
        ? now.getFullYear()
        : now.getFullYear() - 1
    return monthPeriod(year, i, today)
  }
  return null
}

/** "1–31 Dec", "28 Nov – 5 Dec", or with years when they differ. */
export function datesText(from: string, to: string): string {
  if (from === to) return formatShortDate(from)
  const [fy, fm] = from.split('-')
  const [ty, tm] = to.split('-')
  if (fy !== ty) return `${formatShortDate(from)} ${fy} – ${formatShortDate(to)} ${ty}`
  if (fm === tm) return `${Number(from.slice(8))}–${formatShortDate(to)}`
  return `${formatShortDate(from)} – ${formatShortDate(to)}`
}
