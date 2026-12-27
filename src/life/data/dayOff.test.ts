import { describe, expect, it } from 'vitest'
import {
  carve,
  dayOffOn,
  dayOffTitle,
  holdWords,
  nextDayOff,
  overRestLimit,
  pausedNames,
  pausesHabit,
  untilText,
  type DayOff,
} from './dayOff'

const off = (from: string, to: string | null, extra: Partial<DayOff> = {}): DayOff => ({
  id: from,
  kind: 'travel',
  from,
  to,
  habits: ['a'],
  ...extra,
})
const spans = (list: DayOff[]) => list.map((o) => [o.from, o.to])
const cut = (list: DayOff[], from: string, to: string | null) =>
  spans(carve(list, from, to, () => 'new'))

describe('finding a day off', () => {
  const list = [off('2026-12-26', '2027-01-03'), off('2027-02-01', null)]
  it('covers both ends, and an open one never ends', () => {
    expect(dayOffOn(list, '2026-12-25')).toBeUndefined()
    expect(dayOffOn(list, '2026-12-26')?.id).toBe('2026-12-26')
    expect(dayOffOn(list, '2027-01-03')?.id).toBe('2026-12-26')
    expect(dayOffOn(list, '2027-01-04')).toBeUndefined()
    expect(dayOffOn(list, '2028-01-01')?.id).toBe('2027-02-01')
  })
  it('knows the next one ahead', () => {
    expect(nextDayOff(list, '2026-12-20')?.from).toBe('2026-12-26')
    expect(nextDayOff(list, '2026-12-26')?.from).toBe('2027-02-01')
    expect(nextDayOff(list, '2027-02-01')).toBeUndefined()
  })
  it('leaves out a habit day that was taken back', () => {
    const o = off('2026-12-26', '2026-12-28', { except: ['2026-12-27:a'] })
    expect(pausesHabit(o, 'a', '2026-12-26')).toBe(true)
    expect(pausesHabit(o, 'a', '2026-12-27')).toBe(false)
    expect(pausesHabit(o, 'b', '2026-12-26')).toBe(false)
  })
})

describe('carve', () => {
  it('leaves other dates alone, trims, splits and removes', () => {
    const list = [off('2026-12-10', '2026-12-20')]
    expect(cut(list, '2026-12-21', '2026-12-22')).toEqual([['2026-12-10', '2026-12-20']])
    expect(cut(list, '2026-12-18', '2026-12-25')).toEqual([['2026-12-10', '2026-12-17']])
    expect(cut(list, '2026-12-05', '2026-12-12')).toEqual([['2026-12-13', '2026-12-20']])
    expect(cut(list, '2026-12-12', '2026-12-12')).toEqual([
      ['2026-12-10', '2026-12-11'],
      ['2026-12-13', '2026-12-20'],
    ])
    expect(cut(list, '2026-12-01', null)).toEqual([])
  })
  it('handles an open one', () => {
    const list = [off('2026-12-10', null)]
    expect(cut(list, '2026-12-12', '2026-12-12')).toEqual([
      ['2026-12-10', '2026-12-11'],
      ['2026-12-13', null],
    ])
    expect(cut(list, '2026-12-01', '2026-12-05')).toEqual([['2026-12-10', null]])
  })
})

describe('the rest limit', () => {
  it('is two days in a Monday-to-Sunday week', () => {
    // Mon 21 to Sun 27 Dec 2026.
    expect(overRestLimit(['2026-12-23', '2026-12-24'], new Set())).toEqual([])
    expect(overRestLimit(['2026-12-23'], new Set(['2026-12-21', '2026-12-22']))).toEqual([
      '2026-12-21',
    ])
    expect(
      overRestLimit(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29'], new Set()),
    ).toEqual([])
    // A day already used is not counted twice.
    expect(overRestLimit(['2026-12-22'], new Set(['2026-12-21', '2026-12-22']))).toEqual([])
  })
})

describe('the words', () => {
  it('titles a day off', () => {
    const v = off('2026-12-26', '2027-01-03')
    expect(dayOffTitle(v, '2026-12-24')).toBe('Vacation starts Sat 26 Dec')
    expect(dayOffTitle(v, '2026-12-26')).toBe('Vacation · day 1 of 9')
    expect(dayOffTitle(off('2026-12-26', '2026-12-26', { kind: 'rest' }), '2026-12-26')).toBe(
      'Rest day',
    )
    expect(dayOffTitle(off('2026-12-20', null, { kind: 'injury' }), '2026-12-22')).toBe(
      'Injury · day 3',
    )
  })
  it('says how long', () => {
    expect(untilText({ to: '2027-01-03' }, '2026-12-26', '2026-12-26')).toBe('until 3 Jan')
    expect(untilText({ to: '2026-12-26' }, '2026-12-26', '2026-12-26')).toBe('today')
    expect(untilText({ to: '2026-12-24' }, '2026-12-24', '2026-12-26')).toBe('on 24 Dec')
    expect(untilText({ to: null }, '2026-12-26', '2026-12-26')).toBe("until you're back")
  })
  it('says when a paused habit picks up', () => {
    const t = '2026-12-26'
    expect(holdWords('travel', { to: '2027-01-03' }, 12, t)).toEqual({
      title: 'On hold until 3 Jan',
      sub: 'Vacation. Picks up at 12 on Mon\u00a04\u00a0Jan',
    })
    expect(holdWords('injury', { to: null }, 0, t)).toEqual({
      title: "On hold until you're back",
      sub: "Injury. Starts again when you're back",
    })
    expect(holdWords('rest', undefined, 3, t)).toEqual({
      title: 'On hold today',
      sub: 'Rest. Picks up at 3 tomorrow',
    })
  })
  it('names what is paused', () => {
    expect(pausedNames(['A', 'B'], 6)).toBe('A and B')
    expect(pausedNames(['A', 'B', 'C'], 6)).toBe('3 habits')
    expect(pausedNames(['A', 'B', 'C'], 3)).toBe('Everything')
  })
})
