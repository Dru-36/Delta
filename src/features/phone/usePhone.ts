import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { useNow } from '../../components/useNow'
import type { LocalDate } from '../../domain/dates'
import { autoParts } from '../../life/features/habits/types'
import { phoneLimits, phoneTimes, type PhoneTimesByDate } from '../../life/services/phoneTimes'
import { phoneUse, type PhoneUse } from '../../life/services/phoneUse'
import { useHabits } from '../../life/services/queries'
import { buildPhoneView, type PhoneLimits, type PhoneView } from './phoneView'

export interface Phone {
  view: PhoneView
  limit: PhoneLimits
  now: Date
}

/** A date's phone use, or null until the phone has sent any (or while it is read). */
export function usePhone(date: LocalDate): Phone | null {
  const data = useLiveQuery(
    async (): Promise<{ use: PhoneUse; times: PhoneTimesByDate }> => ({
      use: await phoneUse(),
      times: await phoneTimes(),
    }),
    [],
  )
  const habits = useHabits()
  const now = useNow(60_000)
  return useMemo(() => {
    if (!data || !habits || data.use.asOf === null) return null
    // The set times are the habit's; without one, its defaults.
    const part = habits
      .flatMap((habit) => autoParts(habit.auto))
      .find((p) => p.source === 'phone_times')
    const at = new Date(now)
    return {
      view: buildPhoneView(date, data.use, data.times, at),
      limit: phoneLimits(part ?? { source: 'phone_times' }),
      now: at,
    }
  }, [data, habits, date, now])
}
