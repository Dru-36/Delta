import { expect, test, type Page } from '@playwright/test'
import { IDS, seedSentence, TODAY } from './sentenceSeed'

/*
 * The evening review's one sentence: habits are marked with ✕ / ✓, one
 * optional reason covers every miss, the guess comes from last night's sleep, a miss with no reason
 * is kept as "Not said", and a habit's page reads the month as "Why it slipped". Every row is
 * synthetic and seeded into this browser's own database; the clock is fixed inside the review window.
 */

const sentence = (page: Page) => page.getByTestId('review-sentence')

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T21:00:00`))
})

test('two misses share one sentence, guessed from a short night, and the guess can change', async ({
  page,
}) => {
  await seedSentence(page, 310)
  await page.goto('/review')
  await expect(page.getByRole('heading', { level: 1, name: 'Close the day' })).toBeVisible()
  await expect(page.getByText('Saturday 19 December')).toBeVisible()
  await expect(sentence(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'Read 20 min, missed' }).click()
  await page.getByRole('button', { name: 'Stretch, missed' }).click()
  await page.getByRole('button', { name: 'Walk 30 min, done' }).click()
  await expect(page.getByRole('button', { name: 'Stretch, missed' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await expect(sentence(page)).toHaveText('Missed Read 20 min and Stretch because I slept badly.')
  await expect(page.getByText('Guessed from 5h 10m of sleep. Tap another to change.')).toBeVisible()
  const chips = page.getByRole('group', { name: 'Reason' })
  await expect(chips.getByRole('button').first()).toHaveText('Slept badly')
  await expect(chips.getByRole('button', { name: 'Slept badly' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  // A different chip replaces it; the source line goes.
  await chips.getByRole('button', { name: 'Worked late' }).click()
  await expect(sentence(page)).toHaveText('Missed Read 20 min and Stretch because I worked late.')
  await expect(page.getByText(/Guessed from/)).toHaveCount(0)
  await expect(chips.getByRole('button', { name: 'Slept badly' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )

  // Tapping it again clears it: a placeholder question, and the day still closes.
  await chips.getByRole('button', { name: 'Worked late' }).click()
  await expect(sentence(page)).toHaveText('Missed Read 20 min and Stretch. What got in the way?')
  // Unticking a miss takes the habit out of the sentence.
  await page.getByRole('button', { name: 'Stretch, missed' }).click()
  await expect(sentence(page)).toHaveText('Missed Read 20 min. What got in the way?')
})

test('closing without a reason counts as Not said in Record, Ask and the habit page', async ({
  page,
}) => {
  await seedSentence(page, 470)
  await page.goto('/review')
  await page.getByRole('button', { name: 'Read 20 min, missed' }).click()
  await page.getByRole('button', { name: 'Stretch, done' }).click()
  await page.getByRole('button', { name: 'Walk 30 min, done' }).click()
  // Full night, no night out: the usual reason for Read (one said, slept badly) needs two, so no guess.
  await expect(sentence(page)).toHaveText('Missed Read 20 min. What got in the way?')
  await expect(page.getByText(/Guessed from/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Close the day', exact: true }).click()
  await expect(
    page.getByRole('region', { name: 'Day verdict' }).getByText('Day lost'),
  ).toBeVisible()

  await page.goto('/record')
  const why = page.getByRole('region', { name: 'Why days were lost' })
  await expect(why).toContainText('Not said')

  await page.goto('/')
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  const ask = page.getByRole('dialog', { name: 'Ask' })
  await ask.getByLabel('Your question').fill('Why do I miss Read 20 min?')
  await ask.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(ask).toContainText('Not said')
  await expect(ask).toContainText(/with no reason said counted apart/)

  await page.goto(`/habits?habit=${IDS.read}`)
  const slipped = page.getByRole('region', { name: 'Why it slipped' })
  await expect(slipped).toBeVisible()
  await expect(slipped).toContainText('Mostly short nights.')
  await expect(slipped).toContainText('of misses came after under 6 hours of sleep (2 of 3).')
  await expect(slipped).toContainText('Not said 2')
  await expect(slipped).toContainText('Slept badly 1')
})

test('a habit is set aside without a long press, and the kind can change', async ({ page }) => {
  await seedSentence(page, 470)
  await page.goto('/review')
  const aside = page.getByRole('button', { name: 'Walk 30 min, set aside' })
  await aside.click()
  await expect(aside).toHaveAttribute('aria-pressed', 'true')
  const row = page.getByRole('listitem').filter({ hasText: 'Walk 30 min' })
  await expect(row).toContainText('Set aside · Rest')
  await row.getByRole('button', { name: 'Sick' }).click()
  await expect(row).toContainText('Set aside · Sick')
  await page.getByRole('button', { name: 'Read 20 min, done' }).click()
  await page.getByRole('button', { name: 'Stretch, done' }).click()
  await page.getByRole('button', { name: 'Close the day', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Day verdict' }).getByText('Day won')).toBeVisible()
})

test('a long press on a habit sets it aside too', async ({ page }) => {
  await seedSentence(page, 470)
  await page.goto('/review')
  const name = page.getByText('Stretch', { exact: true })
  const box = (await name.boundingBox())!
  await page.mouse.move(box.x + 4, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(600)
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Stretch, set aside' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})
