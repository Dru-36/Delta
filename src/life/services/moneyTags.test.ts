/** Tag services against a real (in-memory) Delta database. */
import { beforeEach, describe, expect, it } from 'vitest'
import { createAccount } from './moneyAccounts'
import { createCategory } from './moneyBudgets'
import { getTransaction } from './moneyData'
import { createTag, deleteTag, setTag, updateTag } from './moneyTags'
import {
  copyRecurringIntoMonth,
  createTransaction,
  setAvoidable,
  setEntryCategory,
} from './moneyTransactions'
import { listTransactionsInRange } from './moneyData'
import { getSettings } from './settings'
import { freshLifeDb } from './testHarness'

let bank: string, food: string, trips: string
const TRIP = { name: 'Portugal', from: '2026-03-05', to: '2026-03-09' }

beforeEach(async () => {
  freshLifeDb()
  bank = await createAccount({
    name: 'Bank',
    type: 'bank',
    openingBalance: 0,
    creditLimit: null,
    dueDayOfMonth: null,
    notes: '',
  })
  food = await createCategory({ name: 'Food', monthlyBudget: 0, color: '' }, 2026, 2)
  trips = await createCategory({ name: 'Trips', monthlyBudget: 0, color: '' }, 2026, 2)
})
const pay = (date: string, over: object = {}) =>
  createTransaction({
    date,
    amount: 5000,
    kind: 'expense',
    accountId: bank,
    categoryId: food,
    note: '',
    ...over,
  })
const labels = async (id: string) => (await getTransaction(id))?.labels
const tags = async () => (await getSettings()).moneyTags?.map(({ createdAt: _at, ...t }) => t)

describe('tags', () => {
  it('are made, refused when unclear, and changed', async () => {
    await createTag({ ...TRIP, name: '  Portugal ' })
    await expect(createTag({ name: 'portugal' })).rejects.toThrow('already have')
    await expect(createTag({ name: 'Food' })).rejects.toThrow('already a category')
    expect(await tags()).toEqual([TRIP])
    await updateTag('portugal', { name: 'Portugal' })
    expect(await tags()).toEqual([{ name: 'Portugal' }])
  })

  it('store only what differs from the dates, and leave the rest of the entry alone', async () => {
    await createTag(TRIP)
    const inside = await pay('2026-03-06', { labels: ['Lunch'] })
    const flight = await pay('2026-02-01', { categoryId: trips })
    await setTag(inside, 'Portugal', false)
    await setTag(flight, 'Portugal', true)
    expect(await labels(inside)).toEqual(['Lunch', '-#Portugal'])
    expect(await labels(flight)).toEqual(['#Portugal'])
    await setTag(inside, 'Portugal', true)
    expect(await labels(inside)).toEqual(['Lunch'])
    await setAvoidable(flight, true)
    await setEntryCategory(flight, food)
    expect(await labels(flight)).toEqual(['#Portugal', 'Unnecessary'])
    await expect(setTag(flight, 'Oslo', true)).rejects.toThrow('gone')
  })

  it('carry their payments through a rename, and come back whole after a delete', async () => {
    await createTag(TRIP)
    const flight = await pay('2026-02-01')
    const off = await pay('2026-03-06')
    await setTag(flight, 'Portugal', true)
    await setTag(off, 'Portugal', false)
    await updateTag('Portugal', { ...TRIP, name: 'Lisbon' })
    expect([await labels(flight), await labels(off)]).toEqual([['#Lisbon'], ['-#Lisbon']])

    const undo = await deleteTag('Lisbon')
    expect(await tags()).toEqual([])
    expect([await labels(flight), await labels(off)]).toEqual([undefined, undefined])
    await setAvoidable(flight, true)
    await undo()
    expect(await tags()).toEqual([{ ...TRIP, name: 'Lisbon' }])
    expect([await labels(flight), await labels(off)]).toEqual([
      ['Unnecessary', '#Lisbon'],
      ['-#Lisbon'],
    ])
  })

  it('do not follow a monthly payment into the next month', async () => {
    await createTag({ name: 'Wedding' })
    const id = await pay('2026-02-10', { recurring: true, labels: ['Lunch'] })
    await setTag(id, 'Wedding', true)
    await copyRecurringIntoMonth(2026, 2)
    const march = await listTransactionsInRange('2026-03-01', '2026-03-31')
    expect(march.map((t) => t.labels)).toEqual([['Lunch']])
  })
})
