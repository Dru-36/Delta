import type { LaunchCopy } from '../themes/types'

/** What the opening screen says about the day. */
export interface LaunchDay {
  greeting: string
  figure: number
  /** The figure is the won-day run, so it carries the look's streak mark. */
  isRun: boolean
  unit: string
  best: string | null
  today: string | null
}

export function greetingAt(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  return 'Good evening'
}

/**
 * The day in one glance: the run, or with no run the habits still to do. Null when there is nothing to
 * say (no habits due and no run), and then the opening shows only the logo. Never names a habit.
 */
export function launchDay(args: {
  hour: number
  run: number
  best: number
  state: 'won' | 'lost' | 'pending' | 'unscored' | 'paused'
  due: number
  done: number
  copy: LaunchCopy
}): LaunchDay | null {
  const { hour, run, best, state, due, done, copy } = args
  const left = state === 'pending' ? Math.max(0, due - done) : 0
  const greeting = greetingAt(hour)
  if (run > 0) {
    return {
      greeting,
      figure: run,
      isRun: true,
      unit: copy.run(run),
      best: run >= best ? 'your best yet' : `best ${best}`,
      today:
        state === 'won'
          ? copy.won
          : state === 'paused'
            ? copy.paused
            : left > 0
              ? copy.left(left)
              : null,
    }
  }
  if (left === 0) return null
  return {
    greeting,
    figure: left,
    isRun: false,
    unit: copy.start(left),
    best: best > 0 ? `best run ${best}` : null,
    today: null,
  }
}
