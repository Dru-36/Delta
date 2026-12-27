/**
 * Phone times: when the phone was first unlocked in the morning and last used at night, for habits
 * with the `phone_times` source. MacroDroid sends one message a day with the first unlock after
 * 04:00 ("up=08:12;down=22:40") to the owner's capture inbox. It answers two dates: that morning,
 * and the night of the day before.
 *
 * Times are minutes from midnight of the date they belong to, so 00:30 that night is 1470.
 * They are kept in the device-local meta table; every device collects them from the inbox itself.
 */
import Dexie from 'dexie'
import type { RawAlert } from '../features/finance/capture/inbox'
import type { HabitAutoPart } from '../features/habits/types'
import { shiftISODate } from '../shared/lib/dates'
import { toISODate } from '../shared/lib/money'
import { lifeDb } from './store'

export const DEFAULT_UP_BY = '08:30'
export const DEFAULT_DOWN_BY = '23:00'

const META_KEY = 'phoneTimes'
const DAY = 24 * 60
/** Days kept on the device: more than the grace window and last month's insights need. */
const KEEP_DAYS = 90

export interface PhoneTimes {
  /** First unlock that morning. */
  up?: number
  /** Last use that night; over 1440 is after midnight. */
  down?: number
}

export type PhoneTimesByDate = Record<string, PhoneTimes>

/** "8:05" as minutes from midnight, or null when it isn't a time. */
export function clockMinutes(text: string | undefined): number | null {
  const m = /^\s*(\d{1,2}):(\d{1,2})\s*$/.exec(text ?? '')
  if (!m) return null
  const [h, min] = [Number(m[1]), Number(m[2])]
  return h < 24 && min < 60 ? h * 60 + min : null
}

/** 1470 as "00:30". */
export function clockText(minutes: number): string {
  const m = ((minutes % DAY) + DAY) % DAY
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/**
 * The set times, in minutes from the date's midnight: no phone before `up` (the first unlock may be
 * any time from then on), and none after `down`.
 */
export function phoneLimits(part: HabitAutoPart): { up: number; down: number } {
  const up = clockMinutes(part.upBy) ?? (clockMinutes(DEFAULT_UP_BY) as number)
  const down = clockMinutes(part.downBy) ?? (clockMinutes(DEFAULT_DOWN_BY) as number)
  return { up, down: down < DAY / 2 ? down + DAY : down }
}

/** Whether both times are kept: false as soon as one is broken, null while one is still unknown. */
export function phoneMet(part: HabitAutoPart, times: PhoneTimes | undefined): boolean | null {
  const limit = phoneLimits(part)
  const { up, down } = times ?? {}
  if ((up !== undefined && up < limit.up) || (down !== undefined && down > limit.down)) return false
  return up !== undefined && down !== undefined ? true : null
}

/** Reads the inbox's phone messages into times by date. The first message of a morning counts. */
export function readPhoneTimes(alerts: RawAlert[]): PhoneTimesByDate {
  const out: PhoneTimesByDate = {}
  const mornings = new Set<string>()
  const sorted = alerts
    .filter((a) => a.source === 'phone')
    .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
  for (const alert of sorted) {
    const received = new Date(alert.receivedAt)
    const up = clockMinutes(/\bup=([\d: ]+)/.exec(alert.text)?.[1])
    if (up === null || Number.isNaN(received.getTime())) continue
    // Sent late, after midnight: a time still ahead of the clock was the day before's.
    const ahead = up > received.getHours() * 60 + received.getMinutes() + 5
    const date = shiftISODate(toISODate(received), ahead ? -1 : 0)
    if (mornings.has(date)) continue
    mornings.add(date)
    out[date] = { ...out[date], up }
    const down = clockMinutes(/\bdown=([\d: ]+)/.exec(alert.text)?.[1])
    if (down === null) continue
    // Last use was before this unlock: earlier on the clock is after midnight, later is the evening.
    const eve = shiftISODate(date, -1)
    out[eve] = { ...out[eve], down: down <= up ? down + DAY : down }
  }
  return out
}

let cached: PhoneTimesByDate = {}
const listeners = new Set<() => void>()

/** Called after new times are saved. */
export function onPhoneTimes(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Every date's times. meta is outside the repo's transactions (see lastFitbitSync), so inside one
 * this returns what was last read or saved outside it.
 */
export async function phoneTimes(): Promise<PhoneTimesByDate> {
  if (Dexie.currentTransaction) return cached
  const row = await lifeDb()
    .meta.get(META_KEY)
    .catch(() => undefined)
  cached = (row?.value as PhoneTimesByDate | undefined) ?? {}
  return cached
}

/** Saves the phone messages among freshly collected alerts. Returns whether anything was new. */
export async function savePhoneTimes(alerts: RawAlert[], now: Date = new Date()): Promise<boolean> {
  const found = readPhoneTimes(alerts)
  if (Object.keys(found).length === 0) return false
  const before = await phoneTimes()
  const oldest = shiftISODate(toISODate(now), -KEEP_DAYS)
  const next: PhoneTimesByDate = {}
  for (const date of [...new Set([...Object.keys(before), ...Object.keys(found)])].sort())
    if (date >= oldest) next[date] = { ...before[date], ...found[date] }
  if (JSON.stringify(next) === JSON.stringify(before)) return false
  await lifeDb().meta.put({ key: META_KEY, value: next })
  cached = next
  listeners.forEach((listener) => listener())
  return true
}
