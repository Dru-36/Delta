/**
 * Review reminders: the push schedule this device sends to the Worker. Pure: dates in, items out.
 * The Worker's cron sends each item at its time to every device that turned reminders on.
 *
 * - Today, not reviewed, something to decide: 20:00 "Review is open" and 22:30 "30 minutes left".
 * - The next 4 days: a generic pair at the same times, so reminders arrive even if the app is not
 *   opened that day. Any device that opens the app recomputes; a review closed anywhere drops them.
 * - Each open day with something to decide: 20:00 on its last grace night, "<day> closes tonight".
 */
import { GRACE_DAYS, REVIEW_WINDOW_HOURS } from '../../life/data/dayRules'
import { shiftISODate } from '../../life/shared/lib/dates'

/** Generic reminders for this many days after today. */
export const AHEAD_DAYS = 4
/** The last call comes this many minutes before the window closes. */
export const LAST_CALL_MINUTES = 30
/** At most this many names in a notification; the rest are "and N more". */
const MAX_NAMES = 3

export interface OpenDayInput {
  date: string
  /** Habits the owner still has to decide. */
  toDecide: number
  /** Names of those habits that may leave the device (private ones are left out). */
  names: string[]
  /** Auto habits still waiting on data. */
  autoWaiting: number
  /** Names of those that may leave the device. */
  autoNames: string[]
}

export interface ScheduleInput {
  today: string
  reviewStartHour: number
  /** Today's review is already closed (on any device). */
  todayReviewed: boolean
  /** Days still open with something to decide, today included (from daysToFinish). */
  openDays: OpenDayInput[]
}

export interface ReminderItem {
  tag: string
  /** ISO instant. */
  at: string
  title: string
  body: string
  url: string
  /** Home Screen badge count, where the device supports it. */
  badge?: number
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parts(date: string): [number, number, number] {
  const [y = NaN, m = NaN, d = NaN] = date.split('-').map(Number)
  return [y, m, d]
}

/** A local wall-clock time on a date, as an instant. */
export function localInstant(date: string, hour: number, minute = 0): Date {
  const [y, m, d] = parts(date)
  return new Date(y, m - 1, d, hour, minute, 0, 0)
}

/** "Thu 17 Dec" */
export function dayLabel(date: string): string {
  const [y, m, d] = parts(date)
  const day = new Date(y, m - 1, d)
  return `${WEEKDAYS[day.getDay()]} ${d} ${MONTHS[m - 1]}`
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "Read, Water", "Read, Water and 2 more", or '' when no names may be shown. */
function nameList(names: string[], total: number): string {
  const shown = names.slice(0, MAX_NAMES)
  const more = total - shown.length
  if (shown.length === 0) return ''
  return more > 0 ? `${shown.join(', ')} and ${more} more` : shown.join(', ')
}

function joinAnd(names: string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** "2 habits need you: Read, Water. Steps will settle by itself." */
export function openBody(day: OpenDayInput): string {
  const list = nameList(day.names, day.toDecide)
  const need = `${plural(day.toDecide, 'habit needs', 'habits need')} you${list ? `: ${list}` : ''}.`
  if (day.autoWaiting <= 0) return need
  const autoShown = day.autoNames.slice(0, MAX_NAMES)
  const who =
    autoShown.length === day.autoWaiting
      ? joinAnd(autoShown)
      : plural(day.autoWaiting, 'habit', 'habits')
  return `${need} ${who} will settle by ${day.autoWaiting === 1 ? 'itself' : 'themselves'}.`
}

const hourLabel = (hour: number) => `${String(((hour % 24) + 24) % 24).padStart(2, '0')}:00`

export function buildSchedule(input: ScheduleInput, now: Date): ReminderItem[] {
  const start = input.reviewStartHour
  const end = start + REVIEW_WINDOW_HOURS
  const closesAt = hourLabel(end)
  const nowMs = now.getTime()
  const badge = input.openDays.reduce((n, d) => n + Math.max(0, d.toDecide), 0)
  const items: ReminderItem[] = []
  const add = (item: ReminderItem, at: Date) => {
    if (at.getTime() > nowMs) items.push({ ...item, at: at.toISOString() })
  }
  const openAt = (date: string) => localInstant(date, start)
  const lastCallAt = (date: string) => localInstant(date, end, -LAST_CALL_MINUTES)

  const today = input.openDays.find((d) => d.date === input.today)
  if (today && today.toDecide > 0 && !input.todayReviewed) {
    add(
      {
        tag: `review:${input.today}`,
        at: '',
        title: 'Review is open',
        body: openBody(today),
        url: '/review',
        badge,
      },
      openAt(input.today),
    )
    add(
      {
        tag: `last-call:${input.today}`,
        at: '',
        title: `${LAST_CALL_MINUTES} minutes left`,
        body: `Still ${today.toDecide} to decide.`,
        url: '/review',
        badge,
      },
      lastCallAt(input.today),
    )
  }

  for (let k = 1; k <= AHEAD_DAYS; k += 1) {
    const date = shiftISODate(input.today, k)
    add(
      {
        tag: `review:${date}`,
        at: '',
        title: 'Review is open',
        body: `Your review is open till ${closesAt}.`,
        url: '/review',
      },
      openAt(date),
    )
    add(
      {
        tag: `last-call:${date}`,
        at: '',
        title: `${LAST_CALL_MINUTES} minutes left`,
        body: `Your review closes at ${closesAt}.`,
        url: '/review',
      },
      lastCallAt(date),
    )
  }

  for (const day of input.openDays) {
    if (day.toDecide <= 0) continue
    const lastNight = shiftISODate(day.date, GRACE_DAYS)
    add(
      {
        tag: `closing:${day.date}`,
        at: '',
        title: `${dayLabel(day.date)} closes tonight`,
        body: `${plural(day.toDecide, 'habit', 'habits')} undecided. Finish them or it's stamped lost.`,
        url: `/review/${day.date}`,
        badge,
      },
      openAt(lastNight),
    )
  }

  return items.sort((a, b) => a.at.localeCompare(b.at) || a.tag.localeCompare(b.tag))
}
