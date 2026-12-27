import { expect, type Page } from '@playwright/test'

/* A money ledger and a stubbed bank inbox, all made up, with the clock at 26 Dec 2026, 20:30 IST. */

const INBOX = `https://script.google.com/macros/s/${'x'.repeat(40)}/exec?token=${'t'.repeat(20)}`
export const CATEGORIES = [
  'Food',
  'Groceries',
  'Healthy food & supplements',
  'Alcohol',
  'Transport',
  'House bills',
  'Subscriptions',
  'Family',
  'Health & self-care',
  'Fun',
  'Shopping',
  'Trips',
]

const sms = (id: string, time: string, rupees: string, place: string) => ({
  id,
  receivedAt: `2026-12-26T${time}:05+05:30`,
  source: 'sms',
  sender: 'AX-AXISBK',
  text: `INR ${rupees} debited\nA/c no. XX1234\n26-12-26, ${time}:01\nUPI/P2M/431234567890/${place}\nAxis Bank`,
})
const ALERTS = [
  sms('a1', '08:40', '50.00', 'TEA STALL'),
  sms('a2', '09:10', '410.00', 'PETROL PUMP'),
  sms('a3', '10:20', '120.00', 'RAVI K'),
  sms('a4', '12:15', '1480.00', 'BLUE DOOR'),
  sms('a5', '13:05', '399.00', 'BIRYANI HOUSE'),
  sms('a6', '17:30', '203.00', 'CITY PHARMACY'),
  sms('a7', '18:45', '90.00', 'RAVI K'),
]

export async function openMoney(page: Page, look = 'lab', theme = 'dark') {
  await page.clock.setFixedTime(new Date('2026-12-26T20:30:00+05:30'))
  await page.emulateMedia({ colorScheme: theme as 'dark' | 'light' })
  await page.route('https://script.google.com/**', (route) =>
    route.fulfill({
      json: { ok: true, items: ALERTS },
      headers: { 'access-control-allow-origin': '*' },
    }),
  )
  await page.addInitScript((l) => l !== 'lab' && localStorage.setItem('delta:look', l), look)
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(
    async ({ inbox, look, names }) => {
      const db = await new Promise<IDBDatabase>((ok, fail) => {
        const r = indexedDB.open('tracker')
        r.onsuccess = () => ok(r.result)
        r.onerror = () => fail(r.error)
      })
      const at = '2026-11-01T08:00:00.000Z'
      const base = {
        user_id: 'local',
        created_at: at,
        updated_at: at,
        deleted_at: null,
        synced_at: null,
        sample: false,
      }
      const t = db.transaction(
        ['life_settings', 'account', 'money_category', 'money_transaction'],
        'readwrite',
      )
      const account = (id: string, name: string, type: string) =>
        t.objectStore('account').put({
          ...base,
          id,
          name,
          type,
          opening_balance: 5_000_000,
          credit_limit: null,
          due_day_of_month: null,
          notes: '',
          archived_at: null,
        })
      account('bank', 'Axis salary', 'bank')
      account('cash', 'Cash', 'cash')
      const category = (name: string, over: object = {}) =>
        t.objectStore('money_category').put({
          ...base,
          id: name,
          name,
          monthly_budget: 500_000,
          color: '#5B8DEF',
          kind: null,
          group: null,
          period: null,
          rollover: null,
          earnings: null,
          apart: null,
          every_month: null,
          ...over,
        })
      names.forEach((n) => category(n))
      category('Loan EMI', { apart: true })
      category('Salary', { kind: 'income' })
      const entry = (id: string, date: string, note: string, amount: number, cat: string) =>
        t.objectStore('money_transaction').put({
          ...base,
          created_at: `${date}T09:00:00.000Z`,
          updated_at: `${date}T09:00:00.000Z`,
          id,
          date,
          amount,
          kind: 'expense',
          account_id: 'bank',
          counterpart_account_id: null,
          category_id: cat,
          note,
          recurring: null,
          labels: null,
          adjustment: null,
          capture_id: null,
          why: null,
          with_whom: null,
          pre_map: null,
        })
      // Blue Door has been both, so it asks.
      entry('h1', '2026-12-05', 'Blue Door', 120_000, 'Alcohol')
      entry('h2', '2026-12-12', 'Blue Door', 60_000, 'Food')
      entry('h3', '2026-12-08', 'Auto', 9_000, 'Transport')
      entry('h4', '2026-12-09', 'Biryani house', 45_000, 'Food')
      entry('h5', '2026-12-13', 'Phone repair', 890_000, 'Shopping')
      t.objectStore('life_settings').put({
        ...base,
        id: 'settings',
        data: { captureUrl: inbox, look, verdictRule: 2 },
      })
      await new Promise<void>((ok, fail) => {
        t.oncomplete = () => ok()
        t.onerror = () => fail(t.error)
      })
      db.close()
    },
    { inbox: INBOX, look, names: CATEGORIES },
  )
  await page.reload()
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
}
