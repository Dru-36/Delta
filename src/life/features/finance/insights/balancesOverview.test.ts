import { describe, expect, it } from 'vitest'
import {
  bankOverview,
  bankStatus,
  cardBills,
  daysLeft,
  expectedEarnings,
  financialYearEnd,
  fixedStillToCome,
  leftToSpend,
  monthEnd,
  monthsToMarch,
  parseTallyInput,
  tallyResult,
  withTally,
} from './balancesOverview'
import type { BalanceCheck } from '../capture/balanceCheck'
import type { Account, Category, Transaction } from '../types'

const R = (x: number) => x * 100
const cat = (id: string, name: string, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  monthlyBudget: 0,
  color: '',
  createdAt: '',
  ...extra,
})
const categories: Category[] = [
  cat('com', 'Commitments', { group: 'commitments' }),
  cat('sub', 'Subscriptions'),
  cat('food', 'Food & Drinks'),
  cat('pay', 'Salary', { kind: 'income' }),
  cat('gift', 'Gifts received', { kind: 'income', earnings: false }),
]
let n = 0
const tx = (date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => {
  n += 1
  return {
    id: `t${n}`,
    date,
    amount,
    kind: 'expense',
    accountId: 'axis',
    counterpartAccountId: null,
    categoryId: null,
    note: '',
    createdAt: '',
    ...extra,
  }
}
const acc = (
  id: string,
  type: Account['type'],
  balance: number,
  extra: Partial<Account> = {},
): Account => ({
  id,
  name: id,
  type,
  balance,
  openingBalance: 0,
  creditLimit: null,
  dueDayOfMonth: null,
  notes: '',
  createdAt: '',
  ...extra,
})
const TODAY = '2026-12-07'

describe('dates', () => {
  it('month end, financial year end and months to March', () => {
    expect(monthEnd('2026-12-07')).toBe('2026-12-31')
    expect(monthEnd('2028-02-10')).toBe('2028-02-29')
    expect(financialYearEnd('2026-12-07')).toBe('2027-03-31')
    expect(financialYearEnd('2026-04-01')).toBe('2027-03-31')
    expect(financialYearEnd('2027-02-15')).toBe('2027-03-31')
    expect(financialYearEnd('2027-03-31')).toBe('2027-03-31')
    expect(monthsToMarch('2026-12-07')).toBe(3)
    expect(monthsToMarch('2026-04-07')).toBe(11)
    expect(monthsToMarch('2027-01-07')).toBe(2)
    expect(monthsToMarch('2027-03-07')).toBe(0)
  })
  it('counts days left inclusive of today', () => {
    expect(daysLeft('2026-12-07', '2026-12-31')).toBe(25)
    expect(daysLeft('2026-12-07', '2027-03-31')).toBe(115)
    expect(daysLeft('2026-12-31', '2026-12-31')).toBe(1)
  })
})

describe('bankOverview', () => {
  it('lists cash and bank, skips cards and archived, with the last entry date either side', () => {
    const accounts = [
      acc('axis', 'bank', R(1000)),
      acc('cash', 'cash', R(200)),
      acc('old', 'bank', R(5), { archivedAt: '2026-01-01' }),
      acc('card', 'credit_card', R(300)),
    ]
    const txs = [
      tx('2026-12-01', 100, { accountId: 'axis' }),
      tx('2026-12-05', 100, { accountId: 'card', kind: 'payment', counterpartAccountId: 'axis' }),
      tx('2026-11-20', 100, { accountId: 'cash' }),
    ]
    const r = bankOverview(accounts, txs)
    expect(r.total).toBe(R(1200))
    expect(r.rows.map((x) => [x.id, x.lastEntry])).toEqual([
      ['axis', '2026-12-05'],
      ['cash', '2026-11-20'],
    ])
  })
  it('last entry is null with no entries', () => {
    expect(bankOverview([acc('axis', 'bank', 0)], []).rows[0]!.lastEntry).toBeNull()
  })
})

describe('cardBills', () => {
  const cards = [
    { id: 'sbi', name: 'SBI', owed: R(31398), inCredit: false, limit: null, dueDate: '2027-01-03' },
    {
      id: 'icici',
      name: 'ICICI',
      owed: R(5113),
      inCredit: false,
      limit: null,
      dueDate: '2026-12-13',
    },
    { id: 'axis', name: 'Axis', owed: 0, inCredit: false, limit: null, dueDate: '2027-01-03' },
    { id: 'cr', name: 'Credit', owed: -R(50), inCredit: true, limit: null, dueDate: '2026-12-20' },
    { id: 'nodue', name: 'NoDue', owed: R(10), inCredit: false, limit: null, dueDate: null },
  ]
  it('month view counts only cards due by month end; KPI total is everything owed', () => {
    const month = cardBills(cards, 'month', TODAY)
    expect(month.inPeriod.map((c) => c.id)).toEqual(['icici'])
    expect(month.inPeriodTotal).toBe(R(5113))
    expect(month.totalOwed).toBe(R(31398) + R(5113) + R(10))
  })
  it('counts a card due on the last day, not the day after', () => {
    const edge = [
      { ...cards[0]!, id: 'a', dueDate: '2026-12-31' },
      { ...cards[0]!, id: 'b', dueDate: '2027-01-01' },
    ]
    expect(cardBills(edge, 'month', TODAY).inPeriod.map((c) => c.id)).toEqual(['a'])
  })
  it('year view counts everything owed', () => {
    const year = cardBills(cards, 'year', TODAY)
    expect(year.inPeriod.map((c) => c.id).sort()).toEqual(['icici', 'nodue', 'sbi'])
    expect(year.inPeriodTotal).toBe(year.totalOwed)
  })
})

describe('fixedStillToCome', () => {
  const history = [
    tx('2026-09-05', R(50000), { categoryId: 'com', labels: ['Loan EMI'] }),
    tx('2026-10-05', R(50000), { categoryId: 'com', labels: ['Loan EMI'] }),
    // two of three months, different amounts: typical = average of non-zero months
    tx('2026-09-10', R(200), { categoryId: 'sub', labels: ['Music'] }),
    tx('2026-11-10', R(400), { categoryId: 'sub', labels: ['Music'] }),
    // one month only: not regular
    tx('2026-11-12', R(999), { categoryId: 'com', labels: ['Once'] }),
    // not a fixed category
    tx('2026-09-01', R(10), { categoryId: 'food' }),
    tx('2026-10-01', R(10), { categoryId: 'food' }),
    tx('2026-11-01', R(10), { categoryId: 'food' }),
  ]
  it('month view: typical minus what is already logged, regular rows only', () => {
    const items = fixedStillToCome(history, categories, TODAY, 'month')
    expect(items.map((i) => [i.name, i.amount, i.typical, i.logged])).toEqual([
      ['Loan EMI', R(50000), R(50000), 0],
      ['Music', R(300), R(300), 0],
    ])
  })
  it('subtracts what is logged this month and never goes below zero', () => {
    const logged = [
      ...history,
      tx('2026-12-03', R(30000), { categoryId: 'com', labels: ['Loan EMI'] }),
      tx('2026-12-04', R(900), { categoryId: 'sub', labels: ['Music'] }),
    ]
    const items = fixedStillToCome(logged, categories, TODAY, 'month')
    expect(items.map((i) => [i.name, i.amount])).toEqual([['Loan EMI', R(20000)]])
  })
  it('year view adds typical for each remaining month to March (Jan, Feb, Mar)', () => {
    const items = fixedStillToCome(history, categories, TODAY, 'year')
    const emi = items.find((i) => i.name === 'Loan EMI')!
    expect(emi.extraMonths).toBe(3)
    expect(emi.amount).toBe(R(50000) * 4)
    const done = fixedStillToCome(
      [...history, tx('2026-12-03', R(50000), { categoryId: 'com', labels: ['Loan EMI'] })],
      categories,
      TODAY,
      'year',
    )
    expect(done.find((i) => i.name === 'Loan EMI')!.amount).toBe(R(50000) * 3)
  })
  it('uses the category name for unlabelled rows and ignores the current month when judging regularity', () => {
    const txs = [
      tx('2026-10-05', R(100), { categoryId: 'sub' }),
      tx('2026-11-05', R(100), { categoryId: 'sub' }),
      tx('2026-12-05', R(100), { categoryId: 'com', labels: ['New'] }),
    ]
    const items = fixedStillToCome(txs, categories, TODAY, 'month')
    // "New" has only this month's spend, so it is not regular; the unlabelled subscription is, under its category name
    expect(items.map((i) => i.name)).toEqual(['Subscriptions'])
  })
})

describe('expectedEarnings', () => {
  const txs = [
    tx('2026-09-01', R(100000), { kind: 'income', categoryId: 'pay' }),
    tx('2026-10-01', R(140000), { kind: 'income', categoryId: 'pay' }),
    tx('2026-11-01', R(120000), { kind: 'income', categoryId: 'pay' }),
    tx('2026-11-02', R(50000), { kind: 'income', categoryId: 'gift' }),
    tx('2026-11-03', R(9999), { kind: 'income', categoryId: 'pay', adjustment: true }),
    tx('2026-08-01', R(900000), { kind: 'income', categoryId: 'pay' }),
  ]
  it('averages the last 3 complete months, only counting earnings', () => {
    const r = expectedEarnings(txs, categories, TODAY)
    expect(r.monthlyAverage).toBe(R(120000))
    expect(r.thisMonth).toBe(R(120000))
    expect(r.monthsAfter).toBe(3)
    expect(r.total).toBe(R(120000) * 4)
  })
  it('expects only the shortfall this month, never negative', () => {
    const part = expectedEarnings(
      [...txs, tx('2026-12-01', R(70000), { kind: 'income', categoryId: 'pay' })],
      categories,
      TODAY,
    )
    expect(part.thisMonth).toBe(R(50000))
    expect(part.total).toBe(R(50000) + R(120000) * 3)
    const over = expectedEarnings(
      [...txs, tx('2026-12-01', R(500000), { kind: 'income', categoryId: 'pay' })],
      categories,
      TODAY,
    )
    expect(over.thisMonth).toBe(0)
    expect(over.total).toBe(R(120000) * 3)
  })
  it('is zero with no history', () => {
    expect(expectedEarnings([], categories, TODAY).total).toBe(0)
  })
})

describe('leftToSpend', () => {
  const accounts = [
    acc('axis', 'bank', R(136770) + 63),
    acc('icici', 'bank', R(1584)),
    acc('sbi', 'bank', R(1440)),
    acc('c1', 'credit_card', R(31398), { dueDayOfMonth: 3 }),
    acc('c2', 'credit_card', R(5113), { dueDayOfMonth: 13 }),
  ]
  const txs = [
    tx('2026-09-05', R(50000), { categoryId: 'com', labels: ['Loan EMI'] }),
    tx('2026-10-05', R(50000), { categoryId: 'com', labels: ['Loan EMI'] }),
    tx('2026-09-01', R(120000), { kind: 'income', categoryId: 'pay' }),
    tx('2026-10-01', R(120000), { kind: 'income', categoryId: 'pay' }),
    tx('2026-11-01', R(120000), { kind: 'income', categoryId: 'pay' }),
  ]
  it('month: bank minus cards due this month minus fixed still to come', () => {
    const r = leftToSpend('month', accounts, txs, categories, undefined, TODAY)
    expect(r.bankTotal).toBe(R(136770) + 63 + R(1584) + R(1440))
    expect(r.cards.map((c) => c.id)).toEqual(['c2'])
    expect(r.cardsTotal).toBe(R(5113))
    expect(r.fixedTotal).toBe(R(50000))
    expect(r.earnings).toBeNull()
    expect(r.left).toBe(r.bankTotal - R(5113) - R(50000))
    expect(r.periodName).toBe('December')
    expect(r.daysLeft).toBe(25)
    expect(r.perDay).toBe(Math.round(r.left / 25))
  })
  it('year: every card, fixed to March, plus expected earnings', () => {
    const r = leftToSpend('year', accounts, txs, categories, undefined, TODAY)
    expect(r.cardsTotal).toBe(R(31398) + R(5113))
    expect(r.fixedTotal).toBe(R(50000) * 4)
    expect(r.earnings!.total).toBe(R(120000) * 4)
    expect(r.left).toBe(r.bankTotal - r.cardsTotal - r.fixedTotal + r.earnings!.total)
    expect(r.periodName).toBe('31 Mar')
    expect(r.daysLeft).toBe(115)
  })
  it('has no per-day figure when nothing is left', () => {
    const r = leftToSpend(
      'month',
      [acc('axis', 'bank', R(100)), acc('c', 'credit_card', R(500), { dueDayOfMonth: 20 })],
      [],
      categories,
      undefined,
      TODAY,
    )
    expect(r.left).toBe(-R(400))
    expect(r.perDay).toBe(0)
  })
  it('with nothing to subtract, left is the bank total', () => {
    const r = leftToSpend('month', [acc('axis', 'bank', R(100))], [], categories, undefined, TODAY)
    expect(r.left).toBe(R(100))
    expect(r.cards).toEqual([])
    expect(r.fixed).toEqual([])
  })
})

describe('bankStatus', () => {
  const account = { id: 'icici', balance: R(1584) }
  const check = (diff: number, asOf: string, bank = R(1000)): BalanceCheck => ({
    accountId: 'icici',
    accountName: 'ICICI',
    kind: 'bank',
    bankFigure: bank,
    arcFigure: bank + diff,
    difference: diff,
    asOf,
    alertId: 'a',
  })
  const tally = (bankPaise: number, arcPaise: number, at: string) => ({
    icici: { bankPaise, arcPaise, at },
  })

  it('none without a check or a tally', () => {
    expect(bankStatus(account, [], undefined)).toEqual({ kind: 'none' })
    expect(bankStatus(account, [], {})).toEqual({ kind: 'none' })
  })
  it('sms match and gap', () => {
    expect(bankStatus(account, [check(50, '2026-12-07T09:12:00Z')], undefined)).toMatchObject({
      kind: 'match',
      source: 'sms',
    })
    expect(
      bankStatus(account, [check(R(300), '2026-12-07T09:12:00Z', R(1140))], undefined),
    ).toMatchObject({
      kind: 'gap',
      source: 'sms',
      bankPaise: R(1140),
      gapPaise: R(300),
    })
    expect(bankStatus(account, [check(-R(300), '2026-12-07T09:12:00Z')], undefined)).toMatchObject({
      kind: 'gap',
      gapPaise: -R(300),
    })
  })
  it('a gap of under a rupee is a match, a rupee is not', () => {
    expect(bankStatus(account, [check(99, '2026-12-07T09:12:00Z')], undefined).kind).toBe('match')
    expect(bankStatus(account, [check(100, '2026-12-07T09:12:00Z')], undefined).kind).toBe('gap')
  })
  it('a tally that agrees and Arc unchanged is a match from the tally', () => {
    expect(bankStatus(account, [], tally(R(1584), R(1584), '2026-12-07T21:10:00Z'))).toMatchObject({
      kind: 'match',
      source: 'tally',
    })
  })
  it('a tally with a gap shows the gap', () => {
    expect(bankStatus(account, [], tally(R(1284), R(1584), '2026-12-07T21:10:00Z'))).toMatchObject({
      kind: 'gap',
      source: 'tally',
      bankPaise: R(1284),
      gapPaise: R(300),
    })
  })
  it("a tally becomes stale when Arc's balance moved", () => {
    expect(
      bankStatus(
        { id: 'icici', balance: R(1500) },
        [],
        tally(R(1584), R(1584), '2026-12-07T21:10:00Z'),
      ),
    ).toEqual({
      kind: 'stale_tally',
      at: '2026-12-07T21:10:00Z',
    })
  })
  it('the newest of sms and tally wins', () => {
    const t = tally(R(1584), R(1584), '2026-12-07T21:10:00Z')
    expect(bankStatus(account, [check(R(300), '2026-12-07T09:12:00Z')], t).kind).toBe('match')
    expect(bankStatus(account, [check(R(300), '2026-12-08T09:12:00Z')], t)).toMatchObject({
      kind: 'gap',
      source: 'sms',
    })
    // a stale tally older than the sms does not hide the sms
    expect(
      bankStatus({ id: 'icici', balance: R(1500) }, [check(0, '2026-12-08T09:12:00Z')], t),
    ).toMatchObject({ kind: 'match', source: 'sms' })
  })
  it("ignores another account's check and a card check", () => {
    expect(
      bankStatus(
        account,
        [{ ...check(R(300), '2026-12-07T09:12:00Z'), accountId: 'other' }],
        undefined,
      ).kind,
    ).toBe('none')
    expect(
      bankStatus(account, [{ ...check(R(300), '2026-12-07T09:12:00Z'), kind: 'card' }], undefined)
        .kind,
    ).toBe('none')
  })
})

describe('tally helpers', () => {
  it('tallyResult', () => {
    expect(tallyResult(R(1584), R(1584))).toEqual({ kind: 'match' })
    expect(tallyResult(R(1584), R(1284))).toEqual({ kind: 'gap', gapPaise: R(300) })
    expect(tallyResult(R(1584), R(1884))).toEqual({ kind: 'gap', gapPaise: -R(300) })
  })
  it('parseTallyInput', () => {
    expect(parseTallyInput('1,584')).toBe(R(1584))
    expect(parseTallyInput('₹ 1,36,770.63')).toBe(13677063)
    expect(parseTallyInput('12.5')).toBe(1250)
    expect(parseTallyInput('')).toBeNull()
    expect(parseTallyInput('abc')).toBeNull()
    expect(parseTallyInput('-5')).toBeNull()
    expect(parseTallyInput('1.234')).toBeNull()
  })
  it('withTally replaces one account and keeps the rest', () => {
    const base = { a: { bankPaise: 1, arcPaise: 1, at: 'x' } }
    const next = withTally(base, 'b', { bankPaise: 2, arcPaise: 2, at: 'y' })
    expect(Object.keys(next)).toEqual(['a', 'b'])
    expect(base).toEqual({ a: { bankPaise: 1, arcPaise: 1, at: 'x' } })
    expect(withTally(undefined, 'a', base.a)).toEqual(base)
  })
})
