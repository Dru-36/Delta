/**
 * Why a habit wasn't done: one list for every habit, 20 reasons in
 * 6 clear buckets. A miss has a main reason — what started it — and up to two more that
 * also played a part, from any bucket. Pure data and counting, no database.
 *
 * Stored on `DayMiss`: `reason` = the main reason's bucket, `detail` = the main reason,
 * `also` = the others in the order tapped. A miss counts once, under its main reason, so
 * totals always add up to the days missed; `also` reasons are reported beside it.
 *
 * Misses saved before this (the earlier cause + exact reason, or the older single reasons)
 * are read as "older": shown with their old label and counted apart, never mixed in.
 *
 * From 22 Dec 2026 the evening review asks one optional question for the whole day. A miss closed
 * without a reason is saved as `reason: 'unsaid'` with no detail: counted as "Not said", apart from
 * both the bucket reasons and the older misses, so totals still add up.
 */

export type MissBucket = 'work' | 'social' | 'body' | 'away' | 'home' | 'me'

export type BucketReason =
  | 'worked_late'
  | 'long_day'
  | 'work_travel'
  | 'night_out'
  | 'plans_people'
  | 'ate_out'
  | 'slept_badly'
  | 'tired_low'
  | 'stressed'
  | 'sore'
  | 'away_home'
  | 'no_place'
  | 'no_healthy_food'
  | 'family_duty'
  | 'guests'
  | 'errands'
  | 'forgot'
  | 'no_drive'
  | 'phone'
  | 'overslept'

/** `DayMiss.reason` for a miss closed without a reason (22 Dec 2026 on). */
export type Unsaid = 'unsaid'
export const UNSAID: Unsaid = 'unsaid'
export const UNSAID_LABEL = 'Not said'

export interface BucketDef {
  id: MissBucket
  label: string
  /** One line on what belongs here, for the picker and Ask Arc's prompt. */
  hint: string
  reasons: BucketReason[]
}

export const MISS_BUCKETS: BucketDef[] = [
  {
    id: 'work',
    label: 'Work',
    hint: 'The job took the time',
    reasons: ['worked_late', 'long_day', 'work_travel'],
  },
  {
    id: 'social',
    label: 'Social',
    hint: 'You were with people',
    reasons: ['night_out', 'plans_people', 'ate_out'],
  },
  {
    id: 'body',
    label: 'Body',
    hint: 'How you felt',
    reasons: ['slept_badly', 'tired_low', 'stressed', 'sore'],
  },
  {
    id: 'away',
    label: 'Away',
    hint: 'Where you were made it hard',
    reasons: ['away_home', 'no_place', 'no_healthy_food'],
  },
  {
    id: 'home',
    label: 'Home & family',
    hint: 'Home needed you',
    reasons: ['family_duty', 'guests', 'errands'],
  },
  {
    id: 'me',
    label: 'Me',
    hint: 'Nothing got in the way',
    reasons: ['forgot', 'no_drive', 'phone', 'overslept'],
  },
]

export const BUCKET_LABEL: Record<MissBucket, string> = Object.fromEntries(
  MISS_BUCKETS.map((b) => [b.id, b.label]),
) as Record<MissBucket, string>

export const REASON_LABEL: Record<BucketReason, string> = {
  worked_late: 'Worked late',
  long_day: 'Long day or deadline',
  work_travel: 'Work travel',
  night_out: 'Night out or party',
  plans_people: 'Plans with friends or family',
  ate_out: 'Ate out',
  slept_badly: 'Slept badly',
  tired_low: 'Tired or low',
  stressed: 'Stressed',
  sore: 'Sore',
  away_home: 'Away from home',
  no_place: 'Place closed or no equipment',
  no_healthy_food: 'No healthy food around',
  family_duty: 'Family duty',
  guests: 'Guests',
  errands: 'Errands',
  forgot: 'Forgot',
  no_drive: "Didn't feel like it",
  phone: 'Phone or distracted',
  overslept: 'Overslept',
}

/** "after a night out", "because you worked late": for Ask Arc's sentences. */
export const REASON_PHRASE: Record<BucketReason, string> = {
  worked_late: 'you worked late',
  long_day: 'of a long day or deadline',
  work_travel: 'of work travel',
  night_out: 'of a night out',
  plans_people: 'of plans with friends or family',
  ate_out: 'you ate out',
  slept_badly: 'you slept badly',
  tired_low: 'you were tired or low',
  stressed: 'you were stressed',
  sore: 'you were sore',
  away_home: 'you were away from home',
  no_place: 'the place was closed or there was no equipment',
  no_healthy_food: 'there was no healthy food around',
  family_duty: 'of family duty',
  guests: 'of guests',
  errands: 'of errands',
  forgot: 'you forgot',
  no_drive: "you didn't feel like it",
  phone: 'of your phone or distractions',
  overslept: 'you overslept',
}

/**
 * The review's sentence, first person: "because I *slept badly*", "because of *a night out*".
 * `lead` stays plain, `key` is underlined.
 */
export const REASON_SAY: Record<BucketReason, { lead: string; key: string }> = {
  worked_late: { lead: 'I', key: 'worked late' },
  long_day: { lead: 'of', key: 'a long day' },
  work_travel: { lead: 'of', key: 'work travel' },
  night_out: { lead: 'of', key: 'a night out' },
  plans_people: { lead: 'of', key: 'plans with people' },
  ate_out: { lead: 'I', key: 'ate out' },
  slept_badly: { lead: 'I', key: 'slept badly' },
  tired_low: { lead: 'I was', key: 'tired or low' },
  stressed: { lead: 'I was', key: 'stressed' },
  sore: { lead: 'I was', key: 'sore' },
  away_home: { lead: 'I was', key: 'away from home' },
  no_place: { lead: 'the place was', key: 'closed' },
  no_healthy_food: { lead: 'there was', key: 'no healthy food' },
  family_duty: { lead: 'of', key: 'family duty' },
  guests: { lead: 'of', key: 'guests' },
  errands: { lead: 'of', key: 'errands' },
  forgot: { lead: 'I', key: 'forgot' },
  no_drive: { lead: 'I', key: "didn't feel like it" },
  phone: { lead: 'I was', key: 'on my phone' },
  overslept: { lead: 'I', key: 'overslept' },
}

/** A reason as a noun, for "Mostly *late work*." on a habit's page. */
export const REASON_NOUN: Record<BucketReason, string> = {
  worked_late: 'late work',
  long_day: 'long days',
  work_travel: 'work travel',
  night_out: 'nights out',
  plans_people: 'plans with people',
  ate_out: 'eating out',
  slept_badly: 'bad sleep',
  tired_low: 'feeling tired or low',
  stressed: 'stress',
  sore: 'soreness',
  away_home: 'being away',
  no_place: 'closed places',
  no_healthy_food: 'no healthy food',
  family_duty: 'family duty',
  guests: 'guests',
  errands: 'errands',
  forgot: 'forgetting',
  no_drive: 'not feeling like it',
  phone: 'your phone',
  overslept: 'oversleeping',
}

/** Most reasons a miss can carry: the main one plus two more. */
export const MAX_MISS_REASONS = 3

export const REASON_BUCKET: Record<BucketReason, MissBucket> = Object.fromEntries(
  MISS_BUCKETS.flatMap((b) => b.reasons.map((r) => [r, b.id])),
) as Record<BucketReason, MissBucket>

export interface ReasonPick {
  bucket: MissBucket
  reason: BucketReason
}

/** The shape of a miss this module reads; `DayMiss` fits it. */
export interface MissRecord {
  reason: string
  detail?: string
  also?: Array<{ reason: string; detail?: string }>
}

export function isBucket(value: unknown): value is MissBucket {
  return typeof value === 'string' && MISS_BUCKETS.some((b) => b.id === value)
}

export function isBucketReason(value: unknown): value is BucketReason {
  return typeof value === 'string' && value in REASON_LABEL
}

const validPick = (bucket: unknown, reason: unknown): ReasonPick | null =>
  isBucket(bucket) && isBucketReason(reason) && REASON_BUCKET[reason] === bucket
    ? { bucket, reason }
    : null

/** A miss closed without a reason ("Not said"). */
export function isUnsaidMiss(miss: Pick<MissRecord, 'reason'>): boolean {
  return miss.reason === UNSAID
}

/** A miss saved with the bucket list (main reason valid). Anything else is "not said" or "older". */
export function isBucketMiss(miss: MissRecord): boolean {
  return validPick(miss.reason, miss.detail) != null
}

/** All reasons of a miss in order: main first, then the valid `also` ones. Empty for older misses. */
export function missPicks(miss: MissRecord): ReasonPick[] {
  const main = validPick(miss.reason, miss.detail)
  if (!main) return []
  const rest = (miss.also ?? [])
    .map((a) => validPick(a.reason, a.detail))
    .filter((p): p is ReasonPick => p != null && p.reason !== main.reason)
  return [main, ...rest].slice(0, MAX_MISS_REASONS)
}

/** Builds the fields to save from reasons in tap order (main first). Null when none picked. */
export function picksToMiss(picks: BucketReason[]): {
  reason: MissBucket
  detail: BucketReason
  also?: Array<{ reason: MissBucket; detail: BucketReason }>
} | null {
  const unique = [...new Set(picks)].slice(0, MAX_MISS_REASONS)
  if (!unique.length) return null
  // unique is non-empty (checked above).
  const main = unique[0]!
  const rest = unique.slice(1)
  return {
    reason: REASON_BUCKET[main],
    detail: main,
    ...(rest.length ? { also: rest.map((r) => ({ reason: REASON_BUCKET[r], detail: r })) } : {}),
  }
}

/** "Social › Night out or party + Body › Slept badly". */
export function picksLabel(picks: ReasonPick[]): string {
  return picks.map((p) => `${BUCKET_LABEL[p.bucket]} › ${REASON_LABEL[p.reason]}`).join(' + ')
}

export interface ReasonCount {
  reason: BucketReason
  count: number
  /** Other reasons that also played a part in these misses, most first. */
  also: Array<{ reason: BucketReason; count: number }>
}

export interface BucketCount {
  bucket: MissBucket
  /** Misses whose MAIN reason is in this bucket. */
  count: number
  reasons: ReasonCount[]
}

export interface BucketBreakdown {
  /** All misses read: counted + unsaid + older. */
  total: number
  /** Misses with a bucket reason. Sums of bucket counts equal this. */
  counted: number
  /** Misses closed without a reason ("Not said"): counted apart. */
  unsaid: number
  /** Misses saved before the bucket list: counted apart. */
  older: number
  /** Buckets with misses, most first (ties: list order). */
  buckets: BucketCount[]
  /** Main reasons across buckets, most first. */
  topReasons: Array<ReasonCount & { bucket: MissBucket }>
}

/** Counts misses once each, under their main reason; `also` reasons are tallied beside the main one. */
export function bucketBreakdown(misses: MissRecord[]): BucketBreakdown {
  const byReason = new Map<BucketReason, { count: number; also: Map<BucketReason, number> }>()
  let older = 0
  let unsaid = 0
  let counted = 0
  for (const miss of misses) {
    if (isUnsaidMiss(miss)) {
      unsaid += 1
      continue
    }
    const picks = missPicks(miss)
    if (!picks.length) {
      older += 1
      continue
    }
    counted += 1
    // picks is non-empty (checked above).
    const main = picks[0]!
    const rest = picks.slice(1)
    const slot = byReason.get(main.reason) ?? { count: 0, also: new Map<BucketReason, number>() }
    slot.count += 1
    for (const r of rest) slot.also.set(r.reason, (slot.also.get(r.reason) ?? 0) + 1)
    byReason.set(main.reason, slot)
  }
  const order = (a: { count: number }, b: { count: number }) => b.count - a.count
  const reasonCount = (reason: BucketReason): ReasonCount => {
    const slot = byReason.get(reason)!
    return {
      reason,
      count: slot.count,
      also: [...slot.also.entries()].map(([r, count]) => ({ reason: r, count })).sort(order),
    }
  }
  const buckets: BucketCount[] = MISS_BUCKETS.map((b) => {
    const reasons = b.reasons
      .filter((r) => byReason.has(r))
      .map(reasonCount)
      .sort(order)
    return { bucket: b.id, count: reasons.reduce((n, r) => n + r.count, 0), reasons }
  })
    .filter((b) => b.count > 0)
    .sort(order)
  const topReasons = buckets
    .flatMap((b) => b.reasons.map((r) => ({ ...r, bucket: b.bucket })))
    .sort(order)
  return { total: misses.length, counted, unsaid, older, buckets, topReasons }
}

/**
 * The habit's usual main reason once it has at least `min` bucket misses: most used,
 * ties to the most recent. `misses` in date order, oldest first.
 */
export function usualBucketReason(misses: MissRecord[], min = 2): BucketReason | null {
  const mains = misses.map((m) => missPicks(m)[0]).filter((p): p is ReasonPick => p != null)
  if (mains.length < min) return null
  const tally = new Map<BucketReason, { count: number; last: number }>()
  mains.forEach((p, i) =>
    tally.set(p.reason, { count: (tally.get(p.reason)?.count ?? 0) + 1, last: i }),
  )
  // tally is non-empty: mains.length >= min, and min defaults to 2.
  return [...tally.entries()].sort(
    (a, b) => b[1].count - a[1].count || b[1].last - a[1].last,
  )[0]![0]
}

/** The verdict line's top reason: the most common main reason ("Work › worked late"), or null. */
export function topBucketLabel(misses: MissRecord[]): string | null {
  const top = bucketBreakdown(misses).topReasons[0]
  return top ? `${BUCKET_LABEL[top.bucket]} › ${REASON_LABEL[top.reason].toLowerCase()}` : null
}

/**
 * The 13 misses saved with the cause + exact reason list between 5 and 7 Dec 2026, mapped to
 * the bucket list where the meaning is clear (used once by a one-time update). Anything not
 * listed stays as it is and reads as "older".
 */
export const OLD_DETAIL_TO_BUCKET: Record<string, BucketReason> = {
  slept_badly: 'slept_badly',
  sleep_caffeine: 'slept_badly',
  sleep_restless: 'slept_badly',
  tired: 'tired_low',
  stressed: 'stressed',
  vice_stress: 'stressed',
  sore: 'sore',
  train_sore: 'sore',
  away: 'away_home',
  diet_office_food: 'ate_out',
  diet_out: 'ate_out',
  work_ran_late: 'worked_late',
  late_night_out: 'night_out',
  vice_social_drinks: 'night_out',
  friends_family: 'plans_people',
  forgot: 'forgot',
  no_drive: 'no_drive',
  distracted: 'phone',
  train_gym_closed: 'no_place',
  diet_no_option: 'no_healthy_food',
  routine_late_wake: 'overslept',
}
