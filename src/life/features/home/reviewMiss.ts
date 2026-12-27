/**
 * The evening review's misses (22 Dec 2026): one optional reason for the whole day, saved as the
 * main reason on every habit missed in that review. A miss closed without one is saved as
 * "not said". Pure logic, so the screen stays thin.
 */

import type { DayMiss, DayRecord } from '../../data/dayRules'
import {
  picksToMiss,
  topBucketLabel,
  UNSAID,
  usualBucketReason,
  type BucketReason,
} from '../../data/missBuckets'
import { topMissLabel } from '../../data/missReasons'

/** The saved miss: the day's reason as the main one, or "not said" when there is none. No note. */
export function reasonMiss(
  kind: DayMiss['kind'],
  refId: string,
  reason: BucketReason | null,
): DayMiss {
  const fields = reason ? picksToMiss([reason]) : null
  return fields ? { kind, refId, ...fields } : { kind, refId, reason: UNSAID }
}

/** Past misses of these habits in date order, the day under review left out. */
function pastMisses(
  days: Pick<DayRecord, 'date' | 'misses'>[],
  habitIds: ReadonlySet<string>,
  excludeDate: string,
): DayMiss[] {
  return [...days]
    .filter((day) => day.date !== excludeDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((day) =>
      (day.misses ?? []).filter((miss) => miss.kind === 'habit' && habitIds.has(miss.refId)),
    )
}

/** A habit's usual reason from its past bucket misses, the day under review left out. */
export function usualReasonFor(
  days: Pick<DayRecord, 'date' | 'misses'>[],
  habitId: string,
  excludeDate: string,
): BucketReason | null {
  return usualBucketReason(pastMisses(days, new Set([habitId]), excludeDate))
}

/** The usual reason across the habits missed tonight, taken together. */
export function usualReasonForAll(
  days: Pick<DayRecord, 'date' | 'misses'>[],
  habitIds: string[],
  excludeDate: string,
): BucketReason | null {
  if (!habitIds.length) return null
  return usualBucketReason(pastMisses(days, new Set(habitIds), excludeDate))
}

/** The verdict line's top reason: the most common bucket reason, else the old label for older misses. */
export function verdictTopReason(misses: DayMiss[]): string | null {
  return topBucketLabel(misses) ?? topMissLabel(misses)
}
