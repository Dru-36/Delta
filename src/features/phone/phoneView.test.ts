import { describe, expect, it } from 'vitest'
import type { PhoneSession, PhoneUse } from '../../life/services/phoneUse'
import { shiftISODate } from '../../life/shared/lib/dates'
import { buildPhoneView, longestGap, phoneRecord, phoneSentence } from './phoneView'

const TODAY = '2026-12-24'
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00`)
const LIMIT = { up: 510, down: 1380 }
const DAY: PhoneSession[] = [
  [480, 490],
  [600, 620],
  [1200, 1230],
  [1350, 1360],
]
/** `count` past days like DAY, and today until 10:20. */
const use = (count: number, asOf = at(TODAY, '10:20')): PhoneUse => ({
  asOf: asOf.toISOString(),
  days: {
    ...Object.fromEntries(
      Array.from({ length: count }, (_, i) => [shiftISODate(TODAY, -count + i), DAY]),
    ),
    [TODAY]: [
      [485, 488],
      [560, null],
    ],
  },
})
const NOW = at(TODAY, '10:30')

describe('buildPhoneView', () => {
  it('leaves last use out of a day still going', () => {
    const v = buildPhoneView(TODAY, use(5), {}, NOW)
    expect(v).toMatchObject({ live: true, first: 485, down: null, unlocks: 2, screenMin: 3 })
    expect(v.asOf).toBe(620)
  })
  it('compares today with the same time on full days, never the day collecting began', () => {
    // 4 full days: by 10:20 each had 2 unlocks and 30 minutes.
    expect(buildPhoneView(TODAY, use(5), {}, NOW).usual).toEqual({ unlocks: 2, screenMin: 30 })
    expect(buildPhoneView(TODAY, use(3), {}, NOW).usual).toBeNull()
  })
  it('compares a finished day with whole days before it', () => {
    const v = buildPhoneView('2026-12-23', use(6), {}, NOW)
    expect(v).toMatchObject({ live: false, down: 1360, screenMin: 70, asOf: null })
    expect(v.usual).toEqual({ unlocks: 4, screenMin: 70 })
  })
  it('keeps yesterday open until the phone reports after it', () => {
    const v = buildPhoneView('2026-12-23', use(5, at('2026-12-23', '22:10')), {}, NOW)
    expect(v).toMatchObject({ live: true, down: null })
  })
  it('takes first use and phone down from the morning message when it has them', () => {
    const times = { '2026-12-23': { up: 470, down: 1375 } }
    const v = buildPhoneView('2026-12-23', use(5), times, NOW)
    expect([v.first, v.down]).toEqual([470, 1375])
  })
  it('shows days known only from the morning message in the two weeks', () => {
    const times = { '2026-12-10': { up: 500, down: 1370 }, '2026-12-09': { up: 500 } }
    const v = buildPhoneView(TODAY, use(2), times, NOW)
    expect(v.rows.map((r) => r.date)).toEqual(['2026-12-10', '2026-12-22', '2026-12-23'])
    // Collecting began on the 22nd: its first use would be wrong.
    expect(v.rows[1]).toMatchObject({ up: null, down: 1360 })
  })
  it('averages unlocks for the last 7 days and the 7 before', () => {
    const v = buildPhoneView(TODAY, use(12), {}, NOW)
    expect(v.unlocksByDay).toHaveLength(14)
    expect(v.week).toEqual({ last: 4, before: 4 })
    expect(buildPhoneView(TODAY, use(8), {}, NOW).week).toEqual({ last: 4, before: null })
  })
  it('is empty, not wrong, before anything is sent today', () => {
    const u = use(5, at('2026-12-23', '22:10'))
    delete u.days[TODAY]
    expect(buildPhoneView(TODAY, u, {}, NOW)).toMatchObject({
      first: null,
      unlocks: null,
      screenMin: null,
      gap: null,
    })
  })
})

it('finds the longest break, whatever overlaps', () => {
  expect(longestGap(DAY)).toEqual({ from: 620, to: 1200 })
  expect(
    longestGap([
      [480, 700],
      [500, 510],
      [720, 730],
    ]),
  ).toEqual({ from: 700, to: 720 })
  expect(longestGap([[480, 490]])).toBeNull()
})

it('counts nights and mornings against the set times', () => {
  const rows = [
    { date: 'a', up: 510, down: 1380 },
    { date: 'b', up: 509, down: 1380 },
    { date: 'c', up: null, down: 1500 },
    { date: 'd', up: 679, down: null },
  ]
  expect(phoneRecord(rows, LIMIT)).toEqual({ nights: 3, nightsMet: 2, morningsMet: 2, bothMet: 1 })
})

it('says early starts end late only when every one did', () => {
  const v = buildPhoneView('2026-12-23', use(5), {}, NOW)
  const say = (rows: typeof v.rows) => phoneSentence({ ...v, rows }, LIMIT, String, String)
  const early = { date: 'a', up: 480, down: 1440 }
  expect(say([early, early])).toMatch(/^All 2 days you started/)
  expect(say([early, early, { ...early, down: 1300 }])).toBe(
    'Your longest break was 580, from 620 to 1200.',
  )
})
