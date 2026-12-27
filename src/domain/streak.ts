import { STREAK } from './config'
import { addDays, weekdayOf, type LocalDate } from './dates'

export type DayStatus = 'trained' | 'rest' | 'freeze' | 'hold' | 'missed' | 'open'

const KEPT = new Set<DayStatus>(['trained', 'rest', 'freeze'])

const mondayOf = (d: LocalDate) => addDays(d, -((weekdayOf(d) + 6) % 7))

/**
 * Every day from the first trained or rested day through today. Rest past the weekly cap and
 * missed days past the month's freezes are ignored rather than trusted, since synced data can
 * break the rules the UI enforces. A day in `held` (a day off) not trained on is stepped over: it
 * neither adds to a run nor ends it, and uses no freeze.
 */
export function dayStatuses(
  trained: Set<LocalDate>,
  rested: Set<LocalDate>,
  today: LocalDate,
  held: ReadonlySet<LocalDate> = new Set(),
): Map<LocalDate, DayStatus> {
  const statuses = new Map<LocalDate, DayStatus>()
  const first = [...trained, ...rested].filter((d) => d <= today).sort()[0]
  if (!first) {
    for (const d of [...held].sort()) if (d <= today) statuses.set(d, 'hold')
    return statuses
  }

  const restUsed = new Map<LocalDate, number>()
  const freezesUsed = new Map<string, number>()
  for (let d = first; d <= today; d = addDays(d, 1)) {
    if (trained.has(d)) {
      statuses.set(d, 'trained')
      continue
    }
    if (held.has(d)) {
      statuses.set(d, 'hold')
      continue
    }
    const week = mondayOf(d)
    const rests = restUsed.get(week) ?? 0
    if (rested.has(d) && rests < STREAK.restPerWeek) {
      restUsed.set(week, rests + 1)
      statuses.set(d, 'rest')
    } else if (d === today) {
      statuses.set(d, 'open')
    } else {
      const month = d.slice(0, 7)
      const freezes = freezesUsed.get(month) ?? 0
      if (freezes < STREAK.freezesPerMonth) {
        freezesUsed.set(month, freezes + 1)
        statuses.set(d, 'freeze')
      } else statuses.set(d, 'missed')
    }
  }
  return statuses
}

// Freezes protect a run but never start one: a run counts from its first trained or rest day,
// so freezes right after a miss show as covered yet add nothing until you train or rest.
function runLength(run: DayStatus[]): number {
  const start = run.findIndex((s) => s !== 'freeze')
  return start < 0 ? 0 : run.length - start
}

/** Kept days in a row ending today, or yesterday while today is still open. */
export function currentStreak(statuses: Map<LocalDate, DayStatus>, today: LocalDate): number {
  let d = statuses.get(today) === 'open' ? addDays(today, -1) : today
  const run: DayStatus[] = []
  for (let s = statuses.get(d); s && (s === 'hold' || KEPT.has(s)); s = statuses.get(d)) {
    if (s !== 'hold') run.unshift(s)
    d = addDays(d, -1)
  }
  return runLength(run)
}

export function longestStreak(statuses: Map<LocalDate, DayStatus>): number {
  let best = 0
  let run: DayStatus[] = []
  for (const s of statuses.values()) {
    if (KEPT.has(s)) run.push(s)
    else if (s === 'missed') run = []
    best = Math.max(best, runLength(run))
  }
  return best
}
