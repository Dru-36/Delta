import { describe, expect, it } from 'vitest'
import {
  buildSchedule,
  dayLabel,
  localInstant,
  openBody,
  type OpenDayInput,
  type ScheduleInput,
} from './schedule'

const TODAY = '2026-12-19'
const at = (date: string, h: number, m = 0) => localInstant(date, h, m).toISOString()

const day = (date: string, over: Partial<OpenDayInput> = {}): OpenDayInput => ({
  date,
  toDecide: 2,
  names: ['Read', 'Water'],
  autoWaiting: 0,
  autoNames: [],
  ...over,
})

const input = (over: Partial<ScheduleInput> = {}): ScheduleInput => ({
  today: TODAY,
  reviewStartHour: 20,
  todayReviewed: false,
  openDays: [],
  ...over,
})

describe('openBody', () => {
  it('names the habits and the auto ones still waiting', () => {
    expect(openBody(day(TODAY, { autoWaiting: 1, autoNames: ['Steps'] }))).toBe(
      '2 habits need you: Read, Water. Steps will settle by itself.',
    )
    expect(openBody(day(TODAY, { autoWaiting: 2, autoNames: ['Steps', 'Sleep'] }))).toBe(
      '2 habits need you: Read, Water. Steps and Sleep will settle by themselves.',
    )
    expect(openBody(day(TODAY, { toDecide: 1, names: ['Read'] }))).toBe('1 habit needs you: Read.')
  })

  it('counts private habits without naming them', () => {
    expect(openBody(day(TODAY, { toDecide: 3, names: ['Read'] }))).toBe(
      '3 habits need you: Read and 2 more.',
    )
    expect(openBody(day(TODAY, { names: [], autoWaiting: 1, autoNames: [] }))).toBe(
      '2 habits need you. 1 habit will settle by itself.',
    )
  })

  it('shows at most three names', () => {
    expect(openBody(day(TODAY, { toDecide: 5, names: ['A', 'B', 'C', 'D', 'E'] }))).toBe(
      '5 habits need you: A, B, C and 2 more.',
    )
  })
})

describe('dayLabel', () => {
  it('reads "Thu 17 Dec"', () => {
    expect(dayLabel('2026-12-17')).toBe('Thu 17 Dec')
  })
})

describe('buildSchedule', () => {
  const morning = localInstant(TODAY, 9)

  it('today with something to decide: 20:00 and 22:30, then the next 4 days generic', () => {
    const items = buildSchedule(
      input({ openDays: [day(TODAY, { autoWaiting: 1, autoNames: ['Steps'] })] }),
      morning,
    )
    const tags = items.map((i) => i.tag)
    expect(tags).toEqual([
      'review:2026-12-19',
      'last-call:2026-12-19',
      'review:2026-12-20',
      'last-call:2026-12-20',
      'review:2026-12-21',
      'last-call:2026-12-21',
      'review:2026-12-22',
      'last-call:2026-12-22',
      'closing:2026-12-19',
      'review:2026-12-23',
      'last-call:2026-12-23',
    ])
    const [open, last] = items
    expect(open).toEqual({
      tag: 'review:2026-12-19',
      at: at(TODAY, 20),
      title: 'Review is open',
      body: '2 habits need you: Read, Water. Steps will settle by itself.',
      url: '/review',
      badge: 2,
    })
    expect(last).toMatchObject({
      at: at(TODAY, 22, 30),
      title: '30 minutes left',
      body: 'Still 2 to decide.',
    })
    const generic = items.find((i) => i.tag === 'review:2026-12-21')
    expect(generic).toEqual({
      tag: 'review:2026-12-21',
      at: at('2026-12-21', 20),
      title: 'Review is open',
      body: 'Your review is open till 23:00.',
      url: '/review',
    })
    expect(items.find((i) => i.tag === 'last-call:2026-12-21')?.body).toBe(
      'Your review closes at 23:00.',
    )
  })

  it('nothing for today once reviewed, or with nothing to decide', () => {
    const reviewed = buildSchedule(input({ todayReviewed: true, openDays: [] }), morning)
    expect(reviewed.some((i) => i.tag.endsWith(TODAY))).toBe(false)
    expect(reviewed).toHaveLength(8)
    const none = buildSchedule(input({ openDays: [day(TODAY, { toDecide: 0 })] }), morning)
    expect(none.some((i) => i.tag.endsWith(TODAY))).toBe(false)
  })

  it('skips times already past', () => {
    const items = buildSchedule(input({ openDays: [day(TODAY)] }), localInstant(TODAY, 21))
    expect(items.map((i) => i.tag)).toContain('last-call:2026-12-19')
    expect(items.map((i) => i.tag)).not.toContain('review:2026-12-19')
    const late = buildSchedule(input({ openDays: [day(TODAY)] }), localInstant(TODAY, 22, 45))
    expect(late.some((i) => /^(review|last-call):2026-12-19$/.test(i.tag))).toBe(false)
  })

  it('warns at 20:00 on an open day’s last grace night, tonight included', () => {
    const items = buildSchedule(
      input({
        todayReviewed: true,
        openDays: [day('2026-12-15', { toDecide: 1 }), day('2026-12-17', { toDecide: 3 })],
      }),
      morning,
    )
    const closing15 = items.find((i) => i.tag === 'closing:2026-12-15')
    expect(closing15).toEqual({
      tag: 'closing:2026-12-15',
      at: at(TODAY, 20),
      title: 'Tue 15 Dec closes tonight',
      body: "1 habit undecided. Finish them or it's stamped lost.",
      url: '/review/2026-12-15',
      badge: 4,
    })
    expect(items.find((i) => i.tag === 'closing:2026-12-17')).toMatchObject({
      at: at('2026-12-21', 20),
      title: 'Thu 17 Dec closes tonight',
      body: "3 habits undecided. Finish them or it's stamped lost.",
    })
  })

  it('follows the review hour', () => {
    const items = buildSchedule(input({ reviewStartHour: 21, openDays: [day(TODAY)] }), morning)
    expect(items[0]).toMatchObject({ tag: 'review:2026-12-19', at: at(TODAY, 21) })
    expect(items[1]).toMatchObject({ tag: 'last-call:2026-12-19', at: at(TODAY, 23, 30) })
    expect(items.find((i) => i.tag === 'review:2026-12-20')?.body).toBe(
      'Your review is open till 00:00.',
    )
  })

  it('stays well under the Worker’s 40-item cap', () => {
    const openDays = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', TODAY].map((d) =>
      day(d),
    )
    expect(buildSchedule(input({ openDays }), morning).length).toBeLessThanOrEqual(40)
  })
})
