import { describe, expect, it } from 'vitest'
import {
  buildInbox,
  isInboxRowReady,
  readyInboxItems,
  type InboxChoice,
  type InboxItem,
  captureLinkProblem,
  guessAccount,
  guessCategory,
  guessPaymentAccounts,
  type RawAlert,
} from './inbox'
import { parseAlert } from './alertParser'
import type { Account, Transaction } from '../types'

const account = (
  id: string,
  name: string,
  type: Account['type'],
  archivedAt?: string,
): Account => ({
  id,
  name,
  type,
  openingBalance: 0,
  balance: 0,
  archivedAt,
  creditLimit: null,
  dueDayOfMonth: null,
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
})
const accounts = [
  account('acc-axis', 'Axis - Salary Account', 'bank'),
  account('acc-icici', 'ICICI - Alternate', 'bank'),
  account('acc-sbi', 'SBI - Utility', 'bank'),
  account('acc-cash', 'Wallet cash', 'cash'),
  account('acc-icici-card', 'ICICI Black', 'credit_card'),
  account('acc-sbi-card', 'SBI Aurum', 'credit_card'),
  account('acc-axis-card', 'Axis MyZone', 'credit_card'),
]
const tx = (over: Partial<Transaction>): Transaction => ({
  id: over.id ?? 't1',
  date: '2026-11-01',
  amount: 1000,
  kind: 'expense',
  accountId: 'acc-axis',
  counterpartAccountId: null,
  categoryId: null,
  note: '',
  createdAt: '2026-11-01T10:00:00.000Z',
  ...over,
})
const alert = (
  id: string,
  text: string,
  sender = '',
  receivedAt = '2026-11-08T08:00:00.000Z',
): RawAlert => ({ id, text, sender, source: 'sms', receivedAt })

const SWIGGY =
  'INR 240.00 debited\nA/c no. XX1234\n08-11-26, 13:02:11\nUPI/P2M/431234567890/SWIGGY\nAxis Bank'
const CARD =
  'INR 1,250.00 spent using ICICI Bank Card XX9001 on 06-Nov-26 on AMAZON. Avl Limit: INR 4,12,345.00.'

describe('guessAccount', () => {
  it('picks the one account of that bank and kind', () => {
    expect(guessAccount(parseAlert(SWIGGY)!, accounts)).toBe('acc-axis')
    expect(guessAccount(parseAlert(CARD)!, accounts)).toBe('acc-icici-card')
  })

  it('prefers what a confirmation taught', () => {
    expect(guessAccount(parseAlert(SWIGGY)!, accounts, { 'axis|account|1234': 'acc-sbi' })).toBe(
      'acc-sbi',
    )
  })

  it('skips archived accounts', () => {
    const archived = accounts.map((row) =>
      row.id === 'acc-icici-card' ? { ...row, archivedAt: 'x' } : row,
    )
    expect(guessAccount(parseAlert(CARD)!, archived)).toBeNull()
  })
})

describe('guessCategory', () => {
  it('uses the category last used for that merchant', () => {
    const history = [
      tx({
        id: 'a',
        note: 'Swiggy dinner',
        categoryId: 'food-old',
        createdAt: '2026-10-01T10:00:00.000Z',
      }),
      tx({ id: 'b', note: 'Swiggy', categoryId: 'food', createdAt: '2026-11-01T10:00:00.000Z' }),
      tx({ id: 'c', note: 'Uber', categoryId: 'travel' }),
    ]
    expect(guessCategory('SWIGGY', history)).toBe('food')
    expect(guessCategory('Zomato', history)).toBeNull()
  })
})

describe('buildInbox', () => {
  it('suggests a line per new alert, oldest first', () => {
    const items = buildInbox(
      [alert('2', CARD, '', '2026-11-08T09:00:00.000Z'), alert('1', SWIGGY)],
      [],
      accounts,
      {},
    )
    expect(items.map((item) => item.alert.id)).toEqual(['1', '2'])
    expect(items[0]).toMatchObject({
      date: '2026-11-08',
      accountId: 'acc-axis',
      note: 'SWIGGY',
      match: null,
    })
  })

  it('leaves out alerts already added or skipped', () => {
    const items = buildInbox(
      [alert('1', SWIGGY), alert('2', CARD)],
      [tx({ captureId: '1' })],
      accounts,
      { captureDismissed: ['2'] },
    )
    expect(items).toEqual([])
  })

  it('points out an entry logged by hand with the same amount within a day', () => {
    const logged = tx({ id: 'lunch', amount: 24000, date: '2026-11-08', note: 'Lunch' })
    const [item] = buildInbox([alert('1', SWIGGY)], [logged], accounts, {})
    expect(item!.match?.id).toBe('lunch')
  })

  it('drops OTPs and keeps unreadable alerts that carry an amount, for adding by hand', () => {
    const items = buildInbox(
      [
        alert('otp', '123456 is the OTP for txn of INR 999.00 at AMAZON.'),
        alert('odd', 'Payment of 5000 processed for your EMI'),
      ],
      [],
      accounts,
      {},
    )
    expect(items.map((item) => [item.alert.id, item.parsed])).toEqual([['odd', null]])
  })
})

describe('buildInbox: card bill payments', () => {
  const CARD_SIDE =
    'We have received payment of Rs.20,000.00 on 05-Nov-26 towards your SBI Credit Card ending with XX4321. Thank you.'
  const BANK_SIDE =
    'Dear UPI user A/C X5678 debited by 20000.0 on date 05Nov26 trf to SBI CARD Refno 431211112222. -SBI'

  it('suggests a payment from the bank to the card, never money in', () => {
    const [item] = buildInbox([alert('c', CARD_SIDE, 'BP-SBICRD')], [], accounts, {})
    expect(item!.parsed?.kind).toBe('payment')
    expect(item).toMatchObject({
      counterpartAccountId: 'acc-sbi-card',
      note: 'Card bill',
      replaces: [],
    })
  })

  it("reads the bank's alert as a payment to the card its payee names", () => {
    const [item] = buildInbox([alert('b', BANK_SIDE, 'VM-SBIUPI')], [], accounts, {})
    expect(item).toMatchObject({ accountId: 'acc-sbi', counterpartAccountId: 'acc-sbi-card' })
  })

  it("makes the bank's and the card's alerts one line", () => {
    const items = buildInbox(
      [
        alert('b', BANK_SIDE, 'VM-SBIUPI', '2026-11-05T10:00:00.000Z'),
        alert('c', CARD_SIDE, 'BP-SBICRD', '2026-11-06T09:00:00.000Z'),
      ],
      [],
      accounts,
      {},
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ accountId: 'acc-sbi', counterpartAccountId: 'acc-sbi-card' })
    expect(items[0]!.paired.map((a) => a.id)).toEqual(['c'])
  })

  it('drops the other side once a payment is logged from one alert', () => {
    const paid = tx({
      id: 'p',
      kind: 'payment',
      amount: 2000000,
      date: '2026-11-05',
      accountId: 'acc-sbi',
      counterpartAccountId: 'acc-sbi-card',
      captureId: 'b',
    })
    expect(
      buildInbox([alert('b', BANK_SIDE), alert('c', CARD_SIDE)], [paid], accounts, {}),
    ).toEqual([])
  })

  it('offers to fix a payment captured earlier as money in', () => {
    const wrong = tx({
      id: 'w',
      kind: 'income',
      amount: 2000000,
      date: '2026-11-05',
      accountId: 'acc-sbi-card',
      captureId: 'c',
    })
    const [item] = buildInbox([alert('c', CARD_SIDE, 'BP-SBICRD')], [wrong], accounts, {})
    expect(item!.replaces.map((row) => row.id)).toEqual(['w'])
    expect(item!.counterpartAccountId).toBe('acc-sbi-card')
  })

  it('leaves a fix alone once skipped, and never re-offers a correct entry', () => {
    const wrong = tx({ id: 'w', kind: 'income', amount: 2000000, captureId: 'c' })
    expect(
      buildInbox([alert('c', CARD_SIDE)], [wrong], accounts, { captureDismissed: ['c'] }),
    ).toEqual([])
    const right = tx({
      id: 'r',
      kind: 'payment',
      amount: 2000000,
      accountId: 'acc-sbi',
      counterpartAccountId: 'acc-sbi-card',
      captureId: 'c',
    })
    expect(buildInbox([alert('c', CARD_SIDE)], [right], accounts, {})).toEqual([])
  })
})

describe('buildInbox: refunds', () => {
  const REFUND =
    'Refund of INR 299.00 from MYNTRA has been credited to your ICICI Bank Card XX9001 on 02-Nov-26.'
  const categories = [
    { id: 'cat-shop', name: 'Shopping', kind: 'expense' },
    { id: 'cat-pay', name: 'Pay', kind: 'income' },
  ] as never[]

  it('is money back to the card credited, in the category last used for that merchant', () => {
    const history = [tx({ id: 'm', note: 'Myntra', categoryId: 'cat-shop' })]
    const [item] = buildInbox([alert('r', REFUND)], history, accounts, {})
    expect(item).toMatchObject({
      kind: 'refund',
      accountId: 'acc-icici-card',
      categoryId: 'cat-shop',
      note: 'MYNTRA',
    })
  })

  it('leaves the category empty with no history, or when the history category is not an expense one', () => {
    expect(buildInbox([alert('r', REFUND)], [], accounts, {})[0]!.categoryId).toBeNull()
    const history = [tx({ id: 'm', note: 'Myntra', categoryId: 'cat-pay' })]
    expect(
      buildInbox([alert('r', REFUND)], history, accounts, {}, categories)[0]!.categoryId,
    ).toBeNull()
  })

  it('credits a bank account when the refund went there', () => {
    const [item] = buildInbox(
      [alert('r', 'Rs 450.00 refunded to A/c XX1234 for ZOMATO on 06-11-26. -Axis Bank')],
      [],
      accounts,
      {},
    )
    expect(item).toMatchObject({ kind: 'refund', accountId: 'acc-axis' })
  })

  it('offers to fix a refund captured earlier as money in', () => {
    const wrong = tx({
      id: 'w',
      kind: 'income',
      amount: 29900,
      accountId: 'acc-icici-card',
      captureId: 'r',
    })
    const [item] = buildInbox([alert('r', REFUND)], [wrong], accounts, {})
    expect(item!.kind).toBe('refund')
    expect(item!.replaces.map((row) => row.id)).toEqual(['w'])
  })
})

describe('buildInbox: ATM withdrawals', () => {
  const ATM =
    'INR 5,000.00 debited\nA/c no. XX1234\n05-11-26, 11:02:11\nATM-CASH/431234/AXIS ATM DOWNTOWN\nAxis Bank'

  it('moves money from the bank to the cash account', () => {
    const [item] = buildInbox([alert('a', ATM)], [], accounts, {})
    expect(item).toMatchObject({
      kind: 'transfer',
      accountId: 'acc-axis',
      counterpartAccountId: 'acc-cash',
      categoryId: null,
      note: 'ATM withdrawal',
    })
  })

  it('leaves the destination empty when there is no cash account, or only an archived one', () => {
    const noCash = accounts.filter((row) => row.type !== 'cash')
    expect(buildInbox([alert('a', ATM)], [], noCash, {})[0]!.counterpartAccountId).toBeNull()
    const archived = accounts.map((row) =>
      row.type === 'cash' ? { ...row, archivedAt: 'x' } : row,
    )
    expect(buildInbox([alert('a', ATM)], [], archived, {})[0]!.counterpartAccountId).toBeNull()
  })

  it('offers to fix a withdrawal captured earlier as spending', () => {
    const wrong = tx({ id: 'w', kind: 'expense', amount: 500000, captureId: 'a' })
    const [item] = buildInbox([alert('a', ATM)], [wrong], accounts, {})
    expect(item).toMatchObject({ kind: 'transfer', counterpartAccountId: 'acc-cash' })
    expect(item!.replaces.map((row) => row.id)).toEqual(['w'])
    const right = tx({
      id: 'r',
      kind: 'transfer',
      amount: 500000,
      counterpartAccountId: 'acc-cash',
      captureId: 'a',
    })
    expect(buildInbox([alert('a', ATM)], [right], accounts, {})).toEqual([])
  })
})

describe('buildInbox: moves between your own accounts', () => {
  const OUT =
    'INR 5,000.00 debited\nA/c no. XX1234\n05-11-26, 10:00:00\nUPI/P2A/431234567890/SELF\nAxis Bank'
  const IN =
    'ICICI Bank Acct XX567 credited with Rs 5,000.00 on 06-Nov-26. Info: UPI-SELF TRANSFER. Avl Bal Rs 9,000.00'
  const outAlert = alert('out', OUT, 'AX-AXISBK', '2026-11-05T10:00:00.000Z')
  const inAlert = alert('in', IN, 'JM-ICICIT', '2026-11-06T09:00:00.000Z')

  it('pairs a debit and a credit of the same amount into one transfer', () => {
    const items = buildInbox([outAlert, inAlert], [], accounts, {})
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      kind: 'transfer',
      accountId: 'acc-axis',
      counterpartAccountId: 'acc-icici',
    })
    expect(items[0]!.paired.map((a) => a.id)).toEqual(['in'])
  })

  it("pairs the other way round too, from the credit's alert arriving first", () => {
    const early = alert('in', IN, 'JM-ICICIT', '2026-11-04T09:00:00.000Z')
    const [item] = buildInbox([early, outAlert], [], accounts, {})
    expect(item).toMatchObject({
      kind: 'transfer',
      accountId: 'acc-axis',
      counterpartAccountId: 'acc-icici',
    })
    expect(item!.paired).toHaveLength(1)
  })

  it('keeps them apart when the amounts differ, they are too far apart, or the bank is not known', () => {
    const other = alert(
      'in',
      IN.replace('5,000.00', '4,000.00'),
      'JM-ICICIT',
      '2026-11-06T09:00:00.000Z',
    )
    expect(buildInbox([outAlert, other], [], accounts, {}).map((i) => i.kind)).toEqual([
      'expense',
      'income',
    ])
    const late = alert(
      'in',
      IN.replace('06-Nov-26', '20-Nov-26'),
      'JM-ICICIT',
      '2026-11-20T09:00:00.000Z',
    )
    expect(buildInbox([outAlert, late], [], accounts, {}).map((i) => i.kind)).toEqual([
      'expense',
      'income',
    ])
    const unknown = alert(
      'in',
      'Rs 5,000.00 credited to A/c XX567 on 06-Nov-26. UPI SELF',
      '',
      '2026-11-06T09:00:00.000Z',
    )
    expect(buildInbox([outAlert, unknown], [], accounts, {}).map((i) => i.kind)).toEqual([
      'expense',
      'income',
    ])
  })

  it('keeps them apart when the account is ambiguous or the two are the same account', () => {
    const twoAxis = [...accounts, account('acc-axis-2', 'Axis - Joint', 'bank')]
    expect(buildInbox([outAlert, inAlert], [], twoAxis, {}).map((i) => i.kind)).toEqual([
      'expense',
      'income',
    ])
    const sameAccount = alert(
      'in',
      'INR 5,000.00 credited to A/c no. XX1234 on 06-11-26 by UPI-SELF. Axis Bank',
      '',
      '2026-11-06T09:00:00.000Z',
    )
    expect(buildInbox([outAlert, sameAccount], [], accounts, {}).map((i) => i.kind)).toEqual([
      'expense',
      'income',
    ])
  })

  it('never pairs a card bill payment or a payer that looks like a card bill', () => {
    const cred = alert(
      'in',
      'ICICI Bank Acct XX567 credited with Rs 5,000.00 on 06-Nov-26. Info: CRED REFUND ADJ. Avl Bal Rs 9,000.00',
      '',
      '2026-11-06T09:00:00.000Z',
    )
    expect(buildInbox([outAlert, cred], [], accounts, {}).map((i) => i.kind)).not.toContain(
      'transfer',
    )
  })

  it('pairs when a confirmation taught which of several accounts it was', () => {
    const twoAxis = [...accounts, account('acc-axis-2', 'Axis - Joint', 'bank')]
    const items = buildInbox([outAlert, inAlert], [], twoAxis, {
      captureAccounts: { 'axis|account|1234': 'acc-axis-2', 'icici|account|567': 'acc-icici' },
    } as never)
    expect(items[0]).toMatchObject({
      kind: 'transfer',
      accountId: 'acc-axis-2',
      counterpartAccountId: 'acc-icici',
    })
  })
})

describe('guessPaymentAccounts', () => {
  it('pays a card from the account that paid it last time', () => {
    const history = [
      tx({
        id: 'old',
        kind: 'payment',
        accountId: 'acc-axis',
        counterpartAccountId: 'acc-sbi-card',
        date: '2026-10-05',
      }),
    ]
    const parsed = parseAlert(
      'We have received payment of Rs.9,000.00 towards your SBI Credit Card ending 4321.',
    )!
    expect(guessPaymentAccounts(parsed, accounts, history)).toEqual({
      accountId: 'acc-axis',
      counterpartAccountId: 'acc-sbi-card',
    })
  })
})

describe('captureLinkProblem', () => {
  const id = 'AKfycbx3Qm8Zt0aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcdef'
  it('accepts a real web app link with its token', () => {
    expect(
      captureLinkProblem(
        `https://script.google.com/macros/s/${id}/exec?token=0123456789abcdef0123456789abcdef`,
      ),
    ).toBeNull()
    expect(
      captureLinkProblem(
        `https://script.google.com/a/macros/example.com/s/${id}/exec?token=0123456789abcdef0123456789abcdef`,
      ),
    ).toBeNull()
  })

  it('names what is wrong', () => {
    expect(
      captureLinkProblem(
        'https://script.google.com/macros/s/AKfy…/exec?token=0123456789abcdef0123456789abcdef',
      ),
    ).toMatch(/example link/)
    expect(captureLinkProblem(`https://script.google.com/macros/s/${id}/exec`)).toMatch(/\?token=/)
    expect(
      captureLinkProblem(`https://script.google.com/macros/s/${id}/dev?token=abcdefghijkl`),
    ).toMatch(/\/dev/)
    expect(captureLinkProblem('https://example.com/exec?token=abcdefghijkl')).toMatch(
      /script\.google\.com/,
    )
    expect(
      captureLinkProblem('https://script.google.com/macros/s/short/exec?token=abcdefghijkl'),
    ).toMatch(/too short/)
  })
})

describe('rows ready to add', () => {
  const ctx = { cashBankIds: ['acc-axis', 'acc-cash'], hasExpenseCategories: true }
  const parsed = {} as NonNullable<InboxItem['parsed']>
  const row = (kind: InboxItem['kind'], replaces: InboxItem['replaces'] = []) =>
    ({ parsed, kind, replaces }) as InboxItem
  const choice = (over: Partial<InboxChoice> = {}): InboxChoice => ({
    accountId: 'acc-axis',
    categoryId: 'cat',
    cardId: '',
    ...over,
  })

  it('a spend needs an account and a category', () => {
    expect(isInboxRowReady(row('expense'), choice(), ctx)).toBe(true)
    expect(isInboxRowReady(row('expense'), choice({ categoryId: '' }), ctx)).toBe(false)
    expect(isInboxRowReady(row('expense'), choice({ accountId: '' }), ctx)).toBe(false)
  })
  it('money in, card bills and moves need no category', () => {
    expect(isInboxRowReady(row('income'), choice({ categoryId: '' }), ctx)).toBe(true)
    expect(isInboxRowReady(row('payment'), choice({ cardId: 'acc-card' }), ctx)).toBe(true)
    expect(isInboxRowReady(row('transfer'), choice({ cardId: 'acc-cash' }), ctx)).toBe(true)
  })
  it('Add the N ready counts only complete rows and skips fixes', () => {
    const a = row('expense')
    const b = row('expense')
    const c = row('income')
    const fix = row('expense', [{} as never])
    const picks = new Map<InboxItem, InboxChoice>([
      [a, choice()],
      [b, choice({ categoryId: '' })],
      [c, choice()],
      [fix, choice()],
    ])
    expect(readyInboxItems([a, b, c, fix], (item) => picks.get(item)!, ctx)).toEqual([a, c])
  })
})
