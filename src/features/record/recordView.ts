/**
 * The Record tab's report card and year in pixels, as pure functions: the human date caption, the
 * won-days headline with an honest qualifier, a short series per metric for the sparklines, and the
 * day-by-day pixel grid. No database here; useRecord (life/services/record.ts) hands in the rows.
 */
import { bestWonRun, wonRun, type DayRecord } from '../../life/data/dayRules'
import { addDays, weekStartSunday } from '../../life/features/habits/habitMetrics'
import {
  inRange,
  rangeFor,
  wonOfScored,
  type DateRange,
  type RecordInputs,
  type Tile,
  type Tone,
} from '../../life/services/recordScore'
import { daysInMonth } from '../../life/shared/lib/money'
import { mondayOf } from '../habits/habitFocus'

export type Period = 'week' | 'month'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const parts = (iso: string) => {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number)
  return { y, m, d }
}
const pad = (n: number) => String(n).padStart(2, '0')
const monthName = (m: number) => MONTHS[m - 1] ?? ''

/** "14 – 20 Dec", "28 Nov – 3 Dec" or "20 Dec". */
export function dayRange(range: DateRange): string {
  const a = parts(range.from)
  const b = parts(range.to)
  if (range.from === range.to) return `${b.d} ${monthName(b.m)}`
  if (a.y === b.y && a.m === b.m) return `${a.d} – ${b.d} ${monthName(b.m)}`
  return `${a.d} ${monthName(a.m)} – ${b.d} ${monthName(b.m)}`
}

/** "20 – 21 Dec, against the same days last week". */
export function rangeCaption(kind: Period, today: string): string {
  return `${dayRange(rangeFor(kind, today).current)}, against the same days last ${kind}`
}

/** The last `n` weeks (Sunday to Saturday) or calendar months, oldest first; the last runs to today. */
export function periodRanges(kind: Period, today: string, n = 6): DateRange[] {
  const out: DateRange[] = []
  if (kind === 'week') {
    const start = weekStartSunday(today)
    for (let i = n - 1; i >= 0; i -= 1) {
      const from = addDays(start, -7 * i)
      out.push({ from, to: i === 0 ? today : addDays(from, 6) })
    }
    return out
  }
  const { y, m } = parts(today)
  for (let i = n - 1; i >= 0; i -= 1) {
    const index = y * 12 + (m - 1) - i
    const yy = Math.floor(index / 12)
    const mm = (index % 12) + 1
    const from = `${yy}-${pad(mm)}-01`
    out.push({ from, to: i === 0 ? today : `${yy}-${pad(mm)}-${pad(daysInMonth(yy, mm - 1))}` })
  }
  return out
}

export type SeriesKey = Tile['key']

const avg = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length

/**
 * Each metric over the given periods, oldest first: won days, workouts and spend (paise) as totals,
 * sleep (minutes) and steps as averages, weight as the last reading. Null where nothing was logged.
 */
export function metricSeries(
  inputs: RecordInputs,
  ranges: DateRange[],
): Record<SeriesKey, Array<number | null>> {
  const weights = [...inputs.weights].sort((a, b) => a.date.localeCompare(b.date))
  return {
    won: ranges.map((r) => {
      const { won, scored } = wonOfScored(inputs.days, r)
      return scored === 0 ? null : won
    }),
    workouts: ranges.map((r) => inputs.workouts.filter((d) => inRange(d, r)).length),
    sleep: ranges.map((r) =>
      avg(inputs.sleep.filter((s) => inRange(s.date, r)).map((s) => s.minutes)),
    ),
    steps: ranges.map((r) =>
      avg(inputs.steps.filter((s) => inRange(s.date, r)).map((s) => s.steps)),
    ),
    spent: ranges.map((r) =>
      inputs.spend.filter((s) => inRange(s.date, r)).reduce((sum, s) => sum + s.paise, 0),
    ),
    weight: ranges.map((r) => weights.filter((w) => inRange(w.date, r)).at(-1)?.kg ?? null),
  }
}

/** Whether a series is worth a line: two or more logged points, and not all of them zero. */
export function hasSeries(values: Array<number | null>): boolean {
  const known = values.filter((v): v is number => v !== null)
  return known.length >= 2 && known.some((v) => v !== 0)
}

export interface Spark {
  /** The polyline's points, "x,y x,y". */
  points: string
  /** The newest point, when the current period has a value. */
  last: { x: number; y: number } | null
}

/** A sparkline in a `width` × `height` box: one slot per period, gaps where nothing was logged. */
export function sparkline(
  values: Array<number | null>,
  width: number,
  height: number,
  inset = 3,
): Spark | null {
  if (!hasSeries(values)) return null
  const known = values.filter((v): v is number => v !== null)
  const min = Math.min(...known)
  const max = Math.max(...known)
  const step = values.length > 1 ? (width - inset * 2) / (values.length - 1) : 0
  const yOf = (v: number) =>
    max === min ? height / 2 : height - inset - ((v - min) / (max - min)) * (height - inset * 2)
  const round = (n: number) => Math.round(n * 10) / 10
  const pts: Array<{ x: number; y: number }> = []
  values.forEach((v, i) => {
    if (v !== null) pts.push({ x: round(inset + step * i), y: round(yOf(v)) })
  })
  const lastValue = values.at(-1)
  return {
    points: pts.map((p) => `${p.x},${p.y}`).join(' '),
    last: lastValue === null || lastValue === undefined ? null : (pts.at(-1) ?? null),
  }
}

export interface Headline {
  won: number
  scored: number
  /** A short true thing about the count; null when there is nothing true worth saying. */
  qualifier: { text: string; tone: Tone } | null
}

/**
 * Won days so far in this week or month, with one qualifier, in this order: the best of the last
 * six periods (when at least two earlier ones were scored), the change on the same days last
 * period, or every scored day won.
 */
export function headline(days: RecordInputs['days'], kind: Period, today: string): Headline {
  const { current, previous } = rangeFor(kind, today)
  const now = wonOfScored(days, current)
  if (now.scored === 0) return { ...now, qualifier: null }

  const earlier = periodRanges(kind, today)
    .slice(0, -1)
    .map((r) => wonOfScored(days, r))
    .filter((r) => r.scored > 0)
  if (earlier.length >= 2 && now.won > Math.max(...earlier.map((r) => r.won))) {
    return {
      ...now,
      qualifier: { text: `your best ${kind} in ${earlier.length + 1} ${kind}s`, tone: 'good' },
    }
  }

  const before = previous ? wonOfScored(days, previous) : null
  if (before && before.scored > 0) {
    const diff = now.won - before.won
    const text =
      diff === 0
        ? `same as last ${kind}`
        : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than last ${kind}`
    return { ...now, qualifier: { text, tone: diff > 0 ? 'good' : diff < 0 ? 'bad' : 'plain' } }
  }

  if (now.won === now.scored && now.scored >= 2) {
    return { ...now, qualifier: { text: 'every scored day won', tone: 'good' } }
  }
  return { ...now, qualifier: null }
}

export type PixelState = 'won' | 'lost' | 'rest' | 'none' | 'future'

export interface PixelCell {
  date: string
  state: PixelState
  today: boolean
}

/** A half-year as columns of seven days, Monday at the top; null is outside the range. */
export interface PixelStrip {
  cols: Array<Array<PixelCell | null>>
  /** A month's short name over the column where it starts (and over the strip's first column). */
  months: Array<string | null>
}

export interface PixelYear {
  year: number
  strips: PixelStrip[]
}

/** Week slots across a strip: a half-year spans at most 27, so each day stays a readable square. */
export const STRIP_WEEKS = 27

export interface PixelSummary {
  won: number
  lost: number
  rest: number
  scored: number
  /** Won out of scored, rounded; null when nothing was scored. */
  pct: number | null
}

export interface PixelGrid {
  /** Newest year first. */
  years: PixelYear[]
  summary: PixelSummary
}

function pixelState(
  row: Pick<DayRecord, 'verdict' | 'paused' | 'unscored'> | undefined,
  date: string,
  today: string,
): PixelState {
  if (date > today) return 'future'
  if (row?.paused || row?.unscored) return 'rest'
  if (row?.verdict === 'won') return 'won'
  if (row?.verdict === 'lost') return 'lost'
  return 'none'
}

/**
 * Every day from `from` to `to`, a square each, grouped by calendar year (newest first) and cut
 * into half-years (January to June, July to December), each a strip of Monday-first weeks. Days
 * after `today` are marked future.
 */
export function pixelGrid(
  days: Array<Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>>,
  from: string,
  to: string,
  today: string,
): PixelGrid {
  const byDate = new Map(days.map((row) => [row.date, row]))
  const summary: PixelSummary = { won: 0, lost: 0, rest: 0, scored: 0, pct: null }
  const years: PixelYear[] = []
  if (from > to) return { years, summary }
  for (let year = parts(from).y; year <= parts(to).y; year += 1) {
    const strips: PixelStrip[] = []
    for (const [hFrom, hTo] of [
      [`${year}-01-01`, `${year}-06-30`],
      [`${year}-07-01`, `${year}-12-31`],
    ] as const) {
      const sFrom = from > hFrom ? from : hFrom
      const sTo = to < hTo ? to : hTo
      if (sFrom > sTo) continue
      const cols: Array<Array<PixelCell | null>> = []
      const months: Array<string | null> = []
      for (let start = mondayOf(sFrom); start <= sTo; start = addDays(start, 7)) {
        const col: Array<PixelCell | null> = []
        let month: string | null = null
        for (let d = 0; d < 7; d += 1) {
          const date = addDays(start, d)
          if (date < sFrom || date > sTo) {
            col.push(null)
            continue
          }
          const state = pixelState(byDate.get(date), date, today)
          if (state === 'won') summary.won += 1
          if (state === 'lost') summary.lost += 1
          if (state === 'rest') summary.rest += 1
          // The strip's first day names its month too, so every strip reads on its own.
          if (date.endsWith('-01') || date === sFrom) month = monthName(parts(date).m)
          col.push({ date, state, today: date === today })
        }
        cols.push(col)
        months.push(month)
      }
      strips.push({ cols, months })
    }
    years.unshift({ year, strips })
  }
  summary.scored = summary.won + summary.lost
  summary.pct = summary.scored === 0 ? null : Math.round((summary.won / summary.scored) * 100)
  return { years, summary }
}

/** The first day with a verdict, a pause or nothing due; null when nothing is recorded. */
export function firstRecordedDay(
  days: Array<Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>>,
): string | null {
  let first: string | null = null
  for (const row of days) {
    if (!row.verdict && !row.paused && !row.unscored) continue
    if (first === null || row.date < first) first = row.date
  }
  return first
}

/** "Since Mar 2025". */
export const sinceLabel = (date: string): string => {
  const { y, m } = parts(date)
  return `Since ${monthName(m)} ${y}`
}

export interface Runs {
  /** The longest won run inside the range. */
  best: number
  /** The run going now. */
  now: number
}

/** The best won run inside `range` and the run still going today. */
export function runs(
  days: Array<Pick<DayRecord, 'date' | 'verdict' | 'paused' | 'unscored'>>,
  range: DateRange,
  today: string,
): Runs {
  return {
    best: bestWonRun(
      days.filter((row) => inRange(row.date, range)),
      today,
    ),
    now: wonRun(days, today),
  }
}
