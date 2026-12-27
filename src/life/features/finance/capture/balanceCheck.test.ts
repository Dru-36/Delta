import { describe, expect, it } from 'vitest'
import { derivedBalance } from '../ledger'
import { balanceChecks, matchedOpeningBalance } from './balanceCheck'
import type { RawAlert } from './inbox'
import type { Account, Transaction } from '../types'

const account = (
  id: string,
  name: string,
  type: Account['type'],
  openingBalance: number,
  creditLimit: number | null = null,
): Account => ({
  id,
  name,
  type,
  openingBalance,
  balance: 0,
  creditLimit,
  dueDayOfMonth: null,
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
})
const axis = account('axis', 'Axis - Salary Account', 'bank', 10_000_00)
const icici = account('icici-card', 'ICICI Black', 'credit_card', 0, 5_00_000_00)
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't',
  date: '2026-11-08',
  amount: 0,
  kind: 'expense',
  accountId: 'axis',
  counterpartAccountId: null,
  categoryId: null,
  note: '',
  createdAt: '2026-11-08T10:00:00.000Z',
  ...over,
})
const alert = (id: string, text: string, receivedAt: string): RawAlert => ({
  id,
  text,
  receivedAt,
  sender: '',
  source: 'sms',
})

describe('balanceChecks', () => {
  it('agrees when every entry is logged', () => {
    const alerts = [
      alert(
        'a1',
        'INR 240.00 debited from A/c XX1234 to SWIGGY on 08-11-26. Avl Bal INR 9,760.00 Axis Bank',
        '2026-11-08T12:00:00',
      ),
    ]
    const [check] = balanceChecks(
      alerts,
      [axis],
      [tx({ id: '1', amount: 240_00, captureId: 'a1' })],
    )
    expect(check).toMatchObject({
      accountId: 'axis',
      kind: 'bank',
      bankFigure: 9_760_00,
      arcFigure: 9_760_00,
      difference: 0,
    })
  })

  it('shows the gap when spending is missing, using the newest alert', () => {
    const alerts = [
      alert(
        'old',
        'INR 100.00 debited from A/c XX1234 to TEA. Avl Bal INR 9,900.00 Axis Bank',
        '2026-11-07T09:00:00',
      ),
      alert(
        'new',
        'INR 240.00 debited from A/c XX1234 to SWIGGY. Avl Bal INR 7,660.00 Axis Bank',
        '2026-11-08T12:00:00',
      ),
    ]
    const [check] = balanceChecks(
      alerts,
      [axis],
      [
        tx({ id: '1', amount: 100_00, date: '2026-11-07', captureId: 'old' }),
        tx({ id: '2', amount: 240_00, captureId: 'new' }),
      ],
    )
    expect(check).toMatchObject({
      alertId: 'new',
      arcFigure: 9_660_00,
      bankFigure: 7_660_00,
      difference: 2_000_00,
    })
  })

  it('leaves out entries captured from later alerts and entries dated after the alert', () => {
    const alerts = [
      alert(
        'a1',
        'INR 240.00 debited from A/c XX1234 to SWIGGY. Avl Bal INR 9,760.00 Axis Bank',
        '2026-11-08T12:00:00',
      ),
      alert('a2', 'INR 60.00 debited from A/c XX1234 to TEA. Axis Bank', '2026-11-08T18:00:00'),
    ]
    const entries = [
      tx({ id: '1', amount: 240_00, captureId: 'a1' }),
      tx({ id: '2', amount: 60_00, captureId: 'a2' }),
      tx({ id: '3', amount: 500_00, date: '2026-11-09' }),
    ]
    expect(balanceChecks(alerts, [axis], entries)[0]!.difference).toBe(0)
  })

  it('checks a card by what is owed: limit minus the available limit', () => {
    const alerts = [
      alert(
        'c1',
        'INR 1,250.00 spent using ICICI Bank Card XX9001 on 06-Nov-26 on AMAZON. Avl Limit: INR 4,99,000.00.',
        '2026-11-06T20:00:00',
      ),
    ]
    const [check] = balanceChecks(
      alerts,
      [icici],
      [
        tx({
          id: '1',
          accountId: 'icici-card',
          amount: 1_250_00,
          date: '2026-11-06',
          captureId: 'c1',
        }),
      ],
    )
    expect(check).toMatchObject({
      kind: 'card',
      bankFigure: 1_000_00,
      arcFigure: 1_250_00,
      difference: 250_00,
    })
  })

  it('counts a refund on a card as less owed', () => {
    const alerts = [
      alert(
        'c2',
        'Refund of INR 299.00 from MYNTRA has been credited to your ICICI Bank Card XX9001 on 07-Nov-26. Avl Limit: INR 4,99,799.00.',
        '2026-11-07T20:00:00',
      ),
    ]
    const entries = [
      tx({ id: '1', accountId: 'icici-card', amount: 500_00, date: '2026-11-06' }),
      tx({
        id: '2',
        accountId: 'icici-card',
        kind: 'refund',
        amount: 299_00,
        date: '2026-11-07',
        categoryId: 'shop',
        captureId: 'c2',
      }),
    ]
    const [check] = balanceChecks(alerts, [icici], entries)
    expect(check).toMatchObject({
      kind: 'card',
      bankFigure: 201_00,
      arcFigure: 201_00,
      difference: 0,
    })
  })

  it('counts a refund to a bank account as money in, and both sides of a transfer', () => {
    const sbi = account('sbi', 'SBI - Utility', 'bank', 1_000_00)
    const cash = account('cash', 'Wallet cash', 'cash', 0)
    const alerts = [
      alert(
        'a1',
        'INR 5,000.00 debited from A/c XX1234 to SELF on 08-11-26. Avl Bal INR 5,000.00 Axis Bank',
        '2026-11-08T12:00:00',
      ),
    ]
    const entries = [
      tx({
        id: 't',
        kind: 'transfer',
        amount: 5_000_00,
        accountId: 'axis',
        counterpartAccountId: 'sbi',
        captureId: 'a1',
      }),
      tx({
        id: 'w',
        kind: 'transfer',
        amount: 1_000_00,
        accountId: 'sbi',
        counterpartAccountId: 'cash',
        date: '2026-11-08',
      }),
      tx({
        id: 'r',
        kind: 'refund',
        amount: 450_00,
        accountId: 'axis',
        date: '2026-11-08',
        categoryId: 'food',
      }),
    ]
    expect(balanceChecks(alerts, [axis, sbi, cash], entries.slice(0, 1))[0]).toMatchObject({
      arcFigure: 5_000_00,
      difference: 0,
    })
    expect(balanceChecks(alerts, [axis, sbi, cash], entries)[0]).toMatchObject({
      arcFigure: 5_450_00,
      difference: 450_00,
    })
    expect(derivedBalance(sbi, entries)).toBe(5_000_00)
    expect(derivedBalance(cash, entries)).toBe(1_000_00)
  })

  it('works out the opening balance that would match the bank', () => {
    const alerts = [
      alert(
        'a1',
        'INR 240.00 debited from A/c XX1234 to SWIGGY. Avl Bal INR 5,000.00 Axis Bank',
        '2026-11-08T12:00:00',
      ),
    ]
    const [check] = balanceChecks(
      alerts,
      [axis],
      [tx({ id: '1', amount: 240_00, captureId: 'a1' })],
    )
    expect(matchedOpeningBalance(axis, check!)).toBe(5_240_00)
  })
})
