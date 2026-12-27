/** Today is won the moment its last habit is ticked, and open again if that tick is taken back. */
import { beforeAll, describe, expect, it } from 'vitest'
import { todayISODate } from '../shared/lib/money'
import { getDay } from './days'
import { createHabit, toggleBooleanLog } from './habits'
import { freshLifeDb } from './testHarness'

const TODAY = todayISODate()

describe('winning today', () => {
  let a = ''
  let b = ''
  beforeAll(async () => {
    freshLifeDb()
    a = await createHabit({ name: 'A', type: 'boolean', frequency: { type: 'daily' } })
    b = await createHabit({ name: 'B', type: 'boolean', frequency: { type: 'daily' } })
  })

  it('stays open while something due is not done', async () => {
    await toggleBooleanLog(a)
    expect((await getDay(TODAY))?.verdict).toBeUndefined()
  })

  it('is won when the last one is ticked', async () => {
    await toggleBooleanLog(b)
    expect((await getDay(TODAY))?.verdict).toBe('won')
  })

  it('is open again when a tick is taken back', async () => {
    await toggleBooleanLog(b)
    expect((await getDay(TODAY))?.verdict).toBeUndefined()
  })
})
