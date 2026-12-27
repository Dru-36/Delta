import { describe, expect, it } from 'vitest'
import type { RecordInputs } from '../../life/services/recordScore'
import {
  dayRange,
  firstRecordedDay,
  hasSeries,
  headline,
  metricSeries,
  periodRanges,
  pixelGrid,
  rangeCaption,
  runs,
  sinceLabel,
  sparkline,
} from './recordView'

type Day = RecordInputs['days'][number] & { unscored?: boolean }

const empty: RecordInputs = { days: [], workouts: [], sleep: [], weights: [], spend: [], steps: [] }

/** Days from `from` for `verdicts.length` days: w won, l lost, p paused, u nothing due, - nothing. */
function daysFrom(from: string, verdicts: string): Day[] {
  const out: Day[] = []
  const start = new Date(`${from}T12:00:00`)
  for (let i = 0; i < verdicts.length; i += 1) {
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const v = verdicts[i]
    if (v === 'w') out.push({ date, verdict: 'won' })
    if (v === 'l') out.push({ date, verdict: 'lost' })
    if (v === 'p') out.push({ date, paused: 'rest' })
    if (v === 'u') out.push({ date, unscored: true })
  }
  return out
}

describe('captions', () => {
  it('reads as a human date range', () => {
    expect(dayRange({ from: '2026-12-14', to: '2026-12-20' })).toBe('14 – 20 Dec')
    expect(dayRange({ from: '2026-11-29', to: '2026-12-02' })).toBe('29 Nov – 2 Dec')
    expect(dayRange({ from: '2026-12-20', to: '2026-12-20' })).toBe('20 Dec')
  })
  it('says what the range is compared with, with no ISO dates', () => {
    // 2026-12-16 is a Wednesday; weeks start on Sunday.
    expect(rangeCaption('week', '2026-12-16')).toBe('13 – 16 Dec, against the same days last week')
    expect(rangeCaption('month', '2026-12-21')).toBe('1 – 21 Dec, against the same days last month')
    expect(rangeCaption('month', '2026-12-01')).toBe('1 Dec, against the same days last month')
  })
  it('names where All time starts', () => {
    expect(sinceLabel('2025-03-14')).toBe('Since Mar 2025')
  })
})

describe('periodRanges', () => {
  it('gives six Sunday weeks, the last running to today', () => {
    const r = periodRanges('week', '2026-12-16')
    expect(r).toHaveLength(6)
    expect(r[0]).toEqual({ from: '2026-11-08', to: '2026-11-14' })
    expect(r[5]).toEqual({ from: '2026-12-13', to: '2026-12-16' })
  })
  it('gives six calendar months across a year end', () => {
    const r = periodRanges('month', '2026-02-10')
    expect(r[0]).toEqual({ from: '2025-09-01', to: '2025-09-30' })
    expect(r[4]).toEqual({ from: '2026-01-01', to: '2026-01-31' })
    expect(r[5]).toEqual({ from: '2026-02-01', to: '2026-02-10' })
  })
})

describe('metricSeries', () => {
  const ranges = periodRanges('week', '2026-12-16', 3)
  it('totals, averages and last readings per period, null where nothing was logged', () => {
    const inputs: RecordInputs = {
      ...empty,
      days: daysFrom('2026-11-29', 'wwl----' + 'p------' + 'ww'),
      workouts: ['2026-11-30', '2026-12-01', '2026-12-14'],
      sleep: [
        { date: '2026-11-30', minutes: 400 },
        { date: '2026-12-01', minutes: 440 },
      ],
      weights: [
        { date: '2026-12-01', kg: 80 },
        { date: '2026-11-30', kg: 81 },
        { date: '2026-12-15', kg: 79.5 },
      ],
      spend: [{ date: '2026-12-14', paise: 5000 }],
      steps: [{ date: '2026-12-09', steps: 9000 }],
    }
    const s = metricSeries(inputs, ranges)
    expect(s.won).toEqual([2, null, 2])
    expect(s.workouts).toEqual([2, 0, 1])
    expect(s.sleep).toEqual([420, null, null])
    expect(s.weight).toEqual([80, null, 79.5])
    expect(s.spent).toEqual([0, 0, 5000])
    expect(s.steps).toEqual([null, 9000, null])
  })
})

describe('sparkline', () => {
  it('is left out with fewer than two points, or when every point is zero', () => {
    expect(hasSeries([null, null, 4])).toBe(false)
    expect(hasSeries([0, 0, 0, 0])).toBe(false)
    expect(hasSeries([0, 2])).toBe(true)
    expect(sparkline([0, 0, 0], 60, 20)).toBeNull()
  })
  it('runs low to high inside the box, with a dot on the current period', () => {
    const s = sparkline([1, 3, 2], 64, 24, 4)!
    expect(s.points).toBe('4,20 32,4 60,12')
    expect(s.last).toEqual({ x: 60, y: 12 })
  })
  it('leaves a gap for a period with nothing, and no dot when the current one is empty', () => {
    const s = sparkline([5, null, 5, null], 64, 24, 4)!
    expect(s.points).toBe('4,12 41.3,12')
    expect(s.last).toBeNull()
  })
})

describe('headline', () => {
  it('says nothing when no day was scored', () => {
    expect(headline([], 'week', '2026-12-16')).toEqual({ won: 0, scored: 0, qualifier: null })
  })
  it('calls the best of the last six weeks when it is', () => {
    // Weeks from Sun 8 Nov: 2, 1, 3, 2, 2 won; this week (13–16 Dec) 4 of 4.
    const days = daysFrom(
      '2026-11-08',
      'wwlllll' + 'wllllll' + 'wwwllll' + 'wwlllll' + 'wwlllll' + 'wwww',
    )
    expect(headline(days, 'week', '2026-12-16')).toEqual({
      won: 4,
      scored: 4,
      qualifier: { text: 'your best week in 6 weeks', tone: 'good' },
    })
  })
  it('compares with the same days last week otherwise', () => {
    const lastWeek = daysFrom('2026-12-06', 'wwww')
    expect(
      headline([...lastWeek, ...daysFrom('2026-12-13', 'wwlw')], 'week', '2026-12-16'),
    ).toMatchObject({ won: 3, qualifier: { text: '1 fewer than last week', tone: 'bad' } })
    expect(
      headline([...lastWeek, ...daysFrom('2026-12-13', 'wwww')], 'week', '2026-12-16').qualifier,
    ).toEqual({ text: 'same as last week', tone: 'plain' })
    expect(
      headline(
        [...daysFrom('2026-12-06', 'wlll'), ...daysFrom('2026-12-13', 'wwlw')],
        'week',
        '2026-12-16',
      ).qualifier,
    ).toEqual({ text: '2 more than last week', tone: 'good' })
  })
  it('says every day was won when there is nothing to compare', () => {
    expect(headline(daysFrom('2026-12-13', 'wpww'), 'week', '2026-12-16')).toEqual({
      won: 3,
      scored: 3,
      qualifier: { text: 'every scored day won', tone: 'good' },
    })
    expect(headline(daysFrom('2026-12-13', 'wl'), 'week', '2026-12-16').qualifier).toBeNull()
  })
  it('works by month too', () => {
    const days = [...daysFrom('2026-11-01', 'wwlw'), ...daysFrom('2026-12-01', 'wwww')]
    expect(headline(days, 'month', '2026-12-04').qualifier).toEqual({
      text: '1 more than last month',
      tone: 'good',
    })
  })
})

describe('pixelGrid', () => {
  it('lays a year out Monday-first in two half-year strips, future days marked, outside days left out', () => {
    const days = daysFrom('2026-01-01', 'wlpu-')
    const g = pixelGrid(days, '2026-01-01', '2026-12-31', '2026-01-04')
    expect(g.years).toHaveLength(1)
    const strips = g.years[0]!.strips
    expect(strips).toHaveLength(2)
    // 1 Jan 2026 is a Thursday: Monday to Wednesday of that week are outside the year.
    const firstCol = strips[0]!.cols[0]!
    expect(firstCol.slice(0, 3)).toEqual([null, null, null])
    expect(firstCol.slice(3).map((c) => c?.state)).toEqual(['won', 'lost', 'rest', 'rest'])
    expect(firstCol[6]?.today).toBe(true)
    expect(strips[0]!.cols[1]![0]?.state).toBe('future')
    expect(strips[0]!.months[0]).toBe('Jan')
    // Cut at the half-year: June ends the first strip, July opens the second.
    expect(strips[0]!.cols.at(-1)!.filter(Boolean).at(-1)?.date).toBe('2026-06-30')
    expect(strips[1]!.cols[0]!.filter(Boolean)[0]?.date).toBe('2026-07-01')
    expect(strips[1]!.months[0]).toBe('Jul')
    expect(strips[0]!.months.filter(Boolean)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'])
    const cells = strips.flatMap((s) => s.cols.flat()).filter(Boolean)
    expect(cells).toHaveLength(365)
    expect(g.summary).toEqual({ won: 1, lost: 1, rest: 2, scored: 2, pct: 50 })
  })
  it('groups All time by year, newest first', () => {
    const days = [...daysFrom('2025-12-30', 'www'), ...daysFrom('2026-01-02', 'l')]
    const g = pixelGrid(days, '2025-12-30', '2026-01-02', '2026-01-02')
    expect(g.years.map((y) => y.year)).toEqual([2026, 2025])
    expect(g.years[0]!.strips).toHaveLength(1)
    expect(g.summary).toEqual({ won: 3, lost: 1, rest: 0, scored: 4, pct: 75 })
  })
  it('finds the first recorded day', () => {
    expect(firstRecordedDay([])).toBeNull()
    expect(firstRecordedDay([{ date: '2026-05-02' }, ...daysFrom('2026-05-04', 'pw')])).toBe(
      '2026-05-04',
    )
  })
})

describe('runs', () => {
  it('gives the best run in the range and the run going now', () => {
    const days = daysFrom('2026-12-01', 'wwwwlwwpw')
    expect(runs(days, { from: '2026-12-01', to: '2026-12-09' }, '2026-12-09')).toEqual({
      best: 4,
      now: 3,
    })
    expect(runs(days, { from: '2026-12-05', to: '2026-12-09' }, '2026-12-09').best).toBe(3)
  })
})
