import { expect, test } from '@playwright/test'
import { arcFixtureV3 } from '../../src/life/services/arcImport.fixture'

test('import an Arc backup, every check matches, and the money and habits appear', async ({
  page,
}) => {
  await page.goto('/settings')
  await page.getByRole('link', { name: /Import from Arc/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Import from Arc' })).toBeVisible()

  await page.getByLabel('Arc backup file').setInputFiles({
    name: 'lifeledger-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(arcFixtureV3())),
  })
  const preview = page.getByRole('region', { name: 'Preview' })
  await expect(preview).toContainText('Exported 20 Oct 2026')
  await expect(preview.getByRole('row', { name: /Entries/ })).toContainText('5')
  await expect(preview.getByRole('row', { name: /Habit days/ })).toContainText('4')

  await page.getByRole('button', { name: 'Import' }).click()
  await expect(page.getByRole('region', { name: 'Result' })).toContainText(
    'Every check matches Arc.',
  )
  const checks = page.getByRole('region', { name: 'Checks' })
  await expect(checks).toContainText('Balance · Test bank')
  await expect(checks).not.toContainText('No match')

  // A second pick of the same file has nothing left to do.
  await page.goto('/settings/arc-import')
  await page.getByLabel('Arc backup file').setInputFiles({
    name: 'lifeledger-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(arcFixtureV3())),
  })
  await expect(page.getByText('Everything in this file is already in Delta.')).toBeVisible()

  await page.goto('/money/accounts')
  const accounts = page.getByRole('region', { name: 'Accounts' })
  await expect(accounts).toContainText('Test bank')
  await expect(accounts).toContainText('₹11,250')

  await page.goto('/habits')
  await expect(page.getByText('Read', { exact: true }).first()).toBeVisible()
})

test('a file that is not an Arc backup is refused with a reason', async ({ page }) => {
  await page.goto('/settings/arc-import')
  await page.getByLabel('Arc backup file').setInputFiles({
    name: 'other.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"something-else"}'),
  })
  await expect(page.getByRole('alert')).toContainText('not an Arc backup')
})
