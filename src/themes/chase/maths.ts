/**
 * The Chase's arithmetic, pure: how long is left in the day, how often a habit has to land to make
 * the target, the money "required rate" against the current one, and the 30-day steps chart. The
 * game rules are not here (src/life/features/game); this only phrases a day as a run chase.
 */

/** Minutes from `now` to local midnight, 0 to 1440. */
export function minutesToMidnight(now: Date): number {
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return Math.max(0, Math.min(1440, Math.round((midnight.getTime() - now.getTime()) / 60_000)))
}

/** Minutes to stumps (the review hour); once that has passed, to midnight. */
export function minutesToStumps(now: Date, reviewHour: number): number {
  const stumps = new Date(now)
  stumps.setHours(reviewHour, 0, 0, 0)
  const m = Math.round((stumps.getTime() - now.getTime()) / 60_000)
  return m > 0 ? m : minutesToMidnight(now)
}

/** "6h 20m", "2h", "45m". */
export function leftText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h === 0) return `${r}m`
  return r === 0 ? `${h}h` : `${h}h ${r}m`
}

/** "2:50", the same span as a scoreboard clock. */
export function clockText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

/** The required rate for a day: "1 every 3 hours", or null when nothing is needed or time is up. */
export function requiredEvery(need: number, minutesLeft: number): string | null {
  if (need <= 0 || minutesLeft <= 0) return null
  const per = minutesLeft / need
  if (per >= 90) {
    const hours = Math.round(per / 60)
    return `1 every ${hours === 1 ? 'hour' : `${hours} hours`}`
  }
  return `1 every ${Math.max(1, Math.round(per))} min`
}

/** Minutes between a local moment and the midnight that ends its day (the time "to spare"). */
export function spareMinutes(at: string | Date): number | null {
  const t = typeof at === 'string' ? new Date(at) : at
  return Number.isNaN(t.getTime()) ? null : minutesToMidnight(t)
}

export type RateState = 'rate' | 'last-day' | 'spent'

export interface RequiredRate {
  state: RateState
  /** Paise a day to stay in budget over the days still to come (today is already counted in the month's left). */
  paise: number
  /** Days still to come after today. */
  daysLeft: number
}

/**
 * Money as a chase: what the month still has, spread over the days after today, is the required
 * rate. Nothing left (or over) is "spent"; the last day of the month has no days to spread over.
 */
export function requiredRate(args: {
  monthLeftPaise: number
  monthOverPaise: number
  /** Day of the month, 1-based. */
  day: number
  daysInMonth: number
}): RequiredRate {
  const daysLeft = Math.max(0, args.daysInMonth - args.day)
  if (args.monthOverPaise > 0 || args.monthLeftPaise <= 0)
    return { state: 'spent', paise: 0, daysLeft }
  if (daysLeft === 0) return { state: 'last-day', paise: args.monthLeftPaise, daysLeft }
  return { state: 'rate', paise: Math.round(args.monthLeftPaise / daysLeft), daysLeft }
}

/** What has actually been spent a day so far this month (today included). */
export function currentRate(monthSpentPaise: number, day: number): number {
  return Math.round(Math.max(0, monthSpentPaise) / Math.max(1, day))
}

/** The current rate is slipping when it runs above the required one (or the budget is gone). */
export function rateSlipping(current: number, required: RequiredRate): boolean {
  if (required.state === 'spent') return current > 0
  return current > required.paise
}

export type StepBar = {
  date: string
  steps: number | null
  /** hit: at the target; miss: under it (a wicket); rain: no reading that day; today: still in play. */
  kind: 'hit' | 'miss' | 'rain' | 'today'
}

/**
 * The last `count` days of steps against the target, oldest first. A day with no reading is a rain
 * break (neither a hit nor a miss); today is in play until it reaches the target.
 */
export function manhattan(
  steps: ReadonlyMap<string, number | null>,
  dates: string[],
  today: string,
  target: number,
): { bars: StepBar[]; hit: number; counted: number } {
  const bars = dates.map((date): StepBar => {
    const n = steps.get(date) ?? null
    if (n === null || n <= 0) return { date, steps: null, kind: date === today ? 'today' : 'rain' }
    if (n >= target) return { date, steps: n, kind: 'hit' }
    return { date, steps: n, kind: date === today ? 'today' : 'miss' }
  })
  const hit = bars.filter((b) => b.kind === 'hit').length
  const counted = bars.filter((b) => b.kind === 'hit' || b.kind === 'miss').length
  return { bars, hit, counted }
}
