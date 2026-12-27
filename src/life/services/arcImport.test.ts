/** The one-time Arc import: parse, plan, write, verify. Synthetic backups only. */
import { beforeEach, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import {
  parseArcBackup,
  planArcImport,
  readExisting,
  runArcImport,
  sameValue,
  verifyArcImport,
  type ParsedArcBackup,
} from './arcImport'
import { arcFixtureV2, arcFixtureV3 } from './arcImport.fixture'
import { budgetMonthId } from './moneyData'
import { checkinBlockId } from './plan'
import { reviewId } from './record'
import { LIFE_SETTINGS_ID, habitLogId, lifeDayId, lifeRepo, saveDay, saveHabitLog } from './store'
import { freshLifeDb } from './testHarness'

function parsed(json: unknown = arcFixtureV3()): ParsedArcBackup {
  const result = parseArcBackup(json)
  if (!result.ok) throw new Error(result.errors.join(' '))
  return result.backup
}

async function importAll(backup: ParsedArcBackup) {
  const plan = planArcImport(backup, await readExisting())
  await runArcImport(plan)
  return plan
}

describe('sameValue', () => {
  it('treats the server’s timestamp formats as the instant they name', () => {
    const arc = '2026-09-07T17:46:50.931Z'
    expect(sameValue(arc, '2026-09-07 17:46:50.931+00')).toBe(true)
    expect(sameValue(arc, '2026-09-07T17:46:50.931+00:00')).toBe(true)
    expect(sameValue('2026-09-07T17:46:50.930Z', '2026-09-07 17:46:50.93+00')).toBe(true)
    expect(sameValue(arc, '2026-09-07T23:16:50.931+05:30')).toBe(true)
    expect(sameValue(arc, '2026-09-07T17:46:50.932Z')).toBe(false)
    expect(sameValue('2026-09-07', '2026-09-07 00:00:00+00')).toBe(false)
  })
})

describe('parseArcBackup', () => {
  it('maps every table, merging duplicates as Arc does', () => {
    const backup = parsed()
    const counts = Object.fromEntries(Object.entries(backup.rows).map(([t, r]) => [t, r.length]))
    expect(counts).toEqual({
      life_settings: 1,
      account: 2,
      money_category: 2,
      budget_month: 2,
      money_transaction: 5,
      goal: 1,
      habit: 2,
      habit_log: 4,
      life_day: 3,
      plan_block: 2,
      life_review: 1,
    })
    expect(backup.notes.some((n) => n.includes('duplicate budget month'))).toBe(true)
    // Of the two logs for 1 Oct, the later one (done) is kept.
    const first = backup.rows.habit_log.find((r) => r.key === 'hbtRead|2026-10-01')
    expect(first?.columns.completed).toBe(true)
    expect(backup.rows.budget_month.find((r) => r.key === 'ctgFood|2026|9')?.columns.amount).toBe(
      900_000,
    )
  })

  it('strips the Ask key and models and Dexie Cloud fields', () => {
    const backup = parsed()
    const data = backup.rows.life_settings[0]?.columns.data as Record<string, unknown>
    expect(data.creed).toBe('Show up.')
    expect(data).not.toHaveProperty('askKey')
    expect(data).not.toHaveProperty('askModels')
    expect(data).not.toHaveProperty('owner')
    expect(backup.source.settings).not.toHaveProperty('askKey')
    for (const list of Object.values(backup.rows))
      for (const row of list) {
        expect(row.columns).not.toHaveProperty('owner')
        expect(row.columns).not.toHaveProperty('realm_id')
        expect(row.columns).not.toHaveProperty('balance')
      }
  })

  it("uses Delta's deterministic ids for one-per-thing rows and keeps Arc's otherwise", () => {
    const { rows } = parsed()
    expect(rows.account.map((r) => r.id)).toEqual(['accBank1', 'accCard1'])
    expect(rows.habit_log.find((r) => r.key === 'hbtRead|2026-10-02')?.id).toBe(
      habitLogId('hbtRead', '2026-10-02'),
    )
    expect(rows.life_day.map((r) => r.id)).toContain(lifeDayId('2026-10-01'))
    expect(rows.budget_month.map((r) => r.id)).toContain(budgetMonthId('ctgFood', 2026, 9))
    expect(rows.plan_block.map((r) => r.id).sort()).toEqual(
      ['blcPlain', checkinBlockId('2026-10-02', 'hbtMeals', 'ck1')].sort(),
    )
    expect(rows.life_review[0]?.id).toBe(reviewId('week', '2026-W40'))
    expect(rows.life_settings[0]?.id).toBe(LIFE_SETTINGS_ID)
  })

  it('turns legacy numeric ids into prefixed ids, references included', () => {
    const { rows, legacyIds } = parsed(arcFixtureV2())
    expect(legacyIds).toBe(true)
    expect(rows.account[0]?.id).toBe('acc1')
    expect(rows.money_transaction[0]).toMatchObject({
      id: 'trn3',
      columns: { account_id: 'acc1', category_id: 'ctg2' },
    })
    expect(rows.goal[0]).toMatchObject({ id: 'gls5', columns: { linked_account_id: 'acc1' } })
    expect(rows.budget_month[0]?.id).toBe(budgetMonthId('ctg2', 2025, 0))
  })

  it('aborts on any invalid row, listing each problem', () => {
    const json = arcFixtureV3()
    ;(json.transactions as Record<string, unknown>[])[1]!.amount = -5
    ;(json.days as Record<string, unknown>[])[0]!.paused = 'holiday'
    const result = parseArcBackup(json)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toEqual([
      '1 invalid entry (row 2).',
      '1 invalid day record (row 1).',
      'Nothing was imported.',
    ])
  })

  it('refuses a file that is not an Arc backup', () => {
    expect(parseArcBackup({ format: 'other' }).ok).toBe(false)
    expect(parseArcBackup('nope').ok).toBe(false)
    expect(parseArcBackup({ format: 'lifeledger-backup-v3', accounts: [] }).ok).toBe(false)
  })
})

describe('import and verify', () => {
  let db: TrackerDB
  beforeEach(() => {
    db = freshLifeDb()
  })

  it('writes every row with its outbox entry, keeps creation times, and verifies clean', async () => {
    const backup = parsed()
    const plan = await importAll(backup)
    expect(plan.conflicts).toEqual([])
    expect(plan.writes).toBe(25)
    expect(await db.outbox.count()).toBe(25)
    expect((await db.habit.get('hbtRead'))?.created_at).toBe('2026-09-01T06:00:00.000Z')
    expect(await db.habit_log.count()).toBe(4)

    const result = await verifyArcImport(backup)
    expect(result.lines.filter((l) => !l.ok)).toEqual([])
    expect(result.ok).toBe(true)
    const bank = result.lines.find((l) => l.label === 'Balance · Test bank')
    expect(bank).toMatchObject({ ok: true, expected: '₹11,250', got: '₹11,250' })
    expect(bank?.warn).toBeUndefined()
    expect(result.lines.find((l) => l.label === 'Days done · Read')).toMatchObject({
      expected: '2',
      got: '2',
    })
    const settings = (await db.life_settings.get(LIFE_SETTINGS_ID))?.data as Record<string, unknown>
    expect(settings).not.toHaveProperty('askKey')
  })

  it('is idempotent: a second run writes nothing', async () => {
    const backup = parsed()
    await importAll(backup)
    const outbox = await db.outbox.count()
    const again = planArcImport(backup, await readExisting())
    expect(again.writes).toBe(0)
    expect(await runArcImport(again)).toEqual({ written: 0 })
    expect(await db.outbox.count()).toBe(outbox)
    expect((await verifyArcImport(backup)).ok).toBe(true)
  })

  it('imports a legacy v2 file and verifies it', async () => {
    const backup = parsed(arcFixtureV2())
    await importAll(backup)
    const result = await verifyArcImport(backup)
    expect(result.lines.filter((l) => !l.ok)).toEqual([])
  })

  it("lists conflicts, lands on Delta's existing rows, and keeps Delta's own", async () => {
    // Made in Delta before the import: a day for 1 Oct, a log under another id, a habit, a setting.
    await saveDay({ date: '2026-10-01', nonNegotiables: [], safeToSpendPaise: 0, misses: [] })
    await lifeRepo().insert('habit_log', {
      id: 'delta-own-log',
      habit_id: 'hbtRead',
      date: '2026-10-03',
      completed: true,
      excused: null,
      missed: null,
      value: null,
      checkins: null,
      note: null,
      logged_at: '2026-10-03T21:00:00.000Z',
      sample: false,
    })
    await lifeRepo().insert('life_settings', {
      id: LIFE_SETTINGS_ID,
      data: { currency: 'INR', hasSeededDemoData: false, theme: 'delta-only', creed: 'Old' },
    })
    await saveHabitLog({
      habitId: 'delta-habit',
      date: '2026-10-01',
      completed: true,
      loggedAt: '2026-10-01T08:00:00.000Z',
    })

    const backup = parsed()
    const plan = planArcImport(backup, await readExisting())
    const labels = plan.conflicts.map((c) => c.label)
    expect(labels).toContain('Day · 2026-10-01')
    expect(labels).toContain('Settings')
    expect(plan.conflicts.find((c) => c.label === 'Settings')?.fields).toContain('creed')
    expect(plan.counts.habit_log).toMatchObject({ same: 1, new: 3, deltaOnly: 1 })
    await runArcImport(plan)

    // Arc's log for 3 Oct landed on Delta's row for that habit and date: no duplicate.
    expect(
      await db.habit_log.where('[habit_id+date]').equals(['hbtRead', '2026-10-03']).count(),
    ).toBe(1)
    expect(await db.habit_log.where('habit_id').equals('delta-habit').count()).toBe(1)
    const data = (await db.life_settings.get(LIFE_SETTINGS_ID))?.data as Record<string, unknown>
    expect(data).toMatchObject({ theme: 'delta-only', creed: 'Show up.' })

    const result = await verifyArcImport(backup)
    expect(result.lines.filter((l) => !l.ok)).toEqual([])
    expect(result.lines.find((l) => l.label === 'Habit days: rows')?.note).toContain(
      'Delta also holds 1 of its own',
    )
  })

  it("fails when Delta's balance is off, and says which side", async () => {
    const backup = parsed()
    await importAll(backup)
    await lifeRepo().update('account', 'accBank1', { opening_balance: 999_900 })
    const result = await verifyArcImport(backup)
    expect(result.ok).toBe(false)
    const bank = result.lines.find((l) => l.label === 'Balance · Test bank')
    expect(bank).toMatchObject({ ok: false, expected: '₹11,250', got: '₹11,249' })
    expect(bank?.note).toContain('Delta is off')
  })

  it("reports a stored balance that disagrees with Arc's own ledger as Arc's side", async () => {
    const json = arcFixtureV3()
    ;(json.accounts as Record<string, unknown>[])[0]!.balance = 1_000_000
    const backup = parsed(json)
    await importAll(backup)
    const result = await verifyArcImport(backup)
    const bank = result.lines.find((l) => l.label === 'Balance · Test bank')
    expect(bank).toMatchObject({ ok: true, warn: true, expected: '₹11,250', got: '₹11,250' })
    expect(bank?.note).toContain('the stored figure is off')
  })

  it('checks against Arc’s ledger when the file has no stored balance', async () => {
    const json = arcFixtureV3()
    delete (json.accounts as Record<string, unknown>[])[1]!.balance
    const backup = parsed(json)
    await importAll(backup)
    const card = (await verifyArcImport(backup)).lines.find(
      (l) => l.label === 'Balance · Test card',
    )
    expect(card).toMatchObject({ ok: true, expected: '₹220', got: '₹220' })
    expect(card?.note).toContain('no stored balance')
  })
})
