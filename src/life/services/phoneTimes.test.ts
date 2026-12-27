import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrackerDB } from '../../db/db'
import type { RawAlert } from '../features/finance/capture/inbox'
import type { HabitAuto } from '../features/habits/types'
import { autoState, type DayFacts } from './autoFacts'
import { collectPhoneTimes, evaluateAutoHabits } from './autoTicks'
import { closeDayReview, getDay, habitScore, scoreFinishedDays } from './days'
import { createHabit, toggleBooleanLog } from './habits'
import { captureSnapshot, refreshCapture } from './moneyCapture'
import { clockMinutes, phoneMet, phoneTimes, readPhoneTimes, savePhoneTimes } from './phoneTimes'
import { updateSettings } from './settings'
import { allLogs, saveDay } from './store'
import { freshLifeDb, setCreatedAt } from './testHarness'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'

const local = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00`)
let n = 0
const sent = (date: string, hhmm: string, text: string, source = 'phone'): RawAlert => ({
  id: `p${n++}`,
  receivedAt: local(date, hhmm).toISOString(),
  source,
  sender: 'macrodroid',
  text,
})
const AUTO: HabitAuto = { source: 'phone_times', upBy: '08:30', downBy: '23:00' }

describe('readPhoneTimes', () => {
  it('gives the morning to its date and last use to the night before', () => {
    expect(readPhoneTimes([sent('2026-12-25', '08:12', 'up=08:12;down=22:40')])).toEqual({
      '2026-12-24': { down: 22 * 60 + 40 },
      '2026-12-25': { up: 492 },
    })
  })
  it('puts a last use after midnight past 24 hours', () => {
    expect(readPhoneTimes([sent('2026-12-25', '08:12', 'up=8:12;down=0:5')])['2026-12-24']).toEqual(
      {
        down: 1445,
      },
    )
  })
  it('keeps the first message of a morning, whatever order they come in', () => {
    const out = readPhoneTimes([
      sent('2026-12-25', '09:30', 'up=09:30;down=08:20'),
      sent('2026-12-25', '08:12', 'up=08:12;down=22:40'),
    ])
    expect(out['2026-12-25']?.up).toBe(492)
    expect(out['2026-12-24']?.down).toBe(1360)
  })
  it('dates a message that was delayed past midnight to the morning it describes', () => {
    const out = readPhoneTimes([sent('2026-12-26', '00:20', 'up=08:12;down=22:40')])
    expect(out['2026-12-25']?.up).toBe(492)
  })
  it('ignores money alerts and nonsense, and takes a morning with no last use', () => {
    expect(
      readPhoneTimes([
        sent('2026-12-25', '08:12', 'up=08:12;down=22:40', 'sms'),
        sent('2026-12-25', '08:12', 'up=25:99'),
        sent('2026-12-24', '07:00', 'up=07:00'),
      ]),
    ).toEqual({ '2026-12-24': { up: 420 } })
  })
  it('reads only real clock times', () => {
    expect([clockMinutes('8:5'), clockMinutes('24:00'), clockMinutes('')]).toEqual([
      485,
      null,
      null,
    ])
  })
})

describe('phoneMet', () => {
  it('needs both times, to the minute', () => {
    expect(phoneMet(AUTO, { up: 510, down: 1380 })).toBe(true)
    expect(phoneMet(AUTO, { up: 509, down: 1380 })).toBe(false)
    expect(phoneMet(AUTO, { up: 510, down: 1381 })).toBe(false)
    expect(phoneMet(AUTO, { up: 510 })).toBeNull()
    expect(phoneMet(AUTO, undefined)).toBeNull()
  })
  it('keeps the morning however late the first unlock is', () => {
    expect(phoneMet(AUTO, { up: 679, down: 1380 })).toBe(true)
    expect(phoneMet(AUTO, { up: 679 })).toBeNull()
  })
  it('reads a set time before noon as after midnight', () => {
    const late: HabitAuto = { ...AUTO, downBy: '01:00' }
    expect(phoneMet(late, { up: 540, down: 1500 })).toBe(true)
    expect(phoneMet(late, { up: 540, down: 1501 })).toBe(false)
  })
})

describe('autoState', () => {
  const state = (phone: DayFacts['phone'], now: Date) =>
    autoState({
      auto: AUTO,
      facts: {
        workout: false,
        asleepMinutes: null,
        steps: null,
        proteinG: null,
        spentCategoryIds: new Set(),
        phone,
      },
      goals: { stepsGoal: 1, proteinGoal: null },
      date: '2026-12-24',
      now,
      fitbitFinalAt: null,
    })
  it('waits past 1 AM for the morning message, then settles', () => {
    const morning = local('2026-12-25', '08:12')
    expect(state({ up: 552 }, local('2026-12-24', '21:00'))).toBe('waiting')
    expect(state({ up: 552 }, morning)).toBe('waiting')
    expect(state({ up: 552, down: 1360 }, morning)).toBe('met')
    expect(state({ up: 552, down: 1450 }, morning)).toBe('missed')
  })
  it('settles an early morning at 1 AM without waiting for the night', () => {
    expect(state({ up: 480 }, local('2026-12-24', '21:00'))).toBe('waiting')
    expect(state({ up: 480 }, local('2026-12-25', '01:30'))).toBe('missed')
  })
})

describe('a day with a phone-times habit', () => {
  const today = todayISODate()
  const yesterday = shiftISODate(today, -1)
  const morning = local(today, '08:12')
  let db: TrackerDB
  let id: string

  beforeEach(async () => {
    db = freshLifeDb()
    id = await createHabit({
      name: 'Anchor',
      type: 'boolean',
      frequency: { type: 'daily' },
      auto: AUTO,
    })
    await setCreatedAt(db, id, `${shiftISODate(today, -8)}T08:00:00.000Z`)
    for (let back = 8; back >= 2; back -= 1)
      await saveDay({
        date: shiftISODate(today, -back),
        nonNegotiables: [],
        safeToSpendPaise: 0,
        misses: [],
        verdict: 'won',
      })
    await savePhoneTimes([sent(yesterday, '09:00', 'up=09:00;down=22:00')])
  })

  it('stays open after the review, and is won when the morning message arrives', async () => {
    const score = await habitScore(yesterday, morning)
    expect(score.autoWaiting).toBe(1)
    const closed = await closeDayReview({
      date: yesterday,
      nonNegotiables: [],
      misses: [],
      habitsDue: 1,
      habitsDone: 0,
      autoWaiting: 1,
    })
    expect(closed.verdict).toBeUndefined()
    await scoreFinishedDays(today, morning)
    expect((await getDay(yesterday))?.verdict).toBeUndefined()

    await savePhoneTimes([sent(today, '08:12', 'up=08:12;down=22:40')])
    await evaluateAutoHabits(undefined, today)
    expect((await getDay(yesterday))?.verdict).toBe('won')
  })

  it('is lost in the morning when the phone was used too late', async () => {
    await savePhoneTimes([sent(today, '08:12', 'up=08:12;down=00:30')])
    await evaluateAutoHabits(undefined, today)
    await scoreFinishedDays(today, morning)
    expect(await getDay(yesterday)).toMatchObject({
      verdict: 'lost',
      verdictReason: 'auto habit missed',
    })
    // A tap still wins.
    await toggleBooleanLog(id, yesterday)
    expect((await getDay(yesterday))?.verdict).toBe('won')
  })

  it('never overrides a tap', async () => {
    await toggleBooleanLog(id, yesterday)
    await toggleBooleanLog(id, yesterday)
    await savePhoneTimes([sent(today, '08:12', 'up=08:12;down=22:40')])
    await evaluateAutoHabits(undefined, today)
    const log = (await allLogs()).find((l) => l.date === yesterday)
    expect(log?.completed ?? false).toBe(false)
  })

  it('collects only when a habit needs it, from 04:00, until the message is in', async () => {
    const refresh = vi.fn(async () => {
      await savePhoneTimes([sent(today, '08:12', 'up=08:12;down=22:40')])
    })
    await collectPhoneTimes(morning, refresh)
    expect(refresh).not.toHaveBeenCalled() // no inbox link yet
    await updateSettings({ captureUrl: 'https://example.test' })
    await collectPhoneTimes(local(today, '03:00'), refresh)
    expect(refresh).not.toHaveBeenCalled()
    expect(await collectPhoneTimes(morning, refresh)).toBe(false)
    expect(await collectPhoneTimes(morning, refresh)).toBe(false)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('keeps phone messages out of the money inbox', async () => {
    const count = await refreshCapture('https://example.test', async () => [
      sent(today, '08:12', 'up=08:12;down=22:40'),
      sent(today, '09:00', 'INR 10 debited', 'sms'),
    ])
    expect(count).toBe(1)
    expect(captureSnapshot().alerts.map((a) => a.source)).toEqual(['sms'])
    expect((await phoneTimes())[today]?.up).toBe(492)
  })
})
