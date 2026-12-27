/**
 * Each look's library of quotes and stories (real sources, shipped in the app). The other looks have none; a game
 * look with an empty library simply shows nothing in those slots.
 */
import { QUOTES as CHASE_QUOTES, STORIES as CHASE_STORIES } from './chase/library'
import { useLook } from './look'
import { QUOTES as ROADWORK_QUOTES, STORIES as ROADWORK_STORIES } from './roadwork/library'
import type { Quote, Story } from './roadwork/library'
import type { Look } from './types'

export type { Quote, Story } from './roadwork/library'

/** Straight quote marks to curly ones: opening after a space, a bracket or at the start, else closing. */
export const curly = (s: string) =>
  s
    .replace(/(^|[\s([“‘'])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([“])'/g, '$1‘')
    .replace(/'/g, '’')

const set = (quotes: Quote[], stories: Story[]) => ({
  quotes: quotes.map((q) => ({ ...q, text: curly(q.text), source: curly(q.source) })),
  stories,
})

const LIBRARY: Record<Look, { quotes: typeof ROADWORK_QUOTES; stories: typeof ROADWORK_STORIES }> =
  {
    lab: { quotes: [], stories: [] },
    body: { quotes: [], stories: [] },
    number: { quotes: [], stories: [] },
    roadwork: set(ROADWORK_QUOTES, ROADWORK_STORIES),
    chase: set(CHASE_QUOTES, CHASE_STORIES),
  }

/** The quotes and stories of the current look. */
export function useLibrary() {
  return LIBRARY[useLook()]
}
