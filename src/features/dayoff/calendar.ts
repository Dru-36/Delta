/** The date picker's rules: which weeks a page shows and what a tap on a day does. */
import { weekStart } from '../../life/data/dayOff'
import { shiftISODate } from '../../life/shared/lib/dates'

/** Weeks on a page of the calendar. */
export const WEEKS = 5

/** The dates on a page, Monday first. Page 0 starts with the week of `anchor`. */
export function pageDates(anchor: string, page: number): string[] {
  const first = shiftISODate(weekStart(anchor), page * WEEKS * 7)
  return Array.from({ length: WEEKS * 7 }, (_, i) => shiftISODate(first, i))
}

export interface Picked {
  from: string | null
  to: string | null
}

/** First tap: the first day. Second: the last, or a new first day when it is earlier. Third: start over. */
export function tapDate(picked: Picked, date: string): Picked {
  if (picked.from !== null && picked.to === null && date >= picked.from)
    return { from: picked.from, to: date }
  return { from: date, to: null }
}
