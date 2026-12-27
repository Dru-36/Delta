import { localDateHour } from '../../life/features/game/dates'
import type { Round } from '../../life/services/game'

/** "21:10" from a stored timestamp, or null when it has none or is not a date. */
export const hhmm = (at: string | undefined) => {
  if (!at) return null
  const t = new Date(at)
  if (Number.isNaN(t.getTime())) return null
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`
}

/** The last round won today, by when it was logged. */
export function lastWonRound(rounds: Round[], today: string): Round | undefined {
  return rounds
    .filter((r) => r.done && r.loggedAt && localDateHour(r.loggedAt)?.date === today)
    .sort((a, b) => (a.loggedAt ?? '').localeCompare(b.loggedAt ?? ''))
    .at(-1)
}
