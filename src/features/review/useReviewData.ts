/** One date's review data, live: where each open habit stands, the facts behind auto habits, the last Fitbit sync. */
import { useLiveQuery } from 'dexie-react-hooks'
import {
  lastFitbitSync,
  loadFacts,
  type AutoGoals,
  type DayFacts,
} from '../../life/services/autoFacts'
import { nightOutDates } from '../../life/features/finance/nightOut'
import { daysToFinish, habitScore, type DayToFinish } from '../../life/services/days'
import { minutesTrained } from '../../life/services/dayOffs'
import { allCategories, listTransactionsInRange } from '../../life/services/moneyData'
import { shiftISODate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import { useMinute } from './useReviewState'

export interface ReviewData {
  open: Map<string, 'manual' | 'waiting' | 'missed' | 'met'>
  autoMissed: number
  facts: DayFacts
  goals: AutoGoals
  syncedAt: string | null
  /** Night-out spend in Money the evening before the date (for the review's guess). */
  nightOutLastNight: boolean
  /** Minutes trained that day, here or by Fitbit. */
  trainedMinutes: number
}

export function useReviewData(date: string): ReviewData | undefined {
  const tick = useMinute()
  return useLiveQuery(async () => {
    const now = new Date()
    const eve = shiftISODate(date, -1)
    const [score, { facts, goals }, syncedAt, txs, categories, trainedMinutes] = await Promise.all([
      habitScore(date, now),
      loadFacts([date]),
      lastFitbitSync(),
      listTransactionsInRange(eve, `${eve}~`),
      allCategories(),
      minutesTrained(date),
    ])
    return {
      open: score.open,
      autoMissed: score.autoMissed,
      facts: facts.get(date) as DayFacts,
      goals,
      syncedAt,
      trainedMinutes,
      nightOutLastNight: nightOutDates(txs, categories, eve, eve).has(eve),
    }
  }, [date, tick])
}

/** Open days still to finish other than `date`, for "Earlier days still open". */
export function useEarlierOpenDays(date: string): DayToFinish[] | undefined {
  const tick = useMinute()
  return useLiveQuery(async () => {
    const now = new Date()
    const days = await daysToFinish(todayISODate(), { includeToday: false, now })
    return days.filter((d) => d.date !== date)
  }, [date, tick])
}
