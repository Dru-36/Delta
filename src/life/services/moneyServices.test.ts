/**
 * Money services against a real (in-memory) Delta database. Ports Arc's transactionRules.test.ts
 * (transfers, refunds, adjustments, labels, why and with-whom) and adds accounts, categories and
 * month plans, loans, the capture inbox and quick entry.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { supabase } from '../../auth/supabase'
import type { TrackerDB } from '../../db/db'
import type { InboxItem } from '../features/finance/capture/inbox'
import { allLabels } from '../features/finance/labels'
import { loanLeft } from '../features/finance/loans'
import {
  archiveAccount,
  createAccount,
  creditUtilizationPercent,
  restoreAccount,
  saveBalanceTally,
  updateAccount,
} from './moneyAccounts'
import {
  addDefaultCategories,
  createCategory,
  deleteCategory,
  DEFAULT_CATEGORIES,
  ensureMonthBudgets,
  totalMonthlyBudget,
  updateCategory,
  upsertBudgetMonth,
} from './moneyBudgets'
import {
  addFromInbox,
  captureEntryId,
  captureSnapshot,
  fileSure,
  markWaitingAvoidable,
  linkToExisting,
  refreshCapture,
  resetCapture,
  setCaptureAccount,
  setCaptureUrl,
  skipAlert,
  unskipAlert,
} from './moneyCapture'
import {
  accountsWithBalances,
  allBudgetRows,
  allCategories,
  allTransactions,
  budgetMonthId,
  getTransaction,
} from './moneyData'
import {
  addLoan,
  createLabel,
  deleteLabel,
  removeLoan,
  renameLabel,
  setLabelGroup,
  updateLoan,
} from './moneyLabels'
import {
  copyRecurringIntoMonth,
  createTransaction,
  deleteTransaction,
  quickEntry,
  restoreTransaction,
  setAvoidable,
  setCaptureId,
  setEntryCategory,
  updateTransaction,
} from './moneyTransactions'
import { ensureSettings, getSettings } from './settings'
import { freshLifeDb } from './testHarness'

const base = { date: '2026-03-02', note: '', categoryId: null }
const acctInput = (name: string, type: 'bank' | 'receivable' | 'credit_card' | 'cash') => ({
  name,
  type,
  openingBalance: 0,
  creditLimit: null,
  dueDayOfMonth: null,
  notes: '',
})
const balances = async () =>
  Object.fromEntries((await accountsWithBalances()).map((a) => [a.name, a.balance]))

let db: TrackerDB
let bank: string, friend: string, card: string, food: string, salary: string

beforeEach(async () => {
  db = freshLifeDb()
  resetCapture()
  bank = await createAccount(acctInput('Bank', 'bank'))
  friend = await createAccount(acctInput('Ravi', 'receivable'))
  card = await createAccount(acctInput('Card', 'credit_card'))
  food = await createCategory({ name: 'Food', monthlyBudget: 0, color: '' }, 2026, 2)
  salary = await createCategory(
    { name: 'Salary', monthlyBudget: 0, color: '', kind: 'income' },
    2026,
    2,
  )
})

describe('transfers', () => {
  it('lend and repay move balances; cards are refused', async () => {
    await createTransaction({
      ...base,
      amount: 5000,
      kind: 'transfer',
      accountId: bank,
      counterpartAccountId: friend,
    })
    await createTransaction({
      ...base,
      amount: 2000,
      kind: 'transfer',
      accountId: friend,
      counterpartAccountId: bank,
    })
    expect(await balances()).toMatchObject({ Bank: -3000, Ravi: 3000 })
    await expect(
      createTransaction({
        ...base,
        amount: 1,
        kind: 'transfer',
        accountId: bank,
        counterpartAccountId: card,
      }),
    ).rejects.toThrow()
    await expect(
      createTransaction({
        ...base,
        amount: 1,
        kind: 'transfer',
        accountId: bank,
        counterpartAccountId: bank,
      }),
    ).rejects.toThrow()
  })
  it('transfers carry no category', async () => {
    const id = await createTransaction({
      ...base,
      amount: 5,
      kind: 'transfer',
      accountId: bank,
      counterpartAccountId: friend,
      categoryId: food,
    })
    expect((await getTransaction(id))?.categoryId).toBeNull()
  })
  it('a card payment lowers what the card owes; a card cannot pay a card', async () => {
    await createTransaction({
      ...base,
      amount: 900,
      kind: 'expense',
      accountId: card,
      categoryId: food,
    })
    await createTransaction({
      ...base,
      amount: 400,
      kind: 'payment',
      accountId: bank,
      counterpartAccountId: card,
    })
    expect(await balances()).toMatchObject({ Card: 500, Bank: -400 })
    await expect(
      createTransaction({
        ...base,
        amount: 1,
        kind: 'payment',
        accountId: card,
        counterpartAccountId: card,
      }),
    ).rejects.toThrow()
  })
})

describe('refund and adjustment', () => {
  it('refund needs an expense category, lands on a card', async () => {
    await expect(
      createTransaction({
        ...base,
        amount: 1,
        kind: 'refund',
        accountId: card,
        categoryId: salary,
      }),
    ).rejects.toThrow()
    await createTransaction({
      ...base,
      amount: 400,
      kind: 'refund',
      accountId: card,
      categoryId: food,
    })
    await createTransaction({
      ...base,
      amount: 100,
      kind: 'refund',
      accountId: bank,
      categoryId: null,
    })
    expect(await balances()).toMatchObject({ Card: -400, Bank: 100 })
  })
  it('adjustment is kept only on expense/income', async () => {
    const a = await createTransaction({
      ...base,
      amount: 10,
      kind: 'expense',
      accountId: bank,
      adjustment: true,
    })
    const b = await createTransaction({
      ...base,
      amount: 10,
      kind: 'refund',
      accountId: bank,
      adjustment: true,
    })
    expect((await getTransaction(a))?.adjustment).toBe(true)
    expect((await getTransaction(b))?.adjustment).toBeUndefined()
    await updateTransaction(a, {
      ...base,
      amount: 10,
      kind: 'transfer',
      accountId: bank,
      counterpartAccountId: friend,
    })
    expect((await getTransaction(a))?.adjustment).toBeUndefined()
  })
  it('refuses a zero amount or a missing account', async () => {
    await expect(
      createTransaction({ ...base, amount: 0, kind: 'expense', accountId: bank }),
    ).rejects.toThrow('Enter an amount.')
    await expect(
      createTransaction({ ...base, amount: 5, kind: 'expense', accountId: 'nope' }),
    ).rejects.toThrow()
  })
})

describe('labels', () => {
  it('dedupes on write and keeps labels across an update that omits them', async () => {
    const id = await createTransaction({
      ...base,
      amount: 10,
      kind: 'expense',
      accountId: bank,
      labels: ['Goa', 'goa', 'Trip'],
    })
    expect((await getTransaction(id))?.labels).toEqual(['Goa', 'Trip'])
    await updateTransaction(id, { ...base, amount: 20, kind: 'expense', accountId: bank })
    expect((await getTransaction(id))?.labels).toEqual(['Goa', 'Trip'])
  })
  it('registry create, group, rename and delete rewrite transactions', async () => {
    const id = await createTransaction({
      ...base,
      amount: 10,
      kind: 'expense',
      accountId: bank,
      labels: ['Goa', 'Trip'],
    })
    await createLabel('Goa', null, 'lifestyle')
    await setLabelGroup('Goa', 'regret')
    await renameLabel('goa', 'Goa 2026')
    expect((await getTransaction(id))?.labels).toEqual(['Goa 2026', 'Trip'])
    expect(allLabels(await ensureSettings(), await allTransactions())).toEqual([
      { name: 'Goa 2026', group: 'regret', count: 1 },
      { name: 'Trip', count: 1 },
    ])
    await deleteLabel('TRIP')
    expect((await getTransaction(id))?.labels).toEqual(['Goa 2026'])
    await deleteLabel('Goa 2026')
    expect((await getTransaction(id))?.labels).toBeUndefined()
    expect((await ensureSettings()).moneyLabels).toEqual([])
  })
  it('category-scoped rename and delete only touch entries of that category', async () => {
    const catB = await createCategory({ name: 'Other', monthlyBudget: 0, color: '' }, 2026, 2)
    const a = await createTransaction({
      ...base,
      amount: 10,
      kind: 'expense',
      accountId: bank,
      categoryId: food,
      labels: ['Zomato'],
    })
    const b = await createTransaction({
      ...base,
      amount: 10,
      kind: 'expense',
      accountId: bank,
      categoryId: catB,
      labels: ['Zomato'],
    })
    await createLabel('Zomato', food)
    await renameLabel(food, 'zomato', 'Zomato Gold')
    expect((await getTransaction(a))?.labels).toEqual(['Zomato Gold'])
    expect((await getTransaction(b))?.labels).toEqual(['Zomato'])
    await deleteLabel(catB, 'Zomato')
    expect((await getTransaction(b))?.labels).toBeUndefined()
    expect((await getTransaction(a))?.labels).toEqual(['Zomato Gold'])
    expect((await ensureSettings()).moneyLabels).toEqual([
      { name: 'Zomato Gold', categoryId: food },
    ])
  })
})

describe('old why and with whom', () => {
  it('an update neither writes nor erases them', async () => {
    const id = await createTransaction({
      ...base,
      amount: 100,
      kind: 'expense',
      accountId: bank,
      categoryId: food,
      why: 'treat',
      withWhom: 'friends',
    })
    await updateTransaction(id, {
      ...base,
      amount: 120,
      kind: 'expense',
      accountId: bank,
      categoryId: food,
    })
    expect(await getTransaction(id)).toMatchObject({
      amount: 120,
      why: 'treat',
      withWhom: 'friends',
    })
  })
  it('a new entry carries none', async () => {
    const id = await createTransaction({
      ...base,
      amount: 5,
      kind: 'expense',
      accountId: bank,
      categoryId: food,
    })
    const tx = await getTransaction(id)
    expect(tx?.why).toBeUndefined()
    expect(tx?.withWhom).toBeUndefined()
  })
})

describe('delete and restore', () => {
  it('a deleted entry stops counting and comes back on undo, queueing each write', async () => {
    const id = await createTransaction({ ...base, amount: 300, kind: 'expense', accountId: bank })
    await deleteTransaction(id)
    expect(await balances()).toMatchObject({ Bank: 0 })
    expect(await getTransaction(id)).toBeUndefined()
    await restoreTransaction(id)
    expect(await balances()).toMatchObject({ Bank: -300 })
    expect((await db.outbox.where('row_id').equals(id).toArray()).length).toBe(3)
  })
})

describe('accounts', () => {
  it('keeps card fields on cards only, the statement day across an update that omits it', async () => {
    const id = await createAccount({
      ...acctInput('HDFC', 'credit_card'),
      creditLimit: 100_000_00,
      dueDayOfMonth: 4,
      statementDayOfMonth: 15,
    })
    await updateAccount(id, {
      ...acctInput('HDFC Regalia', 'credit_card'),
      creditLimit: 100_000_00,
      dueDayOfMonth: 5,
    })
    let row = await db.account.get(id)
    expect(row).toMatchObject({
      name: 'HDFC Regalia',
      due_day_of_month: 5,
      statement_day_of_month: 15,
    })
    await updateAccount(id, { ...acctInput('HDFC', 'bank'), creditLimit: 5, dueDayOfMonth: 5 })
    row = await db.account.get(id)
    expect(row).toMatchObject({
      credit_limit: null,
      due_day_of_month: null,
      statement_day_of_month: null,
    })
    await expect(createAccount(acctInput(' ', 'cash'))).rejects.toThrow('name')
  })
  it('archive hides an account; restore brings it back; balance is never stored', async () => {
    await archiveAccount(bank)
    expect((await accountsWithBalances()).map((a) => a.name)).not.toContain('Bank')
    expect((await accountsWithBalances(true)).map((a) => a.name)).toContain('Bank')
    await restoreAccount(bank)
    expect((await accountsWithBalances()).map((a) => a.name)).toContain('Bank')
    expect(Object.keys((await db.account.get(bank))!)).not.toContain('balance')
  })
  it('card utilisation and tallies', async () => {
    const id = await createAccount({
      ...acctInput('C2', 'credit_card'),
      openingBalance: 25_000_00,
      creditLimit: 100_000_00,
    })
    const c2 = (await accountsWithBalances()).find((a) => a.id === id)!
    expect(creditUtilizationPercent(c2)).toBe(25)
    await saveBalanceTally(bank, 500, 400, '2026-03-02T10:00:00Z')
    expect((await getSettings()).balanceTallies?.[bank]).toEqual({
      bankPaise: 500,
      arcPaise: 400,
      at: '2026-03-02T10:00:00Z',
    })
  })
})

describe('categories and month plans', () => {
  it('one plan row per category and month, by a deterministic id', async () => {
    const id = await createCategory(
      { name: 'Groceries', monthlyBudget: 12_000_00, color: '' },
      2026,
      11,
    )
    await upsertBudgetMonth(id, 2026, 11, 10_000_00)
    const rows = (await allBudgetRows()).filter((r) => r.categoryId === id)
    expect(rows).toEqual([
      expect.objectContaining({ id: budgetMonthId(id, 2026, 11), amount: 10_000_00 }),
    ])
  })
  it('reuses an existing row for the same key (brought over from Arc)', async () => {
    await db.budget_month.put({
      id: 'arc-row',
      category_id: food,
      year: 2026,
      month_index: 5,
      amount: 1,
      sample: false,
      user_id: 'user-1',
      created_at: '',
      updated_at: '',
      deleted_at: null,
      synced_at: null,
    })
    await upsertBudgetMonth(food, 2026, 5, 700)
    const rows = (await allBudgetRows()).filter((r) => r.categoryId === food && r.monthIndex === 5)
    expect(rows).toEqual([expect.objectContaining({ id: 'arc-row', amount: 700 })])
  })
  it('ensureMonthBudgets copies last month, else the default; skips income and yearly', async () => {
    const g = await createCategory({ name: 'G', monthlyBudget: 1000, color: '' }, 2026, 0)
    await upsertBudgetMonth(g, 2026, 0, 800)
    await createCategory({ name: 'Y', monthlyBudget: 12000, color: '', period: 'year' }, 2026, 0)
    await ensureMonthBudgets(2026, 1)
    const feb = (await allBudgetRows()).filter((r) => r.year === 2026 && r.monthIndex === 1)
    expect(feb.find((r) => r.categoryId === g)?.amount).toBe(800)
    expect(feb.find((r) => r.categoryId === food)?.amount).toBe(0)
    expect(feb.some((r) => r.categoryId === salary)).toBe(false)
    expect(await ensureMonthBudgets(2026, 1)).toBe(0)
    const cats = await allCategories()
    expect(totalMonthlyBudget(cats, 2026, 1, await allBudgetRows())).toBe(800 + 1000)
  })
  it('update keeps apart and every-month flags; income drops plan fields', async () => {
    const id = await createCategory(
      { name: 'EMI', monthlyBudget: 5, color: '', apart: true, rollover: true },
      2026,
      2,
    )
    await updateCategory(id, { name: 'Loan EMI', monthlyBudget: 6, color: '' }, 2026, 2)
    expect((await allCategories()).find((c) => c.id === id)).toMatchObject({
      name: 'Loan EMI',
      apart: true,
    })
    await updateCategory(
      id,
      {
        name: 'Loan EMI',
        monthlyBudget: 6,
        color: '',
        kind: 'income',
        rollover: true,
        period: 'year',
      },
      2026,
      2,
    )
    const c = (await allCategories()).find((x) => x.id === id)!
    expect(c.rollover).toBeUndefined()
    expect(c.period).toBeUndefined()
  })
  it('delete uncategorizes its entries and drops its plans', async () => {
    const tx = await createTransaction({
      ...base,
      amount: 5,
      kind: 'expense',
      accountId: bank,
      categoryId: food,
    })
    await deleteCategory(food)
    expect((await getTransaction(tx))?.categoryId).toBeNull()
    expect((await allCategories()).some((c) => c.id === food)).toBe(false)
    expect((await allBudgetRows()).some((r) => r.categoryId === food)).toBe(false)
  })
  it('defaults are added once, never with transactions', async () => {
    expect(await addDefaultCategories(2026, 2)).toBe(DEFAULT_CATEGORIES.length)
    expect(await addDefaultCategories(2026, 2)).toBe(0)
    expect(await allTransactions()).toEqual([])
  })
})

describe('recurring', () => {
  it('copies last month repeats once, capped at the month end', async () => {
    await createTransaction({
      ...base,
      date: '2026-01-31',
      amount: 99,
      kind: 'expense',
      accountId: bank,
      recurring: true,
      note: 'Netflix',
    })
    expect(await copyRecurringIntoMonth(2026, 1)).toBe(1)
    expect(await copyRecurringIntoMonth(2026, 1)).toBe(0)
    expect((await allTransactions()).map((t) => t.date).sort()).toEqual([
      '2026-01-31',
      '2026-02-28',
    ])
  })
})

describe('loans', () => {
  it('add, update and remove in settings; later EMIs pay it down', async () => {
    const id = await addLoan({
      name: 'Car',
      leftPaise: 100_000,
      asOf: '2026-03-01',
      categoryId: food,
    })
    await updateLoan(id, { emiPaise: 10_000 })
    await createTransaction({
      ...base,
      amount: 10_000,
      kind: 'expense',
      accountId: bank,
      categoryId: food,
    })
    const loan = (await getSettings()).loans![0]!
    expect(loan).toMatchObject({ id, name: 'Car', emiPaise: 10_000 })
    expect(loanLeft(loan, await allTransactions())).toBe(90_000)
    await removeLoan(id)
    expect((await getSettings()).loans).toEqual([])
    await expect(
      addLoan({ name: '', leftPaise: 1, asOf: '2026-03-01', categoryId: food }),
    ).rejects.toThrow()
  })
})

describe('quick entry', () => {
  it('"340 swiggy lunch" is ₹340 in Food via the everyday words', async () => {
    const parsed = quickEntry(
      '340 swiggy lunch',
      await accountsWithBalances(),
      await allCategories(),
    )
    expect(parsed).toMatchObject({ amount: 34_000, note: 'Swiggy lunch', categoryId: food })
  })
  it('the everyday word finds a starter category by its first word', async () => {
    await addDefaultCategories(2026, 2)
    const cats = (await allCategories()).filter((c) => c.name !== 'Food')
    const parsed = quickEntry('340 swiggy lunch', await accountsWithBalances(), cats)
    expect(cats.find((c) => c.id === parsed.categoryId)?.name).toBe('Food & dining')
  })
  it('a word naming an account picks it', async () => {
    const parsed = quickEntry('120 chai ravi', await accountsWithBalances(), await allCategories())
    expect(parsed).toMatchObject({ amount: 12_000, accountId: friend })
  })
})

describe('capture inbox', () => {
  const URL = `https://script.google.com/macros/s/${'x'.repeat(40)}/exec?token=abcdefghijkl`
  const alert = {
    id: 'a1',
    receivedAt: '2026-03-02T08:00:00Z',
    source: 'sms',
    sender: 'AX-HDFCBK',
    text: 'Rs 250 debited',
  }
  const item = (over: Partial<InboxItem> = {}): InboxItem => ({
    alert,
    parsed: null,
    kind: 'expense',
    date: '2026-03-02',
    accountId: bank,
    categoryId: food,
    counterpartAccountId: null,
    note: 'Swiggy',
    match: null,
    paired: [],
    replaces: [],
    likely: [],
    repeat: false,
    accountSure: true,
    ...over,
  })

  it('checks the link before saving it; empty turns capture off', async () => {
    await expect(setCaptureUrl('https://example.com/x')).rejects.toThrow()
    await setCaptureUrl(URL)
    expect((await getSettings()).captureUrl).toBe(URL)
    await setCaptureUrl('')
    expect((await getSettings()).captureUrl).toBeUndefined()
  })
  it('fetches into the store, reporting failure in words', async () => {
    expect(await refreshCapture(URL, async () => [alert])).toBe(1)
    expect(captureSnapshot()).toMatchObject({ status: 'ready', alerts: [alert], url: URL })
    await expect(
      refreshCapture(URL, async () => {
        throw new Error('Offline')
      }),
    ).rejects.toThrow()
    expect(captureSnapshot()).toMatchObject({ status: 'error', error: 'Offline' })
  })
  it('adding logs the entry with its captureId; paired alerts are set aside', async () => {
    const paired = { ...alert, id: 'a2' }
    const id = await addFromInbox(item({ paired: [paired] }), {
      accountId: bank,
      categoryId: food,
      note: 'Swiggy',
      amount: 25_000,
      kind: 'expense',
      date: '2026-03-02',
    })
    expect(await getTransaction(id)).toMatchObject({
      captureId: 'a1',
      amount: 25_000,
      categoryId: food,
    })
    expect((await getSettings()).captureDismissed).toEqual(['a2'])
  })
  it('a wrongly captured entry is fixed in place and duplicates go', async () => {
    const first = await createTransaction({
      ...base,
      amount: 5,
      kind: 'income',
      accountId: bank,
      captureId: 'a1',
    })
    const dup = await createTransaction({ ...base, amount: 5, kind: 'income', accountId: bank })
    const replaces = [(await getTransaction(first))!, (await getTransaction(dup))!]
    const id = await addFromInbox(item({ replaces }), {
      accountId: bank,
      categoryId: food,
      note: '',
      amount: 5,
      kind: 'refund',
      date: '2026-03-02',
    })
    expect(id).toBe(first)
    expect((await getTransaction(first))?.kind).toBe('refund')
    expect(await getTransaction(dup)).toBeUndefined()
  })
  it('link, skip and unskip', async () => {
    const hand = await createTransaction({
      ...base,
      amount: 25_000,
      kind: 'expense',
      accountId: bank,
    })
    await linkToExisting(item({ match: (await getTransaction(hand))! }))
    expect((await getTransaction(hand))?.captureId).toBe('a1')
    const it2 = item({ alert: { ...alert, id: 'b1' } })
    await skipAlert(it2)
    expect((await getSettings()).captureDismissed).toContain('b1')
    await unskipAlert(it2)
    expect((await getSettings()).captureDismissed).not.toContain('b1')
  })
  it('maps an alert key to an account and forgets it', async () => {
    await setCaptureAccount('hdfc|card|1234', card)
    expect((await getSettings()).captureAccounts).toEqual({ 'hdfc|card|1234': card })
    await setCaptureAccount('hdfc|card|1234', null)
    expect((await getSettings()).captureAccounts).toEqual({})
  })
})

describe('payments that file themselves', () => {
  const URL = `https://script.google.com/macros/s/${'x'.repeat(40)}/exec?token=abcdefghijkl`
  const NOW = new Date('2026-11-08T12:00:00Z')
  const sms = (id: string, amount: string, at: string, place: string, receivedAt: string) => ({
    id,
    receivedAt,
    source: 'sms',
    sender: 'AX-AXISBK',
    text: `INR ${amount} debited\nA/c no. XX1234\n${at}\nUPI/P2M/431234567890/${place}\nAxis Bank`,
  })
  const swiggy = sms('s1', '240.00', '08-11-26, 09:02:11', 'SWIGGY', '2026-11-08T03:33:00.000Z')
  const unknown = sms('s2', '120.00', '08-11-26, 10:02:11', 'RAVI K', '2026-11-08T04:33:00.000Z')
  /** Collects alerts the way the app does; filing by itself uses the fixed time. */
  const collect = async (...alerts: (typeof swiggy)[]) => {
    await refreshCapture(URL, async () => alerts)
    return fileSure(NOW)
  }
  const captured = async () =>
    (await allTransactions()).filter((t) => t.captureId).sort((a, b) => a.amount - b.amount)
  let axis: string
  beforeEach(async () => {
    axis = await createAccount(acctInput('Axis salary', 'bank'))
    // As after a first sync: this device has every entry the others logged.
    await db.meta.put({ key: 'lastPull:money_transaction', value: '2026-11-08T00:00:00.000Z' })
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('files the sure one with a fixed id and the payment’s time; the unsure one waits', async () => {
    await collect(swiggy, unknown)
    const rows = await captured()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id: captureEntryId('s1'),
      amount: 24_000,
      categoryId: food,
      accountId: axis,
      createdAt: '2026-11-08T03:33:00.000Z',
    })
    const row = await db.money_transaction.get(captureEntryId('s1'))
    expect(row?.updated_at).toBe('2026-11-08T03:33:00.000Z')
  })
  it('never files one twice, however often or at once it runs', async () => {
    await collect(swiggy)
    await Promise.all([fileSure(NOW), fileSure(NOW), fileSure(NOW)])
    expect(await captured()).toHaveLength(1)
  })
  it('one the owner deleted stays deleted', async () => {
    await collect(swiggy)
    await deleteTransaction(captureEntryId('s1'))
    await fileSure(NOW)
    expect(await captured()).toHaveLength(0)
  })
  it('asks about a second payment of the same amount minutes later', async () => {
    const again = { ...swiggy, id: 's3', receivedAt: '2026-11-08T03:36:00.000Z' }
    await collect(swiggy, again)
    expect((await captured()).map((t) => t.captureId)).toEqual(['s1'])
  })
  it('waits when it looks like an entry logged by hand, or when the account is unclear', async () => {
    await createTransaction({
      ...base,
      date: '2026-11-08',
      amount: 24_000,
      kind: 'expense',
      accountId: axis,
    })
    await collect(swiggy)
    expect(await captured()).toHaveLength(0)

    await createAccount(acctInput('Axis second', 'bank'))
    await collect({ ...swiggy, id: 's4', text: swiggy.text.replace('240.00', '260.00') })
    expect(await captured()).toHaveLength(0)
  })
  it('files nothing on a device that has not synced yet', async () => {
    await db.meta.delete('lastPull:money_transaction')
    await collect(swiggy)
    // With no server set up there is nothing to wait for.
    expect(await captured()).toHaveLength(supabase ? 0 : 1)
  })
  it('leaves old alerts alone', async () => {
    await refreshCapture(URL, async () => [swiggy])
    const before = (await captured()).length
    await fileSure(new Date('2026-12-08T12:00:00Z'))
    expect((await captured()).length).toBe(before)
  })
  it('a pick is remembered: the next one from there files itself, keeping its Avoidable tap', async () => {
    const next = sms('s5', '90.00', '08-11-26, 11:02:11', 'RAVI K', '2026-11-08T05:33:00.000Z')
    await collect(unknown, next)
    markWaitingAvoidable('s5', true)
    await addFromInbox(item0({ id: 's2', receivedAt: unknown.receivedAt }), {
      accountId: axis,
      categoryId: food,
      note: 'RAVI K',
      amount: 12_000,
      kind: 'expense',
      date: '2026-11-08',
    })
    await fileSure(NOW)
    expect((await captured()).map((t) => [t.captureId, t.categoryId, t.labels])).toEqual([
      ['s5', food, ['Unnecessary']],
      ['s2', food, undefined],
    ])
  })
  it('gives way to an entry logged by hand that another device tied to the alert', async () => {
    await collect(swiggy)
    const hand = await createTransaction({
      ...base,
      date: '2026-11-08',
      amount: 24_000,
      kind: 'expense',
      accountId: axis,
    })
    await setCaptureId(hand, 's1')
    await fileSure(NOW)
    expect((await captured()).map((t) => t.id)).toEqual([hand])
  })

  function item0(over: Partial<InboxItem['alert']>): InboxItem {
    return {
      alert: { ...unknown, ...over },
      parsed: null,
      kind: 'expense',
      date: '2026-11-08',
      accountId: axis,
      categoryId: null,
      counterpartAccountId: null,
      note: 'RAVI K',
      match: null,
      paired: [],
      replaces: [],
      likely: [],
      repeat: false,
      accountSure: true,
    }
  }
})

describe('sorting an entry', () => {
  it('Avoidable goes on and off without touching other labels', async () => {
    const id = await createTransaction({
      ...base,
      amount: 5000,
      kind: 'expense',
      accountId: bank,
      categoryId: food,
      labels: ['Delivery'],
    })
    await setAvoidable(id, true)
    await setAvoidable(id, true)
    expect((await getTransaction(id))?.labels).toEqual(['Delivery', 'Unnecessary'])
    await setAvoidable(id, false)
    expect((await getTransaction(id))?.labels).toEqual(['Delivery'])
  })
  it('a new category drops the old one’s label and keeps Avoidable; income is refused', async () => {
    const fun = await createCategory({ name: 'Fun', monthlyBudget: 0, color: '' }, 2026, 2)
    const id = await createTransaction({
      ...base,
      amount: 5000,
      kind: 'expense',
      accountId: bank,
      categoryId: food,
      labels: ['Delivery', 'Unnecessary'],
    })
    await setEntryCategory(id, fun)
    expect(await getTransaction(id)).toMatchObject({ categoryId: fun, labels: ['Unnecessary'] })
    await expect(setEntryCategory(id, salary)).rejects.toThrow()
  })
})
