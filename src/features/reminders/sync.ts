/**
 * Keeps the Worker's reminder schedule current. Runs at start, on return to the foreground and
 * after local writes (debounced ~3 s), only on a device with reminders on, and sends the schedule
 * only when it changed (or every 12 hours, in case another device replaced it). One schedule is
 * shared by every device: whichever computed it last wins.
 */
import { onLocalWrite } from '../../db/repo'
import { daysToFinish, getDay, habitScore } from '../../life/services/days'
import { getSettings } from '../../life/services/settings'
import { allHabits } from '../../life/services/store'
import { toISODate } from '../../life/shared/lib/money'
import { isPushEnabledHere, pushApi } from './push'
import { buildSchedule, type OpenDayInput, type ScheduleInput } from './schedule'

const HASH_KEY = 'delta.reminders.scheduleHash'
const DEBOUNCE_MS = 3000
const RESEND_MS = 12 * 3600 * 1000

/** What the schedule is built from, read from the life store. Private habits are never named. */
export async function scheduleInput(now: Date = new Date()): Promise<ScheduleInput> {
  const today = toISODate(now)
  const [settings, habits, open, todayDay] = await Promise.all([
    getSettings(),
    allHabits(),
    daysToFinish(today, { includeToday: true, now }),
    getDay(today),
  ])
  const shareable = new Map(
    habits.filter((h) => !h.private && h.id).map((h) => [h.id as string, h.name]),
  )
  const openDays: OpenDayInput[] = []
  for (const day of open) {
    const names: string[] = []
    const autoNames: string[] = []
    // Names only matter for today's "Review is open".
    if (day.date === today) {
      const score = await habitScore(today, now)
      for (const [id, state] of score.open) {
        const name = shareable.get(id)
        if (!name) continue
        if (state === 'manual') names.push(name)
        else if (state === 'waiting') autoNames.push(name)
      }
    }
    openDays.push({
      date: day.date,
      toDecide: day.toDecide,
      names,
      autoWaiting: day.autoWaiting,
      autoNames,
    })
  }
  return {
    today,
    reviewStartHour: settings.reviewStartHour ?? 20,
    todayReviewed: Boolean(todayDay?.reviewAt),
    openDays,
  }
}

async function sha256(text: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)),
  )
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function lastSent(): { hash: string; at: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(HASH_KEY) ?? 'null') as {
      hash?: unknown
      at?: unknown
    } | null
    return v && typeof v.hash === 'string' && typeof v.at === 'number'
      ? { hash: v.hash, at: v.at }
      : null
  } catch {
    return null
  }
}

/** Forget what was sent, so the next run sends the schedule whatever it is. */
export function forgetSentSchedule(): void {
  localStorage.removeItem(HASH_KEY)
}

/** Builds the schedule and sends it if it changed. Does nothing with reminders off here. */
export async function syncReminders(now: Date = new Date()): Promise<void> {
  if (!isPushEnabledHere()) return
  const items = buildSchedule(await scheduleInput(now), now)
  const body = { items }
  const hash = await sha256(JSON.stringify(body))
  const last = lastSent()
  if (last && last.hash === hash && now.getTime() - last.at < RESEND_MS) return
  const r = await pushApi('schedule', 'PUT', body)
  if (r.ok) localStorage.setItem(HASH_KEY, JSON.stringify({ hash, at: now.getTime() }))
}

let started = false
let timer: ReturnType<typeof setTimeout> | undefined
let running = false
let again = false

async function runNow(): Promise<void> {
  if (running) {
    again = true
    return
  }
  running = true
  try {
    await syncReminders()
  } catch {
    // Offline or signed out: the next write or foreground tries again.
  } finally {
    running = false
  }
  if (again) {
    again = false
    schedule()
  }
}

function schedule(delayMs = DEBOUNCE_MS): void {
  clearTimeout(timer)
  timer = setTimeout(() => void runNow(), delayMs)
}

/** Sends the schedule soon (after turning reminders on, say). */
export function requestReminderSync(delayMs = 0): void {
  schedule(delayMs)
}

/** Starts once: now, on each return to the foreground and after every local write. */
export function startReminderSync(): void {
  if (started) return
  started = true
  schedule(DEBOUNCE_MS)
  onLocalWrite(() => schedule())
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') schedule()
    })
}
