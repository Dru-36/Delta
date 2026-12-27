/**
 * Ledger posting rules — these must stay true or account tiles drift from Activity.
 */
import { describe, expect, it } from 'vitest'
import {
  budgetForMonth,
  categoryGroupOf,
  countsOnDailyLine,
  derivedBalance,
  isEarnings,
  netPosition,
  planForMonth,
  postingDelta,
  rupeesToPaise,
  spendDelta,
  validatePayment,
  validateTransfer,
} from './ledger'
import type { Account, Category, Transaction } from './types'

describe('rupeesToPaise', () => {
  it('rounds to the nearest paisa', () => {
    expect(rupeesToPaise(10.005)).toBe(1001)
    expect(rupeesToPaise(1)).toBe(100)
  })
})

describe('postingDelta', () => {
  it('reduces cash on spend and increases card debt on card spend', () => {
    expect(
      postingDelta({ accountType: 'bank', kind: 'expense', amountPaise: 50000, role: 'primary' }),
    ).toBe(-50000)
    expect(
      postingDelta({
        accountType: 'credit_card',
        kind: 'expense',
        amountPaise: 50000,
        role: 'primary',
      }),
    ).toBe(50000)
  })

  it('moves both legs of a card payment', () => {
    expect(
      postingDelta({ accountType: 'bank', kind: 'payment', amountPaise: 200000, role: 'primary' }),
    ).toBe(-200000)
    expect(
      postingDelta({
        accountType: 'credit_card',
        kind: 'payment',
        amountPaise: 200000,
        role: 'counterpart',
      }),
    ).toBe(-200000)
  })
})

describe('derivedBalance', () => {
  it('rebuilds cash from opening plus activity including payments', () => {
    const bank: Account = {
      id: '1',
      name: 'Bank',
      type: 'bank',
      openingBalance: 1000000,
      balance: 0,
      creditLimit: null,
      dueDayOfMonth: null,
      notes: '',
      createdAt: '',
    }
    const txs = [
      { accountId: '1', counterpartAccountId: null, kind: 'expense' as const, amount: 10000 },
      { accountId: '1', counterpartAccountId: '2', kind: 'payment' as const, amount: 50000 },
    ]
    expect(derivedBalance(bank, txs)).toBe(940000)
  })
})

describe('validatePayment', () => {
  it('rejects paying from a card', () => {
    const card: Account = {
      id: '2',
      name: 'Card',
      type: 'credit_card',
      openingBalance: 0,
      balance: 0,
      creditLimit: 1,
      dueDayOfMonth: 1,
      notes: '',
      createdAt: '',
    }
    const bank: Account = { ...card, id: '1', type: 'bank', creditLimit: null, dueDayOfMonth: null }
    expect(validatePayment(card, bank)).not.toBeNull()
    expect(validatePayment(bank, card)).toBeNull()
  })
})

describe('budgetForMonth', () => {
  it('uses the month row when present', () => {
    expect(
      budgetForMonth('1', 100, 2026, 7, [
        { categoryId: '1', year: 2026, monthIndex: 7, amount: 250 },
      ]),
    ).toBe(250)
    expect(
      budgetForMonth('1', 100, 2026, 6, [
        { categoryId: '1', year: 2026, monthIndex: 7, amount: 250 },
      ]),
    ).toBe(100)
  })
})

const acct = (id: string, type: Account['type'], openingBalance = 0): Account => ({
  id,
  name: id,
  type,
  openingBalance,
  balance: 0,
  creditLimit: null,
  dueDayOfMonth: null,
  notes: '',
  createdAt: '',
})
const cat = (id: string, extra: Partial<Category> = {}): Category => ({
  id,
  name: id,
  monthlyBudget: 100000,
  color: '',
  createdAt: '',
  ...extra,
})

describe('postingDelta: new kinds', () => {
  const d = (
    accountType: Account['type'],
    kind: Parameters<typeof postingDelta>[0]['kind'],
    role: 'primary' | 'counterpart',
  ) => postingDelta({ accountType, kind, amountPaise: 500, role })

  it('transfer: source falls, destination (incl. receivable) rises', () => {
    expect(d('bank', 'transfer', 'primary')).toBe(-500)
    expect(d('receivable', 'transfer', 'counterpart')).toBe(500) // lending
    expect(d('receivable', 'transfer', 'primary')).toBe(-500) // repayment received
    expect(d('cash', 'transfer', 'counterpart')).toBe(500)
  })
  it('refund behaves like income on every account type', () => {
    expect(d('bank', 'refund', 'primary')).toBe(500)
    expect(d('receivable', 'refund', 'primary')).toBe(500)
    expect(d('credit_card', 'refund', 'primary')).toBe(-500)
  })
  it('payment counterpart is still the card falling', () => {
    expect(d('credit_card', 'payment', 'counterpart')).toBe(-500)
  })
  it('derivedBalance follows transfers and ignores the adjustment flag', () => {
    const txs = [
      {
        accountId: 'bank',
        counterpartAccountId: 'friend',
        kind: 'transfer' as const,
        amount: 3000,
      },
      {
        accountId: 'friend',
        counterpartAccountId: 'bank',
        kind: 'transfer' as const,
        amount: 1000,
      },
      {
        accountId: 'bank',
        counterpartAccountId: null,
        kind: 'expense' as const,
        amount: 200,
        adjustment: true,
      },
      { accountId: 'card', counterpartAccountId: null, kind: 'refund' as const, amount: 400 },
    ]
    expect(derivedBalance(acct('bank', 'bank', 10000), txs)).toBe(10000 - 3000 + 1000 - 200)
    expect(derivedBalance(acct('friend', 'receivable'), txs)).toBe(3000 - 1000)
    expect(derivedBalance(acct('card', 'credit_card', 5000), txs)).toBe(4600)
  })
})

describe('validateTransfer', () => {
  it('rejects cards and same account', () => {
    expect(validateTransfer(acct('a', 'bank'), acct('b', 'receivable'))).toBeNull()
    expect(validateTransfer(acct('a', 'bank'), acct('c', 'credit_card'))).not.toBeNull()
    expect(validateTransfer(acct('c', 'credit_card'), acct('a', 'bank'))).not.toBeNull()
    expect(validateTransfer(acct('a', 'bank'), acct('a', 'bank'))).not.toBeNull()
  })
})

describe('spend helpers', () => {
  const cats = new Map<string, Category>([
    ['rent', cat('rent', { group: 'commitments' })],
    ['food', cat('food')],
    ['pay', cat('pay', { kind: 'income' })],
    ['back', cat('back', { kind: 'income', earnings: false })],
  ])
  const t = (kind: Transaction['kind'], categoryId: string | null, extra = {}) => ({
    kind,
    amount: 100,
    categoryId,
    ...extra,
  })

  it('spendDelta', () => {
    expect(spendDelta(t('expense', null))).toBe(100)
    expect(spendDelta(t('refund', null))).toBe(-100)
    expect(spendDelta(t('income', null))).toBe(0)
    expect(spendDelta(t('transfer', null))).toBe(0)
    expect(spendDelta(t('expense', null, { adjustment: true }))).toBe(0)
  })
  it('isEarnings', () => {
    expect(isEarnings(t('income', 'pay'), cats)).toBe(true)
    expect(isEarnings(t('income', null), cats)).toBe(true)
    expect(isEarnings(t('income', 'back'), cats)).toBe(false)
    expect(isEarnings(t('income', 'pay', { adjustment: true }), cats)).toBe(false)
    expect(isEarnings(t('expense', null), cats)).toBe(false)
  })
  it('categoryGroupOf and countsOnDailyLine', () => {
    expect(categoryGroupOf(null, cats)).toBe('lifestyle')
    expect(categoryGroupOf('food', cats)).toBe('lifestyle')
    expect(categoryGroupOf('rent', cats)).toBe('commitments')
    expect(countsOnDailyLine(t('expense', 'rent'), cats)).toBe(false)
    expect(countsOnDailyLine(t('expense', 'food'), cats)).toBe(true)
    expect(countsOnDailyLine(t('refund', 'food'), cats)).toBe(true)
    expect(countsOnDailyLine(t('income', null), cats)).toBe(false)
    expect(countsOnDailyLine(t('expense', 'food', { adjustment: true }), cats)).toBe(false)
  })
})

describe('planForMonth', () => {
  const rows = [{ categoryId: 'c', year: 2026, monthIndex: 3, amount: 80000 }]
  it('month: row else default', () => {
    expect(planForMonth(cat('c'), 2026, 3, rows)).toBe(80000)
    expect(planForMonth(cat('c'), 2026, 4, rows)).toBe(100000)
  })
  it('year: monthlyBudget is the yearly amount, rows ignored', () => {
    expect(planForMonth(cat('c', { period: 'year', monthlyBudget: 1200100 }), 2026, 3, rows)).toBe(
      100008,
    )
  })
  it('income has no plan', () => {
    expect(planForMonth(cat('c', { kind: 'income' }), 2026, 3, rows)).toBe(0)
  })
  it('rollover: unspent last month carries once, never negative', () => {
    const c = cat('c', { rollover: true })
    expect(planForMonth(c, 2026, 4, rows, { prevMonthSpent: 30000 })).toBe(100000 + 50000)
    expect(planForMonth(c, 2026, 4, rows, { prevMonthSpent: 90000 })).toBe(100000)
    expect(planForMonth(c, 2026, 4, rows)).toBe(100000)
    expect(planForMonth(cat('c'), 2026, 4, rows, { prevMonthSpent: 0 })).toBe(100000)
    // January looks back to December of the previous year.
    expect(planForMonth(c, 2027, 0, [], { prevMonthSpent: 40000 })).toBe(160000)
  })
})

describe('netPosition', () => {
  it('sums by kind; a card in credit lowers dues and raises net', () => {
    const n = netPosition([
      { type: 'bank', balance: 100000 },
      { type: 'cash', balance: 5000 },
      { type: 'receivable', balance: 20000 },
      { type: 'credit_card', balance: 30000 },
      { type: 'credit_card', balance: -4000 },
    ])
    expect(n).toEqual({
      cashBank: 105000,
      owedToMe: 20000,
      cardDues: 30000,
      net: 105000 + 20000 - 26000,
    })
  })
})
