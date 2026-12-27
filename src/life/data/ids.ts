/**
 * Deterministic ids
 * -----------------
 * Rows that must be one per thing (a habit's log for a day, a budget month, a day) get an id built
 * from what they are, so two devices create the same row instead of two. Arc's ids started with a
 * Dexie Cloud table prefix; rows brought over keep theirs, and the prefix is passed in explicitly.
 */

export function deterministicCloudId(prefix: string, parts: string[]): string {
  const rest = parts.map((part) => String(part).replace(/[^A-Za-z0-9-]/g, '')).join('_')
  return `${prefix}${rest}`
}

export function habitLogCloudId(prefix: string, habitId: string, date: string): string {
  return deterministicCloudId(prefix, [habitId, date])
}

export function budgetMonthCloudId(
  prefix: string,
  categoryId: string,
  year: number,
  monthIndex: number,
): string {
  return deterministicCloudId(prefix, [categoryId, String(year), String(monthIndex)])
}

export function dayCloudId(prefix: string, date: string): string {
  return deterministicCloudId(prefix, [date])
}

export function reviewCloudId(prefix: string, kind: string, periodKey: string): string {
  return deterministicCloudId(prefix, [kind, periodKey])
}
