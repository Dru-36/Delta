import { expect, test } from '@playwright/test'

test('daily goals persist, show on the Settings row, and reject out-of-range values', async ({ page }) => {
  await page.goto('/settings')
  const row = page.getByRole('link', { name: /^Daily goals/ })
  await expect(row).toContainText('Not set')
  await row.click()
  await expect(page).toHaveURL(/\/settings\/goals$/)
  await expect(page.getByRole('heading', { name: 'Daily goals' })).toBeVisible()

  const kcal = page.getByRole('textbox', { name: 'Calories goal' })
  await kcal.fill('500')
  await kcal.blur()
  await expect(page.getByRole('alert')).toContainText('800 to 6,000 kcal')

  await kcal.fill('1750')
  await kcal.blur()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(kcal).toHaveValue('1,750')
  for (const [name, v] of [['Protein goal', '145'], ['Carbs goal', '170'], ['Fat goal', '55']] as const) {
    const f = page.getByRole('textbox', { name })
    await f.fill(v)
    await f.blur()
  }

  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Calories goal' })).toHaveValue('1,750')
  await expect(page.getByRole('textbox', { name: 'Protein goal' })).toHaveValue('145')
  await expect(page.getByRole('textbox', { name: 'Carbs goal' })).toHaveValue('170')
  await expect(page.getByRole('textbox', { name: 'Fat goal' })).toHaveValue('55')

  await page.goto('/settings')
  await expect(page.getByRole('link', { name: /^Daily goals/ })).toContainText('1,750 kcal · 145 g protein')

  // Emptying a field clears it.
  await page.goto('/settings/goals')
  const carbs = page.getByRole('textbox', { name: 'Carbs goal' })
  await carbs.fill('')
  await carbs.blur()
  await expect(carbs).toHaveValue('')
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Carbs goal' })).toHaveValue('')
})

test("Today's Start a workout sheet lists routines and starts one", async ({ page }) => {
  // No routines: a line, a link to the Workout tab, and an empty workout.
  await page.goto('/')
  await page.getByRole('button', { name: 'Start a workout' }).click()
  const sheet = page.getByRole('dialog', { name: 'Start a workout' })
  await expect(sheet.getByText('No routines yet.')).toBeVisible()
  await expect(sheet.getByRole('link', { name: /Workout/ })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Empty workout' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)

  await page.goto('/workout')
  await page.getByRole('button', { name: '+ New routine' }).click()
  const name = page.getByRole('textbox', { name: 'Routine name' })
  await name.fill('Push')
  await name.blur()
  await page.getByRole('button', { name: '+ Add exercises' }).click()
  await page.getByRole('textbox', { name: 'Search exercises' }).fill('bench press barbell')
  await page.getByRole('button', { name: /^Bench Press \(Barbell\)/ }).click()
  await page.getByRole('button', { name: 'Add 1 exercise' }).click()
  await expect(page.getByRole('heading', { name: 'Bench Press (Barbell)' })).toBeVisible()

  await page.goto('/')
  await page.getByRole('button', { name: 'Start a workout' }).click()
  await page.getByRole('dialog', { name: 'Start a workout' }).getByRole('button', { name: 'Start Push' }).click()
  await expect(page).toHaveURL(/\/workout\/session$/)
  await expect(page.getByTestId('set-row')).toHaveCount(3)
})
