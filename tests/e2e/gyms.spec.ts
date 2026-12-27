import { expect, test, type Page } from '@playwright/test'

async function addGym(page: Page, name: string) {
  await page.getByRole('button', { name: '+ Add gym' }).click()
  await page.getByRole('textbox', { name: 'New gym name' }).fill(name)
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
}

test('gyms: add two, give a routine its gym, see the Workout tab grouped, and pick a gym to start without a routine', async ({ page }) => {
  // Settings › Gyms: today's bar and plates stay until the first gym exists.
  await page.goto('/settings')
  await expect(page.getByRole('region', { name: 'Gym', exact: true })).toBeVisible()
  await page.getByRole('link', { name: /^Gyms/ }).click()
  await expect(page).toHaveURL(/\/settings\/gyms$/)
  await addGym(page, 'City Gym')
  await addGym(page, 'Corner Gym')
  const cornerGym = page.getByRole('region', { name: 'Corner Gym', exact: true })
  await cornerGym.getByRole('group', { name: 'Bar' }).getByRole('button', { name: '15 kg' }).click()
  await expect(cornerGym.getByRole('group', { name: 'Bar' }).getByRole('button', { name: '15 kg' })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/settings')
  await expect(page.getByRole('link', { name: /City Gym, Corner Gym/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Gym', exact: true })).toHaveCount(0)

  // A new routine starts at a gym; move it to Corner Gym.
  await page.goto('/workout')
  await page.getByRole('button', { name: '+ New routine' }).click()
  const name = page.getByRole('textbox', { name: 'Routine name' })
  await name.fill('Push')
  await name.blur()
  const gym = page.getByRole('region', { name: 'Gym', exact: true })
  await expect(gym.getByRole('button', { name: 'City Gym' })).toHaveAttribute('aria-pressed', 'true')
  await gym.getByRole('button', { name: 'Corner Gym' }).click()
  await expect(gym.getByRole('button', { name: 'Corner Gym' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Workouts from this routine start at Corner Gym.', { exact: false })).toBeVisible()

  // The Workout tab groups routines by gym; a gym with no routines has no section.
  await page.goto('/workout')
  await expect(page.getByRole('region', { name: 'Corner Gym' }).getByText('Push')).toBeVisible()
  await expect(page.getByRole('region', { name: 'City Gym', exact: true })).toHaveCount(0)

  // Starting without a routine asks where; closing it starts nothing, picking one starts the workout.
  await page.getByRole('button', { name: 'Start empty' }).click()
  const sheet = page.getByRole('dialog', { name: 'Where are you training?' })
  await expect(sheet.getByRole('radio', { name: 'City Gym' })).toBeVisible()
  await expect(sheet.getByRole('radio', { name: 'Corner Gym' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(page).toHaveURL(/\/workout$/)
  await page.getByRole('button', { name: 'Start empty' }).click()
  await page.getByRole('dialog', { name: 'Where are you training?' }).getByRole('radio', { name: 'City Gym' }).click()
  await expect(page).toHaveURL(/\/workout\/session$/)
})
