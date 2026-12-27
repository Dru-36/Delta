import { describe, expect, it } from 'vitest'
import type { DayMiss, DayRecord } from '../../data/dayRules'
import { MISS_WINDOW_DAYS, missInsights } from './missInsights'
import type { Habit, HabitLog } from './types'

const habit: Habit = {
  id: 'h1',
  name: 'Piano Practice',
  type: 'boolean',
  frequency: { type: 'daily' },
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
}
const TODAY = '2026-12-04'

function day(date: string, misses: DayMiss[] = [], extra: Partial<DayRecord> = {}): DayRecord {
  return { date, nonNegotiables: [], safeToSpendPaise: 0, misses, ...extra }
}
const bucket = (reason: string, detail: string, also?: DayMiss['also'], refId = 'h1'): DayMiss => ({
  kind: 'habit',
  refId,
  reason: reason as DayMiss['reason'],
  detail: detail as DayMiss['detail'],
  ...(also ? { also } : {}),
})
const older = (reason: string): DayMiss => ({
  kind: 'habit',
  refId: 'h1',
  reason: reason as DayMiss['reason'],
})
const log = (date: string, extra: Partial<HabitLog> = {}): HabitLog =>
  ({ habitId: 'h1', date, completed: true, ...extra }) as HabitLog
const slept = [{ reason: 'body', detail: 'slept_badly' }]

describe('missInsights', () => {
  it('returns null below three misses in 90 days', () => {
    const days = [
      day('2026-12-01', [bucket('social', 'night_out')]),
      day('2026-12-02', [bucket('social', 'night_out')]),
    ]
    expect(missInsights(habit, days, [], TODAY)).toBeNull()
  })

  it('ignores other habits, non-negotiables and misses outside 90 days', () => {
    const days = [
      day('2026-12-01', [bucket('social', 'night_out', undefined, 'other')]),
      day('2026-12-02', [
        { kind: 'non_negotiable', refId: 'h1', reason: 'social', detail: 'night_out' },
      ]),
      day('2026-12-03', [bucket('social', 'night_out')]),
      day('2026-12-04', [bucket('social', 'night_out')]),
      day('2026-08-01', [bucket('social', 'night_out')]),
    ]
    expect(MISS_WINDOW_DAYS).toBe(90)
    expect(missInsights(habit, days, [], TODAY)).toBeNull()
  })

  const days = [
    day('2026-12-01', [bucket('social', 'night_out', slept)]),
    day('2026-11-30', [bucket('social', 'night_out', slept)]),
    day('2026-12-02', [bucket('social', 'night_out')]),
    day('2026-11-28', [bucket('work', 'worked_late')]),
    day('2026-11-25', [bucket('body', 'tired_low')]),
    day('2026-11-24', [older('chose_not_to')]),
    day('2026-11-23', [{ kind: 'habit', refId: 'h1', reason: 'energy', detail: 'tired' }]),
  ]

  it('builds the lead, rows, also lines and older line', () => {
    const r = missInsights(habit, days, [], TODAY)!
    expect(r.total).toBe(7)
    expect(r.counted).toBe(5)
    expect(r.lead).toEqual({ bucket: 'Social', rest: ': night out or party on 3 of 5 misses.' })
    expect(r.rows.map((x) => [x.label, x.bucketLabel, x.count])).toEqual([
      ['Night out or party', 'Social', 3],
      ['Worked late', 'Work', 1],
      ['Tired or low', 'Body', 1],
    ])
    expect(r.alsoLines).toEqual(['Night out or party: also slept badly 2 of 3.'])
    expect(r.older).toBe('2 older misses.')
  })

  it('shows when older misses alone reach three, with no lead', () => {
    const d = [1, 2, 3].map((n) => day(`2026-12-0${n}`, [older('no_time')]))
    const r = missInsights(habit, d, [], TODAY)!
    expect(r.lead).toBeNull()
    expect(r.older).toBe('3 older misses.')
  })

  it("lists set-aside days by kind from the habit's logs", () => {
    const logs = [
      log('2026-12-03', { completed: false, excused: 'injury' }),
      log('2026-12-02', { completed: false, excused: 'injury' }),
      log('2026-12-01', { completed: false, excused: 'rest' }),
    ]
    expect(missInsights(habit, days, logs, TODAY)!.setAside).toBe('Set aside: Injury 2, Rest 1.')
    expect(missInsights(habit, days, [], TODAY)!.setAside).toBeNull()
  })

  it('builds a 28-day strip coloured by bucket, oldest first', () => {
    const logs = [log('2026-12-04'), log('2026-12-03', { completed: false, excused: 'rest' })]
    const r = missInsights(habit, days, logs, TODAY)!
    expect(r.strip).toHaveLength(28)
    expect(r.strip[0]!.date).toBe('2026-11-07')
    expect(r.strip[27]).toEqual({ date: '2026-12-04', state: 'done' })
    const at = (d: string) => r.strip.find((s) => s.date === d)!.state
    expect(at('2026-12-01')).toBe('social')
    expect(at('2026-11-28')).toBe('work')
    expect(at('2026-11-25')).toBe('body')
    expect(at('2026-11-24')).toBe('older')
    expect(at('2026-12-03')).toBe('set_aside')
    expect(at('2026-11-10')).toBe('none')
  })
})
