/**
 * Why a habit or non-negotiable was missed: a cause, then the exact reason under it.
 * Pure data and counting, no database. Misses saved before Dec 2026 carry one of the
 * older single-level reasons and no exact reason; they are kept as saved and shown as "(older)".
 */

import { REASON_LABEL, UNSAID, UNSAID_LABEL, isBucketMiss, type BucketReason } from './missBuckets'

/** What got in the way. */
export type MissCause = 'energy' | 'time' | 'setup' | 'drive' | 'trade_off'

/** Reasons saved before causes existed. Never written any more, only read. */
export type LegacyMissReason = 'no_time' | 'low_energy' | 'forgot' | 'chose_not_to' | 'blocked'

/** What `DayMiss.reason` holds: a cause for new misses, an older reason for old ones. */
export type MissReason = MissCause | LegacyMissReason

/** A habit's own exact reasons, shown before the shared ones (see HABIT_MISS_DETAILS). */
export type HabitMissDetail =
  | 'train_cut_short'
  | 'train_niggle'
  | 'train_sore'
  | 'train_gym_closed'
  | 'routine_late_wake'
  | 'routine_evening'
  | 'routine_screens'
  | 'late_night_out'
  | 'sleep_late_screens'
  | 'sleep_restless'
  | 'sleep_caffeine'
  | 'sleep_early_start'
  | 'diet_out'
  | 'diet_craving'
  | 'diet_too_tired'
  | 'diet_no_option'
  | 'diet_office_food'
  | 'practice_short'
  | 'practice_no_plan'
  | 'practice_scrolled'
  | 'practice_brain_tired'
  | 'vice_social_drinks'
  | 'vice_celebration'
  | 'vice_urge'
  | 'vice_bored_late'
  | 'vice_stress'

/** The exact reason under a cause: one of the 20 shared reasons, or a habit's own. */
export type MissDetail =
  | HabitMissDetail
  | 'tired'
  | 'slept_badly'
  | 'stressed'
  | 'unwell'
  | 'sore'
  | 'work_ran_late'
  | 'too_much_on'
  | 'started_late'
  | 'plans_changed'
  | 'away'
  | 'missing_things'
  | 'weather'
  | 'interrupted'
  | 'forgot'
  | 'put_off'
  | 'distracted'
  | 'no_drive'
  | 'mattered_more'
  | 'friends_family'
  | 'treated_myself'

export const MISS_CAUSES: MissCause[] = ['energy', 'time', 'setup', 'drive', 'trade_off']

export const MISS_CAUSE_LABEL: Record<MissCause, string> = {
  energy: 'Energy',
  time: 'Time',
  setup: 'Setup',
  drive: 'Drive',
  trade_off: 'Trade-off',
}

/** One line on what each cause means, for hints and for Ask Arc's prompt. */
export const MISS_CAUSE_HINT: Record<MissCause, string> = {
  energy: 'My body or head',
  time: 'The day ran out',
  setup: 'Place or things',
  drive: "I didn't get going",
  trade_off: 'I picked something else',
}

export const MISS_DETAILS: Record<MissCause, MissDetail[]> = {
  energy: ['tired', 'slept_badly', 'stressed', 'unwell', 'sore'],
  time: ['work_ran_late', 'too_much_on', 'started_late', 'plans_changed'],
  setup: ['away', 'missing_things', 'weather', 'interrupted'],
  drive: ['forgot', 'put_off', 'distracted', 'no_drive'],
  trade_off: ['mattered_more', 'friends_family', 'treated_myself'],
}

/** Which set of its own reasons a habit uses (Habit.missReasons). */
export type HabitReasonSet = 'training' | 'routine' | 'sleep' | 'diet' | 'practice' | 'vices'

export const HABIT_REASON_SETS: HabitReasonSet[] = [
  'training',
  'routine',
  'sleep',
  'diet',
  'practice',
  'vices',
]

export const HABIT_REASON_SET_LABEL: Record<HabitReasonSet, string> = {
  training: 'Training',
  routine: 'Daily routine',
  sleep: 'Sleep',
  diet: 'Diet',
  practice: 'Practice',
  vices: 'Staying off a vice',
}

/** Each set's own exact reasons, with the cause each belongs to. Shown first, before the shared ones. */
export const HABIT_MISS_DETAILS: Record<
  HabitReasonSet,
  Array<{ detail: HabitMissDetail; cause: MissCause }>
> = {
  training: [
    { detail: 'train_cut_short', cause: 'time' },
    { detail: 'train_niggle', cause: 'energy' },
    { detail: 'train_sore', cause: 'energy' },
    { detail: 'train_gym_closed', cause: 'setup' },
  ],
  routine: [
    { detail: 'routine_late_wake', cause: 'time' },
    { detail: 'routine_evening', cause: 'time' },
    { detail: 'routine_screens', cause: 'drive' },
    { detail: 'late_night_out', cause: 'trade_off' },
  ],
  sleep: [
    { detail: 'sleep_late_screens', cause: 'drive' },
    { detail: 'sleep_restless', cause: 'energy' },
    { detail: 'sleep_caffeine', cause: 'energy' },
    { detail: 'sleep_early_start', cause: 'time' },
    { detail: 'late_night_out', cause: 'trade_off' },
  ],
  diet: [
    { detail: 'diet_out', cause: 'trade_off' },
    { detail: 'diet_craving', cause: 'drive' },
    { detail: 'diet_too_tired', cause: 'energy' },
    { detail: 'diet_no_option', cause: 'setup' },
    { detail: 'diet_office_food', cause: 'setup' },
  ],
  practice: [
    { detail: 'practice_short', cause: 'time' },
    { detail: 'practice_no_plan', cause: 'drive' },
    { detail: 'practice_scrolled', cause: 'drive' },
    { detail: 'practice_brain_tired', cause: 'energy' },
  ],
  vices: [
    { detail: 'vice_social_drinks', cause: 'trade_off' },
    { detail: 'vice_celebration', cause: 'trade_off' },
    { detail: 'vice_urge', cause: 'drive' },
    { detail: 'vice_bored_late', cause: 'drive' },
    { detail: 'vice_stress', cause: 'energy' },
  ],
}

export function isHabitReasonSet(value: unknown): value is HabitReasonSet {
  return typeof value === 'string' && (HABIT_REASON_SETS as string[]).includes(value)
}

/**
 * The exact reasons offered under a cause: the habit's own first (when it has a set), then the shared ones.
 * `own` is true for the habit's own, so the picker can mark them.
 */
export function detailsFor(
  cause: MissCause,
  set?: HabitReasonSet | null,
): Array<{ detail: MissDetail; own: boolean }> {
  const own = set
    ? HABIT_MISS_DETAILS[set]
        .filter((d) => d.cause === cause)
        .map((d) => ({ detail: d.detail as MissDetail, own: true }))
    : []
  return [...own, ...MISS_DETAILS[cause].map((detail) => ({ detail, own: false }))]
}

export const MISS_DETAIL_LABEL: Record<MissDetail, string> = {
  train_cut_short: 'Cut short, under the target',
  train_niggle: 'Niggle or pain',
  train_sore: 'Still sore from last session',
  train_gym_closed: 'Gym closed or packed',
  routine_late_wake: 'Woke up late, rushed morning',
  routine_evening: 'Only the evening routine slipped',
  routine_screens: 'Screens past wind-down',
  late_night_out: 'Late night out',
  sleep_late_screens: 'Slept late: phone or a show',
  sleep_restless: "Couldn't fall asleep",
  sleep_caffeine: 'Late caffeine or heavy meal',
  sleep_early_start: 'Up early for work or travel',
  diet_out: 'Dinner or drinks out',
  diet_craving: 'Craving',
  diet_too_tired: 'Too tired to cook, ordered in',
  diet_no_option: 'No healthy option around',
  diet_office_food: 'Office or party food',
  practice_short: "Started, didn't reach the target",
  practice_no_plan: 'No plan for the session',
  practice_scrolled: 'Scrolled instead',
  practice_brain_tired: 'Brain-tired after work',
  vice_social_drinks: 'Drinks at a social plan',
  vice_celebration: 'Celebration or occasion',
  vice_urge: 'Urge, gave in',
  vice_bored_late: 'Bored, alone, late at night',
  vice_stress: 'Stress or a low mood',
  tired: 'Tired',
  slept_badly: 'Slept badly',
  stressed: 'Stressed or low',
  unwell: 'A bit unwell',
  sore: 'Sore',
  work_ran_late: 'Work ran late',
  too_much_on: 'Too much on',
  started_late: 'Started too late',
  plans_changed: 'Plans changed',
  away: 'Away from my usual place',
  missing_things: "Didn't have what I needed",
  weather: 'Weather',
  interrupted: 'Interrupted',
  forgot: 'Forgot',
  put_off: 'Put it off',
  distracted: 'Distracted',
  no_drive: "Didn't feel like it",
  mattered_more: 'Something mattered more',
  friends_family: 'Friends or family',
  treated_myself: 'Treated myself',
}

export const LEGACY_MISS_LABEL: Record<LegacyMissReason, string> = {
  no_time: 'No time',
  low_energy: 'Low energy',
  forgot: 'Forgot',
  chose_not_to: 'Chose not to',
  blocked: 'Blocked',
}

/** The cause an older reason is counted under. */
export const LEGACY_CAUSE: Record<LegacyMissReason, MissCause> = {
  no_time: 'time',
  low_energy: 'energy',
  forgot: 'drive',
  chose_not_to: 'drive',
  blocked: 'setup',
}

export const MISS_DETAIL_CAUSE: Record<MissDetail, MissCause> = Object.fromEntries([
  ...MISS_CAUSES.flatMap((cause) => MISS_DETAILS[cause].map((detail) => [detail, cause])),
  ...HABIT_REASON_SETS.flatMap((set) => HABIT_MISS_DETAILS[set].map((d) => [d.detail, d.cause])),
]) as Record<MissDetail, MissCause>

/** The shape of a miss this module reads; `DayMiss` fits it. */
export interface MissLike {
  reason: MissReason | string
  detail?: MissDetail | string
  note?: string
}

export function isMissCause(value: unknown): value is MissCause {
  return typeof value === 'string' && (MISS_CAUSES as string[]).includes(value)
}

export function isLegacyReason(value: unknown): value is LegacyMissReason {
  return typeof value === 'string' && value in LEGACY_MISS_LABEL
}

export function isMissDetail(value: unknown): value is MissDetail {
  return typeof value === 'string' && value in MISS_DETAIL_LABEL
}

/** A new-style miss: a cause plus an exact reason that belongs to it. */
export function isExactMiss(miss: MissLike): boolean {
  return (
    isMissCause(miss.reason) &&
    isMissDetail(miss.detail) &&
    MISS_DETAIL_CAUSE[miss.detail] === miss.reason
  )
}

/** The cause a miss counts under, older reasons included. Null for anything unknown. */
export function causeOfMiss(miss: MissLike): MissCause | null {
  if (isMissCause(miss.reason)) return miss.reason
  if (isLegacyReason(miss.reason)) return LEGACY_CAUSE[miss.reason]
  return null
}

/**
 * "Slept badly" for a bucket miss, "Not said" for one closed without a reason, "Time · Work ran
 * late" for cause misses, "Low energy (older)" for old ones.
 */
export function missLabel(miss: MissLike): string {
  if (miss.reason === UNSAID) return UNSAID_LABEL
  if (isBucketMiss(miss)) return REASON_LABEL[miss.detail as BucketReason]
  if (isExactMiss(miss))
    return `${MISS_CAUSE_LABEL[miss.reason as MissCause]} · ${MISS_DETAIL_LABEL[miss.detail as MissDetail]}`
  if (isMissCause(miss.reason)) return MISS_CAUSE_LABEL[miss.reason]
  if (isLegacyReason(miss.reason)) return `${LEGACY_MISS_LABEL[miss.reason]} (older)`
  return 'Unknown'
}

/** The exact reason alone ("Work ran late"), or the older label ("Low energy (older)"). */
export function missShortLabel(miss: MissLike): string {
  if (isExactMiss(miss)) return MISS_DETAIL_LABEL[miss.detail as MissDetail]
  return missLabel(miss)
}

export interface DetailCount {
  detail: MissDetail
  count: number
}

export interface OlderCount {
  reason: LegacyMissReason
  count: number
}

export interface CauseCount {
  cause: MissCause
  /** Every miss under this cause, older ones included. */
  count: number
  /** Misses with an exact reason. */
  exact: number
  details: DetailCount[]
  older: OlderCount[]
}

export interface MissBreakdown {
  total: number
  /** Misses with a cause and an exact reason. */
  exact: number
  /** Misses saved with an older single-level reason. */
  older: number
  /** Causes with at least one miss, most first; ties go to more exact reasons, then the MISS_CAUSES order. */
  causes: CauseCount[]
  /** Exact reasons across all causes, most first. */
  topDetails: Array<DetailCount & { cause: MissCause }>
}

/** Every exact reason that can sit under a cause: the shared ones, then any habit's own. */
function allDetailsOf(cause: MissCause): MissDetail[] {
  const own = HABIT_REASON_SETS.flatMap((set) =>
    HABIT_MISS_DETAILS[set].filter((d) => d.cause === cause).map((d) => d.detail as MissDetail),
  )
  return [...new Set<MissDetail>([...MISS_DETAILS[cause], ...own])]
}

/** Counts misses by cause and exact reason. Older reasons count under their cause but apart from exact ones. */
export function missBreakdown(misses: MissLike[]): MissBreakdown {
  const byCause = new Map<
    MissCause,
    {
      count: number
      exact: number
      details: Map<MissDetail, number>
      older: Map<LegacyMissReason, number>
    }
  >()
  let exact = 0
  let older = 0
  let total = 0
  for (const miss of misses) {
    const cause = causeOfMiss(miss)
    if (!cause) continue
    total += 1
    const slot = byCause.get(cause) ?? { count: 0, exact: 0, details: new Map(), older: new Map() }
    slot.count += 1
    if (isExactMiss(miss)) {
      exact += 1
      slot.exact += 1
      const detail = miss.detail as MissDetail
      slot.details.set(detail, (slot.details.get(detail) ?? 0) + 1)
    } else if (isLegacyReason(miss.reason)) {
      older += 1
      slot.older.set(miss.reason, (slot.older.get(miss.reason) ?? 0) + 1)
    }
    byCause.set(cause, slot)
  }
  const order = (a: { count: number }, b: { count: number }) => b.count - a.count
  const causes: CauseCount[] = MISS_CAUSES.filter((cause) => byCause.has(cause))
    .map((cause) => {
      const slot = byCause.get(cause)!
      return {
        cause,
        count: slot.count,
        exact: slot.exact,
        details: allDetailsOf(cause)
          .filter((detail) => slot.details.has(detail))
          .map((detail) => ({ detail, count: slot.details.get(detail)! }))
          .sort(order),
        older: (Object.keys(LEGACY_MISS_LABEL) as LegacyMissReason[])
          .filter((reason) => slot.older.has(reason))
          .map((reason) => ({ reason, count: slot.older.get(reason)! }))
          .sort(order),
      }
    })
    .sort((a, b) => b.count - a.count || b.exact - a.exact)
  const topDetails = causes
    .flatMap((c) => c.details.map((d) => ({ ...d, cause: c.cause })))
    .sort(order)
  return { total, exact, older, causes, topDetails }
}

/**
 * The most-used exact reason for a habit, once it has at least `min` exact misses.
 * Ties go to the most recent. `misses` should be in date order, oldest first.
 */
export function usualReason(
  misses: MissLike[],
  min = 2,
): { cause: MissCause; detail: MissDetail } | null {
  const exact = misses.filter(isExactMiss)
  if (exact.length < min) return null
  const counts = new Map<MissDetail, { count: number; last: number }>()
  exact.forEach((miss, index) => {
    const detail = miss.detail as MissDetail
    const slot = counts.get(detail) ?? { count: 0, last: 0 }
    counts.set(detail, { count: slot.count + 1, last: index })
  })
  const [detail] = [...counts.entries()].sort(
    (a, b) => b[1].count - a[1].count || b[1].last - a[1].last,
  )[0]!
  return { cause: MISS_DETAIL_CAUSE[detail], detail }
}

/** The top reason for a day's verdict line: the cause with most misses, then its top exact reason. */
export function topMissLabel(misses: MissLike[]): string | null {
  const breakdown = missBreakdown(misses)
  const top = breakdown.causes[0]
  if (!top) return null
  const detail = top.details[0]
  if (detail)
    return `${MISS_CAUSE_LABEL[top.cause]} · ${MISS_DETAIL_LABEL[detail.detail].toLowerCase()}`
  const old = top.older[0]
  return old
    ? `${LEGACY_MISS_LABEL[old.reason].toLowerCase()} (older)`
    : MISS_CAUSE_LABEL[top.cause]
}
