import { describe, expect, it } from 'vitest'
import { bestWonRun, safeToSpendToday, stampVerdict, wonRun } from './dayRules'

describe('safeToSpendToday', () => {
  it('splits remaining plan across days left including today', () => {
    const result = safeToSpendToday({
      categories: [
        { id: 'ctg1', name: 'Food', monthlyBudget: 300000, color: '#000', createdAt: '' },
      ],
      budgetRows: [],
      monthExpensesPaise: 0,
      year: 2026,
      monthIndex: 9,
      todayDate: 1,
    })
    expect(result.daysLeft).toBe(31)
    expect(result.perDayPaise).toBe(Math.floor(300000 / 31))
    expect(result.overspendPaise).toBe(0)
  })

  it('returns zero and overspend when the month is already over plan', () => {
    const result = safeToSpendToday({
      categories: [
        { id: 'ctg1', name: 'Food', monthlyBudget: 10000, color: '#000', createdAt: '' },
      ],
      budgetRows: [],
      monthExpensesPaise: 25000,
      year: 2026,
      monthIndex: 9,
      todayDate: 10,
    })
    expect(result.perDayPaise).toBe(0)
    expect(result.overspendPaise).toBe(15000)
  })
})

describe('stampVerdict', () => {
  it('wins when every habit the day committed to is done', () => {
    expect(stampVerdict(3, 3)).toEqual({ verdict: 'won' })
  })

  it('loses when any committed habit is not done', () => {
    expect(stampVerdict(3, 2)).toEqual({ verdict: 'lost', reason: 'habit missed' })
    expect(stampVerdict(1, 0)).toEqual({ verdict: 'lost', reason: 'habit missed' })
  })

  it('does not score a day with nothing due', () => {
    expect(stampVerdict(0, 0)).toEqual({ unscored: true })
  })
})

describe('wonRun', () => {
  const days = [
    { date: '2026-09-28', verdict: 'won' as const },
    { date: '2026-09-29', verdict: 'lost' as const },
    { date: '2026-09-30', verdict: 'won' as const },
    { date: '2026-10-01', verdict: 'won' as const },
    { date: '2026-10-02', verdict: 'won' as const },
  ]

  it('counts back from yesterday while today is still open', () => {
    expect(wonRun(days, '2026-10-03')).toBe(3)
  })

  it('includes today once today is won', () => {
    expect(wonRun([...days, { date: '2026-10-03', verdict: 'won' }], '2026-10-03')).toBe(4)
  })

  it('is zero after a lost day', () => {
    expect(wonRun([...days, { date: '2026-10-03', verdict: 'lost' }], '2026-10-03')).toBe(0)
  })

  it('holds the run over days still pending in grace', () => {
    // 10-03 and 10-04 have no verdict yet, but are within 4 days of 10-05.
    expect(wonRun(days, '2026-10-05')).toBe(3)
  })

  it('never reports a best below the current run when days are on hold', () => {
    const held = [...days, { date: '2026-10-05', verdict: 'won' as const }]
    // 10-03 and 10-04 are pending on 10-06: the run is 4, and so is the best.
    expect(wonRun(held, '2026-10-06')).toBe(4)
    expect(bestWonRun(held, '2026-10-06')).toBe(4)
    expect(bestWonRun(held)).toBe(3)
  })

  it('is zero once a day without a verdict leaves the grace window', () => {
    expect(wonRun(days, '2026-10-08')).toBe(0)
  })

  it('steps over a day with nothing due, like a pause', () => {
    const withEmpty = [
      ...days,
      { date: '2026-10-03', unscored: true },
      { date: '2026-10-04', verdict: 'won' as const },
    ]
    expect(wonRun(withEmpty, '2026-10-04')).toBe(4)
    expect(bestWonRun(withEmpty)).toBe(4)
  })
})

describe('bestWonRun', () => {
  it('finds the longest run across a month boundary', () => {
    expect(
      bestWonRun([
        { date: '2026-10-01', verdict: 'won' },
        { date: '2026-09-30', verdict: 'won' },
        { date: '2026-09-29', verdict: 'lost' },
        { date: '2026-09-27', verdict: 'won' },
        { date: '2026-10-02', verdict: 'won' },
      ]),
    ).toBe(3)
  })

  it('is zero with no won days', () => {
    expect(bestWonRun([{ date: '2026-10-01', verdict: 'lost' }])).toBe(0)
  })
})

describe('paused days', () => {
  it('are stepped over by the current run', () => {
    expect(
      wonRun(
        [
          { date: '2026-10-01', verdict: 'won' },
          { date: '2026-10-02', paused: 'rest' },
          { date: '2026-10-03', verdict: 'won' },
        ],
        '2026-10-04',
      ),
    ).toBe(2)
  })

  it("count today's pause as a closed day", () => {
    expect(
      wonRun(
        [
          { date: '2026-10-03', verdict: 'won' },
          { date: '2026-10-04', paused: 'sick' },
        ],
        '2026-10-04',
      ),
    ).toBe(1)
  })

  it('are stepped over by the best run, but a missing day still breaks it', () => {
    expect(
      bestWonRun([
        { date: '2026-10-01', verdict: 'won' },
        { date: '2026-10-02', paused: 'travel' },
        { date: '2026-10-03', verdict: 'won' },
        { date: '2026-10-05', verdict: 'won' },
      ]),
    ).toBe(2)
  })
})

describe('safeToSpendToday: commitments', () => {
  it('leaves commitments-group plans out of the line', () => {
    const result = safeToSpendToday({
      categories: [
        { id: 'food', name: 'Food', monthlyBudget: 300000, color: '', createdAt: '' },
        {
          id: 'rent',
          name: 'Rent',
          monthlyBudget: 9000000,
          color: '',
          createdAt: '',
          group: 'commitments',
        },
        { id: 'pay', name: 'Pay', monthlyBudget: 0, color: '', createdAt: '', kind: 'income' },
      ],
      budgetRows: [],
      monthExpensesPaise: 0,
      year: 2026,
      monthIndex: 9,
      todayDate: 1,
    })
    expect(result.remainingPaise).toBe(300000)
  })
})
