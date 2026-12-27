import { beforeEach, describe, expect, it, vi } from 'vitest'
import source from '../../../public/capture-inbox.txt?raw'
import type { RawAlert } from '../features/finance/capture/inbox'
import { collectPhoneUse } from './autoTicks'
import { captureSnapshot, refreshCapture, resetCapture } from './moneyCapture'
import { createHabit } from './habits'
import { mergeSessions, phoneDay, phoneUse, readPhoneUse, savePhoneUse } from './phoneUse'
import { updateSettings } from './settings'
import { freshLifeDb } from './testHarness'

const local = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00`)
let n = 0
const sent = (date: string, hhmm: string, log: string, source = 'phone'): RawAlert => ({
  id: `u${n++}`,
  receivedAt: local(date, hhmm).toISOString(),
  source,
  sender: 'macrodroid',
  text: `log=${log}`,
})

describe('readPhoneUse', () => {
  it('reads finished sessions and the one in progress', () => {
    const use = readPhoneUse([sent('2026-12-24', '09:14', '24 08:05-08:08,24 8:27-8:32,24 09:14-')])
    expect(use.days).toEqual({
      '2026-12-24': [
        [485, 488],
        [507, 512],
        [554, null],
      ],
    })
    expect(use.asOf).toBe(local('2026-12-24', '09:14').toISOString())
  })
  it('gives the hours before 04:00 to the night before', () => {
    const use = readPhoneUse([
      sent('2026-12-25', '08:05', '24 23:50-00:10,25 00:20-00:41,25 03:58-04:02,25 08:05-'),
    ])
    expect(use.days).toEqual({
      '2026-12-24': [
        [1430, 1450],
        [1460, 1481],
        [1678, 1682],
      ],
      '2026-12-25': [[485, null]],
    })
  })
  it('counts a session sent twice once, and closes the open one', () => {
    const use = readPhoneUse([
      sent('2026-12-24', '09:14', '24 08:05-08:08,24 09:14-'),
      sent('2026-12-24', '10:02', '24 08:05-08:08,24 09:14-09:20,24 10:02-'),
    ])
    expect(use.days['2026-12-24']).toEqual([
      [485, 488],
      [554, 560],
      [602, null],
    ])
  })
  it('keeps two unlocks within one minute', () => {
    const twice = readPhoneUse([sent('2026-12-24', '10:00', '24 08:05-08:05,24 08:05-08:05')])
    expect(twice.days['2026-12-24']).toHaveLength(2)
  })
  it('finds the month for a list held back over the month end', () => {
    const use = readPhoneUse([sent('2026-12-01', '09:00', '30 21:00-21:10,1 09:00-')])
    expect(Object.keys(use.days)).toEqual(['2026-11-30', '2026-12-01'])
  })
  it('skips broken entries, the morning message and money alerts', () => {
    const use = readPhoneUse([
      sent('2026-12-24', '09:00', ' -23:10,24 25:00-26:00,,24 08:05-08:08,'),
      { ...sent('2026-12-24', '09:00', ''), text: 'up=08:05;down=22:40' },
      sent('2026-12-24', '09:00', '24 07:00-07:10', 'sms'),
    ])
    expect(use.days).toEqual({ '2026-12-24': [[485, 488]] })
  })
})

describe('mergeSessions', () => {
  it('is the same whichever list comes first', () => {
    const a: [number, number | null][] = [
      [485, 488],
      [554, null],
    ]
    const b: [number, number | null][] = [[554, 560]]
    expect(mergeSessions(a, b)).toEqual(mergeSessions(b, a))
  })
})

describe('phoneDay', () => {
  it('turns at 04:00', () => {
    expect(phoneDay(local('2026-12-25', '03:59'))).toBe('2026-12-24')
    expect(phoneDay(local('2026-12-25', '04:00'))).toBe('2026-12-25')
  })
})

describe('collecting', () => {
  const now = local('2026-12-24', '10:05')
  beforeEach(() => {
    freshLifeDb()
    resetCapture()
  })

  it('saves what the inbox brings, adds to it, and keeps it out of Money', async () => {
    const count = await refreshCapture('https://example.test', async () => [
      sent('2026-12-24', '09:14', '24 08:05-08:08,24 09:14-'),
    ])
    expect(count).toBe(0)
    expect(captureSnapshot().alerts).toEqual([])
    const more = sent('2026-12-24', '10:02', '24 09:14-09:20,24 10:02-')
    expect(await savePhoneUse([more], now)).toBe(true)
    expect(await savePhoneUse([more], now)).toBe(false)
    expect((await phoneUse()).days['2026-12-24']).toHaveLength(3)
  })
  it('drops days older than the inbox keeps', async () => {
    await savePhoneUse([sent('2026-08-01', '09:00', '1 08:00-08:10')], local('2026-08-01', '09:00'))
    await savePhoneUse([sent('2026-12-24', '09:00', '24 08:00-08:10')], now)
    expect(Object.keys((await phoneUse()).days)).toEqual(['2026-12-24'])
  })
  it('asks only with a link and a reason, and not again once this hour is in', async () => {
    const refresh = vi.fn(async () => {
      await savePhoneUse([sent('2026-12-24', '10:02', '24 10:02-')], now)
    })
    expect(await collectPhoneUse(now, refresh)).toBe(false) // no link
    await updateSettings({ captureUrl: 'https://example.test' })
    expect(await collectPhoneUse(now, refresh)).toBe(false) // nothing sent yet, and no habit needs it
    expect(refresh).not.toHaveBeenCalled()
    await createHabit({
      name: 'Anchor',
      type: 'boolean',
      frequency: { type: 'daily' },
      auto: { source: 'phone_times', upBy: '08:30', downBy: '23:00' },
    })
    expect(await collectPhoneUse(now, refresh)).toBe(true)
    expect(await collectPhoneUse(now, refresh)).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(1)
    await collectPhoneUse(local('2026-12-24', '11:01'), refresh)
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})

describe('the inbox script', () => {
  const rows: unknown[][] = []
  const service = {
    getScriptProperties: () => ({ getProperty: (k: string) => (k === 'TOKEN' ? 'secret' : 'id') }),
  }
  const globals = {
    PropertiesService: service,
    SpreadsheetApp: {
      openById: () => ({ getSheetByName: () => ({ appendRow: (r: unknown[]) => rows.push(r) }) }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text: string) => ({ setMimeType: () => JSON.parse(text) as unknown }),
    },
    Utilities: { getUuid: () => 'row' },
  }
  const doPost = new Function(...Object.keys(globals), `${source}\nreturn doPost`)(
    ...Object.values(globals),
  ) as (e: { parameter: Record<string, string> }) => { ok: boolean }
  const post = (parameter: Record<string, string>) =>
    doPost({ parameter: { token: 'secret', ...parameter } })

  it('stores a list Delta can read, and refuses anything else', () => {
    rows.length = 0
    expect(post({ kind: 'use', log: '24 08:05-08:08,24 08:27-' }).ok).toBe(true)
    expect(rows[0]?.slice(2)).toEqual(['phone', 'macrodroid', 'log=24 08:05-08:08,24 08:27-'])
    expect(post({ kind: 'use', log: 'hello' }).ok).toBe(false)
    expect(post({ kind: 'use', log: '' }).ok).toBe(false)
    expect(post({ kind: 'use', log: '24 08:05-', token: 'wrong' }).ok).toBe(false)
    expect(rows).toHaveLength(1)
  })
  it('still takes the morning message', () => {
    rows.length = 0
    expect(post({ kind: 'phone', up: '08:12', down: '22:40' }).ok).toBe(true)
    expect(rows[0]?.[4]).toBe('up=08:12;down=22:40')
  })
})
