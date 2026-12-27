import { expect, test } from '@playwright/test'

test('a database that never opens shows why, and a normal start shows nothing', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('navigation')).toBeVisible()
  await page.waitForTimeout(7000)
  await expect(page.getByText('Delta can’t open your data here')).toHaveCount(0)

  // An open request that never answers, as when another tab blocks the upgrade.
  await page.addInitScript(() => {
    const factory = window.indexedDB
    factory.open = () => ({}) as IDBOpenDBRequest
  })
  await page.reload()
  const banner = page.getByRole('alert').filter({ hasText: 'Delta can’t open your data here' })
  await expect(banner).toBeVisible({ timeout: 10_000 })
  await expect(banner.getByRole('button', { name: 'Reload' })).toBeVisible()
})
