/**
 * Finished days are scored from habit logs alone: every committed habit done wins, any left undone
 * loses, nothing due is not scored. The money line and the evening review play no part.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import { applyVerdictRule, getDay, pauseDay, scoreFinishedDays, VERDICT_RULE_VERSION } from './days'
import { createHabit, toggleBooleanLog } from './habits'
import { ensureSettings } from './settings'
import { lifeDayId, saveDay } from './store'
import { freshLifeDb, setCreatedAt } from './testHarness'

const TODAY = todayISODate()
const MORNING = new Date(`${TODAY}T09:00:00`)
const ago = (n: number) => shiftISODate(TODAY, -n)

describe('scoreFinishedDays', () => {
  beforeAll(async () => {
    const db = freshLifeDb()
    // The device's first day on record, before any habit existed: nothing due.
    await saveDay({ date: ago(6), nonNegotiables: [], safeToSpendPaise: 0, misses: [] })
    const water = await createHabit({
      name: 'Water',
      type: 'boolean',
      frequency: { type: 'daily' },
    })
    await setCreatedAt(db, water, `${ago(5)}T08:00:00.000Z`)
    for (const n of [4, 3]) await toggleBooleanLog(water, ago(n))
    // Heavy spending and no review must not matter.
    await saveDay({ date: ago(4), nonNegotiables: [], safeToSpendPaise: 100, misses: [] })
    await pauseDay(ago(2), 'sick')
    await scoreFinishedDays(TODAY, MORNING)
  })

  it('wins a day whose habits were all done, with no review and any spending', async () => {
    expect((await getDay(ago(4)))?.verdict).toBe('won')
    expect((await getDay(ago(3)))?.verdict).toBe('won')
  })

  it('loses a day with a habit left undone once its grace window has closed', async () => {
    expect(await getDay(ago(5))).toMatchObject({ verdict: 'lost', verdictReason: 'habit missed' })
  })

  it('leaves an incomplete day pending while it is still in grace', async () => {
    // Yesterday's habit is not logged yet: no verdict, so it can still be logged late.
    expect((await getDay(ago(1)))?.verdict).toBeUndefined()
  })

  it('does not score a day with nothing due, and leaves a paused day alone', async () => {
    expect(await getDay(ago(6))).toMatchObject({ unscored: true })
    expect((await getDay(ago(6)))?.verdict).toBeUndefined()
    const paused = await getDay(ago(2))
    expect(paused?.paused).toBe('sick')
    expect(paused?.verdict).toBeUndefined()
  })

  it('never touches today', async () => {
    expect((await getDay(TODAY))?.verdict).toBeUndefined()
  })
})

describe('applyVerdictRule: the one-time rescore', () => {
  let db: TrackerDB
  let changed = 0
  beforeAll(async () => {
    db = freshLifeDb()
    const water = await createHabit({
      name: 'Water',
      type: 'boolean',
      frequency: { type: 'daily' },
    })
    await setCreatedAt(db, water, `${ago(4)}T08:00:00.000Z`)
    await toggleBooleanLog(water, ago(3))
    await toggleBooleanLog(water, ago(1))
    // Verdicts from the old rule: lost on money, lost for no review, and a won day with the habit undone.
    const old = (date: string, rest: Partial<Parameters<typeof saveDay>[0]>) =>
      saveDay({ date, nonNegotiables: [], safeToSpendPaise: 0, misses: [], ...rest })
    await old(ago(3), { safeToSpendPaise: 100, verdict: 'lost', verdictReason: 'overspend' })
    await old(ago(2), { nonNegotiables: [{ id: 'n', text: 'Ship', done: true }], verdict: 'won' })
    await old(ago(1), { verdict: 'lost', verdictReason: 'no review' })
    await old(ago(5), { verdict: 'won' })
    await pauseDay(ago(4), 'travel')
    changed = await applyVerdictRule(TODAY)
  })

  it('re-scores past days by habits alone', async () => {
    expect(await getDay(ago(3))).toMatchObject({
      verdict: 'won',
      priorVerdict: { verdict: 'lost', reason: 'overspend' },
    })
    // Habit undone, never reviewed, still in grace: pending rather than lost.
    expect((await getDay(ago(2)))?.verdict).toBeUndefined()
    expect((await getDay(ago(1)))?.verdict).toBe('won')
  })

  it('unscores a day from before any habit existed, and leaves a paused day alone', async () => {
    expect(await getDay(ago(5))).toMatchObject({ unscored: true })
    expect((await getDay(ago(5)))?.verdict).toBeUndefined()
    expect((await getDay(ago(4)))?.paused).toBe('travel')
  })

  it('reports the changes, records the rule version, and does not run again', async () => {
    expect(changed).toBe(4)
    expect((await ensureSettings()).verdictRule).toBe(VERDICT_RULE_VERSION)
    await db.life_day.update(lifeDayId(ago(3)), { verdict: 'lost' })
    expect(await applyVerdictRule(TODAY)).toBe(0)
    // Days still in grace are re-decided from their logs on every launch.
    expect((await getDay(ago(3)))?.verdict).toBe('won')
  })
})
