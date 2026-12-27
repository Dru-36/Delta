import { dayOffOn, nextDayOff, type DayOff } from '../../life/data/dayOff'
import { useDayOffs } from '../../life/services/queries'

/** The day off a date falls in and the next one ahead of it. Undefined while loading. */
export function useDayOff(date: string): { on?: DayOff; next?: DayOff } | undefined {
  const offs = useDayOffs()
  return offs && { on: dayOffOn(offs, date), next: nextDayOff(offs, date) }
}
