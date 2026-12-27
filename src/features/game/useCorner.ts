import { quoteOfDay } from '../../life/features/game/inspire'
import { useCareer, useRounds } from '../../life/services/game'
import { useDay, useSettings } from '../../life/services/queries'
import { updateSettings } from '../../life/services/settings'
import { todayISODate } from '../../life/shared/lib/money'
import { useLibrary } from '../../themes/library'
import type { Quote } from '../../themes/library'
import type { TodayHabitStatus } from '../../life/features/habits/types'
import { attempt } from '../habits/HabitControls'

export interface Corner {
  quote: Quote
  /** The habits still open today. */
  open: TodayHabitStatus[]
  /** Behind on the day: it is pending, something is open and it is past 17:00. */
  behind: boolean
  /** When the evening review opens. */
  reviewHour: number
  isSaved: boolean
  toggleSaved: () => void
}

/**
 * The day's quote from the look's library, with what is left to land and whether it is saved. Shared
 * by every look's inspiration panel (Roadwork's corner talk, the Chase's dressing room); null while
 * loading or when the library is empty.
 */
export function useCorner(): Corner | null {
  const today = todayISODate()
  const day = useDay(today)
  const rounds = useRounds(today)
  const career = useCareer(today)
  const settings = useSettings()
  const { quotes } = useLibrary()
  if (!day || !rounds || !settings) return null
  const open = rounds.filter((r) => !r.done).map((r) => r.status)
  const behind = day.state === 'pending' && open.length > 0
  const tag = career?.recentLoss
    ? 'lost-day'
    : behind && new Date().getHours() >= 17
      ? 'behind'
      : undefined
  const quote = quoteOfDay(quotes, today, tag)
  if (!quote) return null
  const saved = settings.savedQuotes ?? []
  const isSaved = saved.includes(quote.id)
  const toggleSaved = () =>
    void attempt(() =>
      updateSettings({
        savedQuotes: isSaved ? saved.filter((id) => id !== quote.id) : [...saved, quote.id],
      }),
    )
  return { quote, open, behind, reviewHour: settings.reviewStartHour ?? 20, isSaved, toggleSaved }
}
