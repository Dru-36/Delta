/** Date helpers for the game layer: Monday-to-Sunday weeks and calendar months, as YYYY-MM-DD. */
import { shiftISODate } from '../../shared/lib/dates'

export { shiftISODate as addDays }

const parse = (iso: string) => {
  const [y = 1970, m = 1, d = 1] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** 0 = Monday … 6 = Sunday. */
export function mondayIndex(iso: string): number {
  return (parse(iso).getDay() + 6) % 7
}

/** The Monday of the week holding `iso`. */
export function mondayOf(iso: string): string {
  return shiftISODate(iso, -mondayIndex(iso))
}

/** The seven dates from a Monday. */
export function weekDates(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => shiftISODate(monday, i))
}

/** Every date of the month holding `iso`. */
export function monthDates(iso: string): string[] {
  const first = `${iso.slice(0, 7)}-01`
  const out: string[] = []
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = shiftISODate(d, 1)) out.push(d)
  return out
}

/** Mondays from the week holding `from` up to the week holding `to`, oldest first. */
export function mondaysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let m = mondayOf(from); m <= to; m = shiftISODate(m, 7)) out.push(m)
  return out
}

/** The local YYYY-MM-DD and hour of an ISO timestamp. */
export function localDateHour(at: string): { date: string; hour: number } | null {
  const t = new Date(at)
  if (Number.isNaN(t.getTime())) return null
  const date = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  return { date, hour: t.getHours() }
}
