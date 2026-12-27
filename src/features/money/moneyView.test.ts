import { describe, expect, it } from 'vitest'
import type { Account, Category, Transaction } from '../../life/features/finance/types'
import {
  accountLine,
  budgetList,
  categoryRings,
  entryRow,
  monthCard,
  monthRing,
  moneySetUp,
  netWorth,
  paceOf,
  recentGroups,
  recentRows,
  ringFill,
  spotted,
  tickAngle,
  todayMoney,
  type Ledger,
} from './moneyView'

const TODAY = '2026-12-18'
const acct = (
  id: string,
  type: Account['type'],
  balance: number,
  extra: Partial<Account> = {},
): Account => ({
  id,
  name: id,
  type,
  openingBalance: balance,
  balance,
  creditLimit: null,
  dueDayOfMonth: null,
  notes: '',
  createdAt: '2026-01-01T00:00:00Z',
  ...extra,
})
const cat = (id: string, monthlyBudget: number, extra: Partial<Category> = {}): Category => ({
  id,
  name: id,
  monthlyBudget,
  color: '#000',
  createdAt: '2026-01-01T00:00:00Z',
  ...extra,
})
let n = 0
const tx = (date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${n++}`,
  date,
  amount,
  kind: 'expense',
  accountId: 'Bank',
  counterpartAccountId: null,
  categoryId: 'Food',
  note: '',
  createdAt: `${date}T08:00:00Z`,
  ...extra,
})

const ledger = (
  transactions: Transaction[],
  categories = [
    cat('Food', 31_000_00),
    cat('Rent', 20_000_00, { group: 'commitments' }),
    cat('Salary', 0, { kind: 'income' }),
  ],
): Ledger => ({
  accounts: [
    acct('Bank', 'bank', 100_000_00),
    acct('Card', 'credit_card', 5_000_00, { dueDayOfMonth: 4 }),
  ],
  categories,
  budgetRows: [],
  transactions,
})

describe('pace', () => {
  it('reads spend against the month gone', () => {
    expect(paceOf(50, 58, false).word).toBe('under pace')
    expect(paceOf(60, 58, false).tone).toBe('even')
    expect(paceOf(66, 58, false).word).toBe('a little ahead of pace')
    expect(paceOf(90, 58, false).word).toBe('well ahead of pace')
    expect(paceOf(100, 58, true).tone).toBe('over')
  })
})

describe('month card', () => {
  it('plan, spend, left, income and saved', () => {
    const l = ledger([
      tx('2026-12-02', 10_000_00),
      tx('2026-12-01', 20_000_00, { categoryId: 'Rent' }),
      tx('2026-12-01', 100_000_00, { kind: 'income', categoryId: 'Salary' }),
      tx('2026-11-30', 999_00),
    ])
    const m = monthCard(l, TODAY)
    expect(m.plan).toBe(51_000_00)
    expect(m.spent).toBe(30_000_00)
    expect(m.left).toBe(21_000_00)
    expect(m.income).toBe(100_000_00)
    expect(m.saved).toBe(70_000_00)
    // Daily line: food plan 31,000 less 10,000 spent before today, over 14 days left.
    expect(m.perDay).toBe(Math.floor(21_000_00 / 14))
  })
  it('a planned day keeps its line', () => {
    expect(monthCard(ledger([]), TODAY, 500_00).perDay).toBe(500_00)
  })
})

describe('budgets', () => {
  it('left, warn at 80 %, over', () => {
    const rows = budgetList(
      ledger([tx('2026-12-05', 25_000_00), tx('2026-12-05', 21_000_00, { categoryId: 'Rent' })]),
      TODAY,
    )
    expect(rows.map((r) => r.name)).toEqual(['Food', 'Rent'])
    expect(rows[0]).toMatchObject({ warn: true, over: false, text: '₹6,000 left' })
    expect(rows[1]).toMatchObject({ over: true, text: '₹1,000 over' })
  })
  it('apart and income categories are not budgets', () => {
    const rows = budgetList(
      ledger([], [cat('EMI', 5, { apart: true }), cat('Pay', 0, { kind: 'income' })]),
      TODAY,
    )
    expect(rows).toEqual([])
  })
})

describe('accounts', () => {
  it('cards owe; the due day is the next one', () => {
    const l = ledger([])
    expect(accountLine(l.accounts[1]!, TODAY)).toMatchObject({
      kind: 'Credit card · due 4 Jan',
      value: -5_000_00,
      negative: true,
    })
    expect(netWorth(l.accounts)).toBe(95_000_00)
  })
})

describe('entries', () => {
  it('signs spends and money in, shows moves plainly', () => {
    const l = ledger([])
    expect(entryRow(tx(TODAY, 340_00, { note: 'Swiggy lunch' }), l, TODAY)).toMatchObject({
      what: 'Swiggy lunch',
      amount: '−₹340',
      sub: 'Food · Bank',
      tone: 'out',
    })
    expect(entryRow(tx('2026-12-17', 1_299_00, { kind: 'refund' }), l, TODAY)).toMatchObject({
      amount: '+₹1,299',
      when: 'Thu',
      tone: 'in',
    })
    expect(
      entryRow(
        tx(TODAY, 5_00, { kind: 'payment', categoryId: null, counterpartAccountId: 'Card' }),
        l,
        TODAY,
      ),
    ).toMatchObject({ sub: 'Card payment · Bank → Card', tone: 'move', amount: '₹5' })
  })
  it('recent is today and yesterday, newest first', () => {
    const l = ledger([
      tx('2026-12-16', 1, { note: 'old' }),
      tx('2026-12-17', 2, { note: 'yesterday' }),
      tx(TODAY, 3, { note: 'today' }),
    ])
    expect(recentRows(l, TODAY, '2026-12-17').map((r) => r.what)).toEqual(['today', 'yesterday'])
  })
})

describe('today card', () => {
  it('hidden until there is an account and a spending category', () => {
    expect(todayMoney({ ...ledger([]), accounts: [] }, TODAY)).toBeNull()
    expect(moneySetUp(ledger([], [cat('Pay', 0, { kind: 'income' })]))).toBe(false)
  })
  it("safe to spend is today's line less today's spend", () => {
    const t = todayMoney(ledger([tx(TODAY, 340_00)]), TODAY)!
    expect(t.spentToday).toBe(340_00)
    expect(t.safe).toBe(Math.floor(31_000_00 / 14) - 340_00)
    expect(t.monthName).toBe('Dec')
  })
})

describe('spotted', () => {
  it('compares training and other days', () => {
    const txs = ['01', '02', '03', '04', '05', '06'].map((d, i) =>
      tx(`2026-12-${d}`, i < 3 ? 600_00 : 200_00),
    )
    const training = new Set(['2026-12-04', '2026-12-05', '2026-12-06'])
    expect(spotted(ledger(txs), TODAY, training)).toBe(
      "On the 14 days you didn't train this month, you spent ₹129 a day. On training days, ₹200.",
    )
  })
  it('nothing to say on an empty month', () => {
    expect(spotted(ledger([]), TODAY, new Set())).toBeNull()
  })
})

describe('rings', () => {
  it('fills by spent over plan, clamped; no plan fills only when spent', () => {
    expect(ringFill(0, 100)).toBe(0)
    expect(ringFill(25, 100)).toBe(0.25)
    expect(ringFill(150, 100)).toBe(1)
    expect(ringFill(0, 0)).toBe(0)
    expect(ringFill(5, 0)).toBe(1)
  })
  it("marks today's place in the month as an angle", () => {
    expect(tickAngle('2026-12-31')).toBe(360)
    expect(tickAngle('2026-12-18')).toBeCloseTo((18 / 31) * 360)
    expect(tickAngle('2026-02-14')).toBe(180)
  })
  it('the month ring reuses the card and counts days left with today', () => {
    const card = monthCard(ledger([tx('2026-12-05', 8_000_00)]), TODAY)
    const ring = monthRing(card, TODAY)
    expect(ring).toMatchObject({
      over: false,
      left: card.left,
      perDay: card.perDay,
      income: card.income,
      saved: card.saved,
      daysLeft: 14,
    })
    expect(ring.fill).toBeCloseTo(8_000 / 51_000)
  })
  it('an overspent month fills the ring and shows what it is over by', () => {
    const ring = monthRing(monthCard(ledger([tx('2026-12-05', 60_000_00)]), TODAY), TODAY)
    expect(ring).toMatchObject({ over: true, fill: 1, left: 0, overBy: 9_000_00 })
  })
  it('a ring per planned category, over ones flagged, unplanned ones named apart', () => {
    const l = ledger(
      [
        tx('2026-12-05', 25_000_00),
        tx('2026-12-05', 21_000_00, { categoryId: 'Rent' }),
        tx('2026-12-06', 700_00, { categoryId: 'Misc' }),
      ],
      [cat('Food', 31_000_00), cat('Rent', 20_000_00), cat('Misc', 0)],
    )
    const { rings, unplanned } = categoryRings(l, TODAY)
    expect(rings.map((r) => r.name)).toEqual(['Food', 'Rent'])
    expect(rings[0]).toMatchObject({ pct: 81, over: false, text: '₹6,000 left' })
    expect(rings[1]).toMatchObject({ pct: 105, over: true, fill: 1, text: '₹1,000 over' })
    expect(unplanned).toEqual([{ id: 'Misc', name: 'Misc', spent: 700_00 }])
  })
})

describe('recent groups', () => {
  it('groups by day, newest first, with each day spend (money in is not netted)', () => {
    const l = ledger([
      tx('2026-12-18', 340_00, { note: 'Lunch' }),
      tx('2026-12-18', 100_00, { note: 'Tea', createdAt: '2026-12-18T09:00:00Z' }),
      tx('2026-12-17', 900_00, { note: 'Fuel' }),
      tx('2026-12-10', 50_00, { note: 'Snack' }),
      tx('2026-12-17', 500_00, { kind: 'income', categoryId: null, note: 'Refund' }),
    ])
    const groups = recentGroups(l, TODAY)
    expect(groups.map((g) => [g.label, g.total, g.rows.length])).toEqual([
      ['Today', '−₹440', 2],
      ['Yesterday', '−₹900', 2],
      ['10 Dec', '−₹50', 1],
    ])
    expect(groups[0]!.rows.map((r) => r.what)).toEqual(['Tea', 'Lunch'])
  })
  it('keeps only the latest few entries, and a moves-only day has no total', () => {
    const l = ledger([
      ...Array.from({ length: 12 }, (_, i) => tx('2026-12-18', 10_00 + i)),
      tx('2026-12-17', 1_000_00, {
        kind: 'transfer',
        counterpartAccountId: 'Card',
        categoryId: null,
      }),
    ])
    expect(recentGroups(l, TODAY, 8).flatMap((g) => g.rows)).toHaveLength(8)
    const moves = recentGroups(
      ledger([
        tx('2026-12-17', 1_000_00, {
          kind: 'transfer',
          counterpartAccountId: 'Card',
          categoryId: null,
        }),
      ]),
      TODAY,
    )
    expect(moves[0]).toMatchObject({ label: 'Yesterday', total: '' })
  })
})
