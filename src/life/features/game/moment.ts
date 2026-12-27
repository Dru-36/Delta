/**
 * The win moment's numbers, shown once when the last habit due today is done: the record (the run,
 * unbeaten), career won days, the next milestone, a new milestone when the run just hit one, and how
 * far the run is from the best.
 */
import { milestoneAt, nextMilestone, rankFor } from './career'

export interface WinMoment {
  run: number
  best: number
  wins: number
  /** The milestone this run just reached, else null. */
  newBelt: number | null
  /** The next milestone above the run, else null. */
  nextBelt: number | null
  /** Won days to go to tie the best run (0: this is the best, or ties it). */
  toTieBest: number
  /** A new rank reached with this win, else null (the rank's ladder index). */
  newRank: number | null
}

export function winMoment(args: { run: number; best: number; wins: number }): WinMoment {
  const { run, best, wins } = args
  const now = rankFor(wins).index
  const before = rankFor(Math.max(0, wins - 1)).index
  return {
    run,
    best,
    wins,
    newBelt: milestoneAt(run),
    nextBelt: nextMilestone(run),
    toTieBest: Math.max(0, best - run),
    newRank: now > before ? now : null,
  }
}

/** Whether the win moment should show: today won, and not yet shown for today on this device. */
export function shouldShowWin(
  state: string | undefined,
  today: string,
  shownFor: string | null,
): boolean {
  return state === 'won' && shownFor !== today
}
