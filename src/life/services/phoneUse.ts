/**
 * Phone use: every time the phone was unlocked and for how long, for the Phone card on Today and
 * its pop-up. MacroDroid keeps a list of sessions and sends it to the owner's capture inbox about
 * once an hour: "log=24 08:05-08:08,24 08:27-", where 24 is the day of the month and an open end is
 * the session in progress. A list that didn't get through is sent again with the next one, so the
 * same session can arrive twice.
 *
 * The phone's day runs from 04:00, like phoneTimes: a session at 00:20 belongs to the night before,
 * as minute 1460. Kept in the device-local meta table; every device collects it from the inbox.
 */
import type { RawAlert } from '../features/finance/capture/inbox'
import { shiftISODate } from '../shared/lib/dates'
import { toISODate } from '../shared/lib/money'
import { clockMinutes } from './phoneTimes'
import { lifeDb } from './store'

const META_KEY = 'phoneUse'
const DAY = 24 * 60
/** The phone's day starts here. */
export const PHONE_DAY_START = 4 * 60
/** Days kept on the device, as many as the inbox holds. */
const KEEP_DAYS = 90

/** Minutes from the date's midnight; the end is null while the session was still going. */
export type PhoneSession = [start: number, end: number | null]

export interface PhoneUse {
  /** Each date's sessions, in order. */
  days: Record<string, PhoneSession[]>
  /** When the newest message was sent, or null before the first one. */
  asOf: string | null
}

const EMPTY: PhoneUse = { days: {}, asOf: null }

/** The date the phone's day belongs to: until 04:00 it is still yesterday. */
export function phoneDay(now: Date): string {
  const early = now.getHours() * 60 + now.getMinutes() < PHONE_DAY_START
  return shiftISODate(toISODate(now), early ? -1 : 0)
}

/** The newest date with this day of the month that isn't after `sent`. */
function dateOf(dayOfMonth: number, minutes: number, sent: Date): string | null {
  const now = sent.getHours() * 60 + sent.getMinutes()
  // The phone's clock may run a little ahead of the inbox's.
  let date = toISODate(sent)
  if (minutes > now + 5) date = shiftISODate(date, -1)
  for (let back = 0; back < 62; back += 1) {
    if (Number(date.slice(8)) === dayOfMonth) return date
    date = shiftISODate(date, -1)
  }
  return null
}

/** One message's sessions, by the phone's day. */
function readLog(text: string, sent: Date): Record<string, PhoneSession[]> {
  const out: Record<string, PhoneSession[]> = {}
  const log = /\blog=([\d:,\- ]*)/.exec(text)?.[1] ?? ''
  for (const entry of log.split(',')) {
    const m = /^\s*(\d{1,2}) (\d{1,2}:\d{1,2})\s*-\s*(\d{1,2}:\d{1,2})?\s*$/.exec(entry)
    const from = clockMinutes(m?.[2])
    if (!m || from === null) continue
    const date = dateOf(Number(m[1]), from, sent)
    if (date === null) continue
    const to = clockMinutes(m[3])
    const shift = from < PHONE_DAY_START ? DAY : 0
    const end = to === null ? null : to + shift + (to < from ? DAY : 0)
    const day = shift ? shiftISODate(date, -1) : date
    ;(out[day] ??= []).push([from + shift, end])
  }
  return out
}

/**
 * Two lists of one day's sessions as one. A session in both counts once; two within the same minute
 * (twice in one list) stay two. An open session gives way to the same one finished.
 */
export function mergeSessions(a: PhoneSession[], b: PhoneSession[]): PhoneSession[] {
  const count = (list: PhoneSession[]) => {
    const seen = new Map<string, number>()
    for (const [start, end] of list)
      if (end !== null) seen.set(`${start}-${end}`, (seen.get(`${start}-${end}`) ?? 0) + 1)
    return seen
  }
  const [inA, inB] = [count(a), count(b)]
  const out: PhoneSession[] = []
  for (const key of new Set([...inA.keys(), ...inB.keys()])) {
    const [start, end] = key.split('-').map(Number) as [number, number]
    const times = Math.max(inA.get(key) ?? 0, inB.get(key) ?? 0)
    for (let i = 0; i < times; i += 1) out.push([start, end])
  }
  const finished = new Set(out.map(([start]) => start))
  for (const start of new Set([...a, ...b].filter(([, end]) => end === null).map(([s]) => s)))
    if (!finished.has(start)) out.push([start, null])
  return out.sort((x, y) => x[0] - y[0] || (x[1] ?? Infinity) - (y[1] ?? Infinity))
}

/** Reads the inbox's phone-use messages. */
export function readPhoneUse(alerts: RawAlert[]): PhoneUse {
  const use: PhoneUse = { days: {}, asOf: null }
  for (const alert of alerts) {
    if (alert.source !== 'phone' || !/\blog=/.test(alert.text)) continue
    const sent = new Date(alert.receivedAt)
    if (Number.isNaN(sent.getTime())) continue
    const at = sent.toISOString()
    if (use.asOf === null || at > use.asOf) use.asOf = at
    for (const [date, sessions] of Object.entries(readLog(alert.text, sent)))
      use.days[date] = mergeSessions(use.days[date] ?? [], sessions)
  }
  return use
}

/** Everything known about the phone's use. */
export async function phoneUse(): Promise<PhoneUse> {
  const row = await lifeDb()
    .meta.get(META_KEY)
    .catch(() => undefined)
  return (row?.value as PhoneUse | undefined) ?? EMPTY
}

/** Saves the phone-use messages among freshly collected alerts. Returns whether anything was new. */
export async function savePhoneUse(alerts: RawAlert[], now: Date = new Date()): Promise<boolean> {
  const found = readPhoneUse(alerts)
  if (found.asOf === null) return false
  const before = await phoneUse()
  const oldest = shiftISODate(toISODate(now), -KEEP_DAYS)
  const next: PhoneUse = {
    days: {},
    asOf: before.asOf !== null && before.asOf > found.asOf ? before.asOf : found.asOf,
  }
  for (const date of [...new Set([...Object.keys(before.days), ...Object.keys(found.days)])].sort())
    if (date >= oldest)
      next.days[date] = mergeSessions(before.days[date] ?? [], found.days[date] ?? [])
  if (JSON.stringify(next) === JSON.stringify(before)) return false
  await lifeDb().meta.put({ key: META_KEY, value: next })
  return true
}
