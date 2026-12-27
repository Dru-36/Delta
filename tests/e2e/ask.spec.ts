import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { seedFightHistory, shot } from './gameSeed'

/*
 * Ask: answers counted on the device with no key, and with a key against a mocked Gemini
 * (page.route). The real API is never called: any request to Google that isn't mocked fails the test.
 */

const GOOGLE = 'https://generativelanguage.googleapis.com/**'
const FAKE_KEY = 'AQ.E2E_FAKE_KEY_abcdefghijklmnop1234'

/** A viewport screenshot of the open sheet into `$SHOTS_DIR/ask-shots`, only when SHOTS_DIR is set. */
async function sheetShot(page: Page, name: string, width: number) {
  const root = process.env.SHOTS_DIR
  if (!root) return
  mkdirSync(root, { recursive: true })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${root}/${name}-${width}.png` })
}

/** Seeds money rows: a Food category and a spend on each of the last 10 days. */
async function seedMoney(page: Page) {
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
      name: 'Wallet',
      type: 'cash',
      opening_balance: 1_000_000,
      archived_at: null,
      credit_limit: null,
      due_day_of_month: null,
      statement_day_of_month: null,
      due_back: null,
      notes: '',
      sample: false,
    })
    tx.objectStore('money_category').put({
      ...base,
      id: 'cat-food',
      name: 'Food',
      monthly_budget: 300_000,
      color: '#E0703A',
      kind: 'expense',
      category_group: null,
      period: null,
      rollover: null,
      earnings: null,
      apart: null,
      every_month: null,
      sample: false,
    })
    for (let back = 0; back < 10; back++)
      tx.objectStore('money_transaction').put({
        ...base,
        id: `t-${back}`,
        date: iso(back),
        amount: 25_000,
        kind: 'expense',
        account_id: 'acc-1',
        counterpart_account_id: null,
        category_id: 'cat-food',
        note: 'Secret Merchant Cafe',
        recurring: null,
        labels: ['Delivery'],
        adjustment: null,
        capture_id: null,
        why: null,
        with_whom: null,
        pre_map: null,
        sample: false,
      })
    await new Promise((ok, fail) => {
      tx.oncomplete = ok
      tx.onerror = fail
    })
    db.close()
  })
}

async function openAsk(page: Page) {
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Ask' })).toBeVisible()
}

async function ask(page: Page, question: string) {
  const sheet = page.getByRole('dialog', { name: 'Ask' })
  await sheet.getByLabel('Your question').fill(question)
  await sheet.getByRole('button', { name: 'Ask', exact: true }).click()
}

test('with no key, Ask answers on the device and never calls Google', async ({ page }, info) => {
  const calls: string[] = []
  await page.route(GOOGLE, (route) => {
    calls.push(route.request().url())
    return route.abort()
  })
  await seedFightHistory(page)
  await seedMoney(page)
  await page.goto('/')

  // "/" opens Ask on a computer.
  await page.keyboard.press('/')
  const sheet = page.getByRole('dialog', { name: 'Ask' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByText('No Gemini key: answered on this device only.')).toBeVisible()

  await ask(page, 'How much did I spend on food in the last 10 days?')
  const money = sheet.getByTestId('ask-answer').last()
  await expect(money).toContainText('Food: ₹2,500 · Last 10 days')
  await expect(money.getByTestId('ask-source')).toContainText('From 10 entries')
  await expect(money.getByTestId('ask-via')).toHaveText('Answered on this device · no AI used')
  await expect(money).not.toContainText('Secret Merchant Cafe')
  await expect(money.getByRole('button', { name: 'Think it through' })).toHaveCount(0)

  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toBeHidden()
  await openAsk(page)
  await ask(page, 'How was my week?')
  const week = sheet.getByTestId('ask-answer').last()
  await expect(week).toContainText('Review · this week')
  await expect(week).toContainText('Habits and days')
  await expect(week).toContainText('Health and food')

  await ask(page, 'Should I buy a new phone?')
  await expect(sheet.getByTestId('ask-answer').last()).toContainText('need your free Gemini key')
  await expect(sheet.getByRole('link', { name: 'Add a Gemini key ›' })).toBeVisible()

  await ask(page, 'How did I sleep this week?')
  await expect(sheet.getByTestId('ask-answer').last()).toContainText(
    '7 h 12 min a night on average',
  )
  await sheet.getByTestId('ask-answer').last().scrollIntoViewIfNeeded()
  await sheetShot(page, 'ask-local', info.project.use.viewport?.width ?? 0)
  expect(calls).toEqual([])
})

test('with a key, Gemini reads what the device cannot and thinks it through, from totals only', async ({
  page,
}, info) => {
  const sent: string[] = []
  await page.route(GOOGLE, async (route) => {
    const req = route.request()
    expect(req.url()).not.toContain(FAKE_KEY)
    expect(req.headers()['x-goog-api-key']).toBe(FAKE_KEY)
    const body = req.postData() ?? ''
    sent.push(body)
    const parsed = JSON.parse(body) as { systemInstruction: { parts: { text: string }[] } }
    const system = parsed.systemInstruction.parts[0]!.text
    const reply = system.includes('Reply with')
      ? { ok: true }
      : system.includes('JSON "plan"')
        ? {
            kind: 'health',
            metric: 'sleep',
            period: { from: '2000-01-01', to: '2999-12-31', label: 'Lately' },
          }
        : {
            summary:
              'You won most of this week. Sleep held steady across the week. A pattern, not proof.',
            followUps: ['How did I sleep this week?', 'Which habit did I miss most this month?'],
          }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }],
      }),
    })
  })
  await seedFightHistory(page)
  await seedMoney(page)

  await page.goto('/settings')
  await page.getByRole('link', { name: /^Ask/ }).click()
  await expect(page.getByTestId('ask-key-status')).toHaveText(
    'No key · answered on this device only',
  )
  await page.getByLabel('Paste your key').fill(FAKE_KEY)
  await page.getByRole('button', { name: 'Save key' }).click()
  await expect(page.getByTestId('ask-key-status')).toHaveText('Saved · AQ.E••••••••1234')
  await expect(page.getByRole('region', { name: 'What is sent to Google' })).toBeVisible()
  await shot(page, '.', 'ask-settings', info.project.use.viewport?.width ?? 0)

  // The key is on this device only: localStorage, not the synced settings row.
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('tracker')
      r.onsuccess = () => ok(r.result)
    })
    const rows = await new Promise<unknown[]>((ok) => {
      const req = db.transaction('life_settings').objectStore('life_settings').getAll()
      req.onsuccess = () => ok(req.result as unknown[])
    })
    db.close()
    return { local: localStorage.getItem('delta:askKey'), rows: JSON.stringify(rows) }
  })
  expect(stored.local).toBe(FAKE_KEY)
  expect(stored.rows).not.toContain(FAKE_KEY)

  await page.goto('/')
  await openAsk(page)
  const sheet = page.getByRole('dialog', { name: 'Ask' })
  const before = sent.length
  await ask(page, 'Dimmi come ho dormito')
  const read = sheet.getByTestId('ask-answer').last()
  await expect(read.getByTestId('ask-via')).toHaveText(
    'Question read by Gemini from your names only · figures counted on this device',
  )
  expect(sent.length).toBe(before + 1)
  expect(sent.at(-1)).not.toMatch(/Secret Merchant Cafe|25000|₹/)

  await ask(page, 'How was my week?')
  const week = sheet.getByTestId('ask-answer').last()
  expect(sent.length).toBe(before + 1)
  await week.getByRole('button', { name: 'Think it through' }).click()
  await expect(week.getByRole('region', { name: 'Reasoning' })).toContainText(
    'You won most of this week.',
  )
  await expect(week).toContainText('Shared with Gemini for this answer')
  await expect(week.getByTestId('ask-via')).toHaveText('Figures by Delta · reasoning by Gemini')
  expect(sent.at(-1)).not.toContain('Secret Merchant Cafe')
  await week.getByRole('region', { name: 'Reasoning' }).scrollIntoViewIfNeeded()
  await sheetShot(page, 'ask-gemini', info.project.use.viewport?.width ?? 0)

  // Remove key.
  await sheet.getByRole('link', { name: 'Ask settings' }).click()
  await page.getByRole('button', { name: 'Remove key' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByTestId('ask-key-status')).toHaveText(
    'No key · answered on this device only',
  )
  expect(await page.evaluate(() => localStorage.getItem('delta:askKey'))).toBeNull()
})

test('quota and offline keep the figures and say so plainly', async ({ page, context }) => {
  await page.route(GOOGLE, (route) => route.fulfill({ status: 429, body: '{}' }))
  await seedFightHistory(page)
  await page.evaluate((k) => localStorage.setItem('delta:askKey', k), FAKE_KEY)
  await page.goto('/')
  await openAsk(page)
  const sheet = page.getByRole('dialog', { name: 'Ask' })
  await ask(page, 'How was my week?')
  const week = sheet.getByTestId('ask-answer').last()
  await week.getByRole('button', { name: 'Think it through' }).click()
  await expect(week.getByRole('region', { name: 'Reasoning' })).toContainText(
    'free limit is used up',
  )
  await expect(week).toContainText('Won')

  await context.setOffline(true)
  await ask(page, 'Dimmi come ho dormito')
  await expect(sheet.getByTestId('ask-answer').last().getByTestId('ask-via')).toContainText(
    'offline',
  )
  await context.setOffline(false)
})

for (const look of ['roadwork', 'chase'] as const)
  test(`the Ask capsule and sheet in the ${look} look`, async ({ page }, info) => {
    await page.goto('/settings')
    await page
      .getByRole('button', { name: look === 'roadwork' ? /^Roadwork/ : /^The Chase/ })
      .click()
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-look', look)
    await openAsk(page)
    await ask(page, 'How was my week?')
    await expect(page.getByTestId('ask-answer').last()).toContainText('Review · this week')
    await sheetShot(page, `ask-${look}`, info.project.use.viewport?.width ?? 0)
  })
