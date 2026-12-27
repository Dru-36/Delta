/** Display helpers for YYYY-MM-DD strings in the owner's local time. */

function local(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}

export function shiftISODate(iso: string, delta: number): string {
  const date = local(iso)
  date.setDate(date.getDate() + delta)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** "Saturday, 3 October" */
export function formatLongDate(iso: string): string {
  return local(iso)
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    .replace(/^(\w+) /, '$1, ')
}

/** "14 Mar" */
export function formatShortDate(iso: string): string {
  return local(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** "October" */
export function monthName(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-GB', { month: 'long' })
}

/** "20:00" */
export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}
