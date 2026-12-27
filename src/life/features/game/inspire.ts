/**
 * The inspiration layer's picking rules, for any theme's library (quotes and stories with real
 * sources, shipped in the app). Pure: which quote a day shows, which stories a run has unlocked, and
 * the "to land" line that pairs a quote with the next step from the owner's own data.
 */
import { checkinProgress, isCheckinHabit } from '../habits/checkins'
import type { TodayHabitStatus } from '../habits/types'

export interface LibraryQuote {
  id: string
  text: string
  speaker: string
  source: string
  tags: string[]
}

export interface LibraryStory {
  id: string
  title: string
  summary: string
  source: string
  /** The best run that opens it; 0 or less: the comeback story, opened by a lost day. */
  unlockAtRun: number
}

const dayIndex = (iso: string) => {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

/**
 * The day's quote: the same all day and on every device, walking the list in order so nothing repeats
 * until the whole list has shown. With a tag, only quotes carrying it (all of them when none do).
 */
export function quoteOfDay<Q extends LibraryQuote>(
  quotes: Q[],
  date: string,
  tag?: string,
): Q | null {
  const tagged = tag ? quotes.filter((q) => q.tags.includes(tag)) : []
  const pool = tagged.length ? tagged : quotes
  if (pool.length === 0) return null
  return pool[dayIndex(date) % pool.length] ?? null
}

export interface ShelfStory<S extends LibraryStory> {
  story: S
  unlocked: boolean
}

/** Stories in unlock order; a run story opens when the best run reaches it, the comeback one after any lost day. */
export function storyShelf<S extends LibraryStory>(
  stories: S[],
  bestRun: number,
  everLost: boolean,
): ShelfStory<S>[] {
  return [...stories]
    .sort((a, b) => a.unlockAtRun - b.unlockAtRun || a.id.localeCompare(b.id))
    .map((story) => ({
      story,
      unlocked: story.unlockAtRun <= 0 ? everLost : bestRun >= story.unlockAtRun,
    }))
}

/** The story that opens after a lost day, if the library has one. */
export function comebackStory<S extends LibraryStory>(stories: S[]): S | null {
  return stories.find((s) => s.unlockAtRun <= 0) ?? null
}

const n = (v: number) => v.toLocaleString('en-GB')

/**
 * What is left to land today, from the open habits: "3,796 steps and 52 g protein". Amounts say how
 * much is left; check-ins how many; a plain tick its name.
 */
export function toLandText(open: TodayHabitStatus[]): string {
  const parts = open.map((s) => {
    const h = s.habit
    if (isCheckinHabit(h)) {
      const p = s.checkins ?? checkinProgress(h, undefined)
      const left = Math.max(0, p.required - p.done)
      return `${left} ${h.name} check-in${left === 1 ? '' : 's'}`
    }
    if (h.type !== 'boolean' && h.targetValue) {
      const left = n(Math.max(0, Math.round((h.targetValue - (s.value ?? 0)) * 10) / 10))
      // "Protein 145 g" → "protein"; "10k steps" → "steps".
      const noun = h.name
        .replace(/\d[\d.,]*\s*(k|kg|g|ml|l|km|min|h)?\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      const unit = h.unit?.trim() ?? ''
      if (!unit) return `${left} ${noun || h.name}`
      return noun && !noun.toLowerCase().includes(unit.toLowerCase())
        ? `${left} ${unit} ${noun.toLowerCase()}`
        : `${left} ${unit}`
    }
    return h.name
  })
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}
