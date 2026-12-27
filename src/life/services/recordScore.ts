/**
 * The Record scorecard as pure functions: the date range for a chip, and the six tiles (won days,
 * workouts, sleep, weight, spent, steps) with their change on the range before. No database here.
 */
import { addDays, weekStartSunday } from '../features/habits/habitMetrics'
import { daysInMonth, formatWholeINR } from '../shared/lib/money'
import type { DayRecord } from '../data/dayRules'

export type RangeKind = 'week' | 'month' | 'year' | 'all'

export const RANGE_LABEL: Record<RangeKind, string> = {
  week: 'Week',
  month: 'Month',
  year: 'Year',
  all: 'All time',
}

export interface DateRange {
  from: string
  to: string
}

/** Where the chip's range starts and ends (today), and the same stretch one period earlier. */
export function rangeFor(
  kind: RangeKind,
  today: string,
): { current: DateRange; previous: DateRange | null } {
  const [y = 1970, m = 1, d = 1] = today.split('-').map(Number)
  const pad = (n: number) => String(n).padStart(2, '0')
  const clamped = (year: number, month: number, day: number) =>
    `${year}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month - 1)))}`
  if (kind === 'week') {
    const from = weekStartSunday(today)
    return {
      current: { from, to: today },
      previous: { from: addDays(from, -7), to: addDays(today, -7) },
    }
  }
  if (kind === 'month') {
    const py = m === 1 ? y - 1 : y
    const pm = m === 1 ? 12 : m - 1
    return {
      current: { from: `${y}-${pad(m)}-01`, to: today },
      previous: { from: `${py}-${pad(pm)}-01`, to: clamped(py, pm, d) },
    }
  }
  if (kind === 'year') {
    return {
      current: { from: `${y}-01-01`, to: today },
      previous: { from: `${y - 1}-01-01`, to: clamped(y - 1, m, d) },
    }
  }
  return { current: { from: '0000-01-01', to: today }, previous: null }
}

export const inRange = (date: string, range: DateRange): boolean =>
  date >= range.from && date <= range.to

export interface RecordInputs {
  days: Array<Pick<DayRecord, 'date' | 'verdict' | 'paused'>>
  /** The local date of each finished workout. */
  workouts: string[]
  sleep: Array<{ date: string; minutes: number }>
  weights: Array<{ date: string; kg: number }>
  /** Spend, in paise, by date: expenses minus money back. */
  spend: Array<{ date: string; paise: number }>
  steps: Array<{ date: string; steps: number }>
}

export type Tone = 'good' | 'bad' | 'plain'

export interface Tile {
  key: 'won' | 'workouts' | 'sleep' | 'weight' | 'spent' | 'steps'
  label: string
  value: string
  /** The change on the range before; null when there is nothing to compare. */
  delta: string | null
  tone: Tone
}

const MINUS = '−'

/** "+2", "−1" or "0" with a unit. */
function signed(n: number, unit = ''): string {
  if (n === 0) return `0${unit}`
  return `${n > 0 ? '+' : MINUS}${Math.abs(n)}${unit}`
}

/** 408 minutes as "6:48". */
export function hoursMinutes(minutes: number): string {
  const total = Math.round(minutes)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const round1 = (n: number) => Math.round(n * 10) / 10

const average = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length

const toneFor = (change: number, higherIsGood: boolean): Tone =>
  change === 0 ? 'plain' : change > 0 === higherIsGood ? 'good' : 'bad'

/** Won days out of the days that were scored (won or lost); paused and open days are left out. */
export function wonOfScored(
  days: RecordInputs['days'],
  range: DateRange,
): { won: number; scored: number } {
  let won = 0
  let scored = 0
  for (const day of days) {
    if (!inRange(day.date, range) || day.paused) continue
    if (day.verdict === 'won') won += 1
    if (day.verdict) scored += 1
  }
  return { won, scored }
}

/** The six tiles for a range, each with its change on `previous` (null for All time). */
export function scorecard(
  inputs: RecordInputs,
  current: DateRange,
  previous: DateRange | null,
): Tile[] {
  const tiles: Tile[] = []

  const nowWon = wonOfScored(inputs.days, current)
  const beforeWon = previous ? wonOfScored(inputs.days, previous) : null
  tiles.push({
    key: 'won',
    label: 'Won days',
    value: nowWon.scored === 0 ? '—' : `${nowWon.won} / ${nowWon.scored}`,
    delta:
      beforeWon && beforeWon.scored > 0 && nowWon.scored > 0
        ? signed(nowWon.won - beforeWon.won)
        : null,
    tone: beforeWon && nowWon.scored > 0 ? toneFor(nowWon.won - beforeWon.won, true) : 'plain',
  })

  const nowTrain = inputs.workouts.filter((d) => inRange(d, current)).length
  const beforeTrain = previous ? inputs.workouts.filter((d) => inRange(d, previous)).length : null
  tiles.push({
    key: 'workouts',
    label: 'Workouts',
    value: String(nowTrain),
    delta: beforeTrain === null ? null : signed(nowTrain - beforeTrain),
    tone: beforeTrain === null ? 'plain' : toneFor(nowTrain - beforeTrain, true),
  })

  const sleepIn = (range: DateRange) =>
    average(inputs.sleep.filter((s) => inRange(s.date, range)).map((s) => s.minutes))
  const nowSleep = sleepIn(current)
  const beforeSleep = previous ? sleepIn(previous) : null
  const sleepChange =
    nowSleep !== null && beforeSleep !== null ? Math.round(nowSleep - beforeSleep) : null
  tiles.push({
    key: 'sleep',
    label: 'Sleep, avg',
    value: nowSleep === null ? '—' : hoursMinutes(nowSleep),
    delta: sleepChange === null ? null : signed(sleepChange, ' min'),
    tone: sleepChange === null ? 'plain' : toneFor(sleepChange, true),
  })

  // Weight: the latest reading in the range; the change is against the reading before it
  // (the earliest in the range, or the last one before the range when there is only one).
  const ordered = [...inputs.weights].sort((a, b) => a.date.localeCompare(b.date))
  const inside = ordered.filter((w) => inRange(w.date, current))
  const latest = inside.at(-1)
  let reference: number | undefined
  if (latest) {
    if (inside.length > 1) reference = inside[0]!.kg
    else reference = ordered.filter((w) => w.date < current.from).at(-1)?.kg
  }
  const weightChange = latest && reference !== undefined ? round1(latest.kg - reference) : null
  tiles.push({
    key: 'weight',
    label: 'Weight',
    value: latest ? `${round1(latest.kg)} kg` : '—',
    delta:
      weightChange === null
        ? null
        : weightChange === 0
          ? '0 kg'
          : `${weightChange > 0 ? '+' : MINUS}${Math.abs(weightChange)} kg`,
    // Whether up or down is good depends on the goal, so it is never coloured.
    tone: 'plain',
  })

  const spendIn = (range: DateRange) =>
    inputs.spend.filter((s) => inRange(s.date, range)).reduce((sum, s) => sum + s.paise, 0)
  const nowSpend = spendIn(current)
  const beforeSpend = previous ? spendIn(previous) : null
  const spendChange = beforeSpend === null ? null : nowSpend - beforeSpend
  tiles.push({
    key: 'spent',
    label: 'Spent',
    value: formatWholeINR(nowSpend),
    delta:
      spendChange === null || (beforeSpend === 0 && nowSpend === 0)
        ? null
        : spendChange === 0
          ? 'Same as before'
          : `${spendChange > 0 ? '+' : MINUS}${formatWholeINR(Math.abs(spendChange))}`,
    tone: spendChange === null ? 'plain' : toneFor(spendChange, false),
  })

  const stepsIn = (range: DateRange) =>
    average(inputs.steps.filter((s) => inRange(s.date, range)).map((s) => s.steps))
  const nowSteps = stepsIn(current)
  const beforeSteps = previous ? stepsIn(previous) : null
  const stepsChange =
    nowSteps !== null && beforeSteps !== null ? Math.round(nowSteps - beforeSteps) : null
  tiles.push({
    key: 'steps',
    label: 'Steps, avg',
    value: nowSteps === null ? '—' : Math.round(nowSteps).toLocaleString('en-IN'),
    delta: stepsChange === null ? null : signed(stepsChange),
    tone: stepsChange === null ? 'plain' : toneFor(stepsChange, true),
  })

  return tiles
}
