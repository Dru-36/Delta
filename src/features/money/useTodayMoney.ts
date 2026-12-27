import { useMemo } from 'react'
import { useCaptureInbox, useMoneyData, usePlannedLine } from '../../life/services/moneyQueries'
import { todayISODate } from '../../life/shared/lib/money'
import { todayMoney } from './moneyView'
import { toSortCount } from './sortView'

/** Today's money and how many payments wait to be sorted. Null until an account and a category exist. */
export function useTodayMoney() {
  const today = todayISODate()
  const data = useMoneyData()
  const planned = usePlannedLine(today)
  const inbox = useCaptureInbox(data)
  const view = useMemo(
    () => (data ? todayMoney(data, today, planned) : null),
    [data, today, planned],
  )
  return view && data ? { view, toSort: toSortCount(inbox.items, data.transactions, today) } : null
}
