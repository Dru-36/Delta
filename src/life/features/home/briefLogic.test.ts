import { describe, expect, it } from 'vitest'
import { linePresets, restPerDay, stepLine, yesterdayNote } from './briefLogic'

const rupees = (n: number) => n * 100

describe('linePresets', () => {
  it("keeps the month's pace as Normal and rounds Tight down, Loose up, to ₹100", () => {
    expect(linePresets(rupees(1800), rupees(41400))).toEqual({
      tight: rupees(1400),
      normal: rupees(1800),
      loose: rupees(2200),
    })
    expect(linePresets(rupees(1833), rupees(41400))).toEqual({
      tight: rupees(1400),
      normal: rupees(1833),
      loose: rupees(2200),
    })
  })

  it('never lets Loose pass what is left this month', () => {
    expect(linePresets(rupees(900), rupees(1000)).loose).toBe(rupees(1000))
  })

  it('is all zero with nothing left', () => {
    expect(linePresets(0, 0)).toEqual({ tight: 0, normal: 0, loose: 0 })
  })
})

describe('stepLine', () => {
  it('moves by ₹100 between nothing and what is left', () => {
    expect(stepLine(rupees(1800), 1, rupees(41400))).toBe(rupees(1900))
    expect(stepLine(rupees(50), -1, rupees(41400))).toBe(0)
    expect(stepLine(rupees(950), 1, rupees(1000))).toBe(rupees(1000))
  })
})

describe('restPerDay', () => {
  it('spreads what today leaves over the other days', () => {
    expect(restPerDay(rupees(41400), 23, rupees(2200))).toBe(Math.floor(rupees(39200) / 22))
  })

  it("is null on the month's last day and never negative", () => {
    expect(restPerDay(rupees(500), 1, rupees(500))).toBeNull()
    expect(restPerDay(rupees(500), 3, rupees(900))).toBe(0)
  })
})

describe('yesterdayNote', () => {
  it('says how yesterday went', () => {
    expect(yesterdayNote({ verdict: 'won' }, 6)).toEqual({
      text: 'Yesterday won · streak 6',
      tone: 'won',
    })
    expect(yesterdayNote({ verdict: 'lost' }, 0)?.tone).toBe('lost')
    expect(yesterdayNote({ paused: 'rest' }, 3)?.text).toBe('Yesterday was a rest day · streak 3')
  })

  it('stays quiet without a result', () => {
    expect(yesterdayNote(null, 0)).toBeNull()
    expect(yesterdayNote({}, 0)).toBeNull()
  })
})
