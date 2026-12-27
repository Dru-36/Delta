import { describe, expect, it } from 'vitest'
import { pageDates, tapDate } from './calendar'

describe('picking dates', () => {
  it('takes the first day, then the last, then starts over', () => {
    const first = tapDate({ from: null, to: null }, '2026-12-26')
    expect(first).toEqual({ from: '2026-12-26', to: null })
    expect(tapDate(first, '2027-01-03')).toEqual({ from: '2026-12-26', to: '2027-01-03' })
    expect(tapDate(first, '2026-12-26')).toEqual({ from: '2026-12-26', to: '2026-12-26' })
    expect(tapDate(first, '2026-12-25')).toEqual({ from: '2026-12-25', to: null })
    expect(tapDate({ from: '2026-12-26', to: '2027-01-03' }, '2026-12-28')).toEqual({
      from: '2026-12-28',
      to: null,
    })
  })
  it('shows whole weeks from Monday, page after page', () => {
    const page = pageDates('2026-12-24', 0)
    expect([page[0], page.at(-1)]).toEqual(['2026-12-21', '2027-01-24'])
    expect(pageDates('2026-12-24', 1)[0]).toBe('2027-01-25')
  })
})
