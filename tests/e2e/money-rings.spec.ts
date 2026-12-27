import { expect, test, type Page } from '@playwright/test'
import { shot } from './gameSeed'

/*
 * The Money home's rings in each look. Every row is synthetic, seeded into this browser's own
 * database: five planned categories (Rent over its plan) and entries on two days.
 */

const LOOKS = [
  { name: 'Lab', dir: 'lab-shots' },
  { name: 'Your body', dir: 'body-shots' },
  { name: 'One number', dir: 'number-shots' },
  { name: 'Roadwork', dir: 'roadwork-shots' },
  { name: 'The Chase', dir: 'chase-shots' },
] as const

async function seedMoney(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, fail) => {
      const r = indexedDB.open('tracker')
      r.onsuccess = () => ok(r.result)
      r.onerror = () => fail(r.error)
    })
    const now = new Date().toISOString()
    const base = {
      user_id: 'local',
      created_at: now,
      updated_at: now,
      deleted_at: null,
      synced_at: null,
    }
    const iso = (back: number) => {
      const d = new Date()
      d.setHours(12, 0, 0, 0)
      d.setDate(d.getDate() - back)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const tx = db.transaction(['account', 'money_category', 'money_transaction'], 'readwrite')
    tx.objectStore('account').put({
      ...base,
      id: 'acc-1',
      name: 'Test bank',
      type: 'bank',
      opening_balance: 20_000_000,
      archived_at: null,
      credit_limit: null,
      due_day_of_month: null,
      statement_day_of_month: null,
      due_back: null,
      notes: '',
      sample: false,
    })
    const cats: [string, string, number][] = [
      ['Food', 'cat-food', 1_200_000],
      ['Rent', 'cat-rent', 1_500_000],
      ['Travel', 'cat-travel', 600_000],
      ['Fun', 'cat-fun', 500_000],
      ['Health', 'cat-health', 400_000],
    ]
    for (const [name, id, plan] of cats)
      tx.objectStore('money_category').put({
        ...base,
        id,
        name,
        monthly_budget: plan,
        color: '#888888',
        kind: 'expense',
        category_group: null,
        period: null,
        rollover: null,
        earnings: null,
        apart: null,
        every_month: null,
        sample: false,
      })
    const rows: [number, string, number, string][] = [
      [0, 'cat-food', 42_000, 'Lunch'],
      [0, 'cat-travel', 18_000, 'Cab'],
      [1, 'cat-food', 65_000, 'Groceries'],
      [1, 'cat-rent', 1_650_000, 'Rent'],
      [1, 'cat-fun', 25_000, 'Movie'],
    ]
    rows.forEach(([back, category, amount, note], i) =>
      tx.objectStore('money_transaction').put({
        ...base,
        id: `t-${i}`,
        date: iso(back),
        amount,
        kind: 'expense',
        account_id: 'acc-1',
        counterpart_account_id: null,
        category_id: category,
        note,
        recurring: null,
        labels: [],
        adjustment: null,
        capture_id: null,
        why: null,
        with_whom: null,
        pre_map: null,
        sample: false,
      }),
    )
    await new Promise((ok, fail) => {
      tx.oncomplete = ok
      tx.onerror = fail
    })
    db.close()
  })
}

test('the Money home: month ring, a ring per budget, grouped recent, in each look', async ({
  page,
}, info) => {
  await seedMoney(page)
  for (const look of LOOKS) {
    await page.goto('/settings')
    await page
      .getByRole('group', { name: 'Look' })
      .getByRole('button', { name: new RegExp(`^${look.name}`) })
      .click()
    await page.goto('/money')
    const month = page.getByRole('region', { name: 'Left to spend this month' })
    await expect(month).toContainText('₹')
    const rent = page.getByRole('link', {
      name: /^Rent, 110% spent/,
    })
    await expect(rent).toBeVisible()
    await expect(rent).toContainText('over')
    await expect(page.getByRole('link', { name: /^Food, / })).toBeVisible()
    const recent = page.getByRole('region', { name: 'Recent' })
    await expect(recent).toContainText('Today')
    await expect(recent).toContainText('Yesterday')
    await expect(recent).toContainText('Groceries')

    // Nothing is wider than the screen, and a category ring opens its budget.
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(wide).toBe(false)
    await shot(
      page,
      look.dir,
      `money-${look.name.toLowerCase().replace(' ', '-')}`,
      info.project.use.viewport?.width ?? 0,
    )
  }
  await page.goto('/money')
  await page.getByRole('link', { name: /^Rent, / }).click()
  await expect(page).toHaveURL(/\/money\/budgets\/cat-rent/)
})
