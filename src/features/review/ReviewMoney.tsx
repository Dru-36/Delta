import { Link } from 'react-router'
import { useCaptureInbox, useMoneyData } from '../../life/services/moneyQueries'
import { todayISODate } from '../../life/shared/lib/money'
import { dayMonth, moneySetUp } from '../money/moneyView'
import { sortLists, sortSubLine, sortTitle } from '../money/sortView'
import '../money/sort.css'

/**
 * The evening review's way into the day's money: how many payments wait for a category, and how many
 * were made. Money never decides a day, so closing it doesn't wait for this. `quiet` shows it only
 * when something waits.
 */
export function ReviewMoney({ date, quiet = false }: { date: string; quiet?: boolean }) {
  const data = useMoneyData()
  const inbox = useCaptureInbox(data)
  const today = todayISODate()
  if (!data || !moneySetUp(data)) return null
  const lists = sortLists(inbox.items, data.transactions, date, today)
  if (lists.left === 0 && (quiet || lists.payments === 0)) return null
  return (
    <section aria-label="Money" className="flex flex-col">
      <h2 className="mt-1 text-[11px] font-bold tracking-[0.08em] text-muted uppercase">Money</h2>
      <div className="rv-list">
        <Link
          to={`/money/inbox?review=${date}`}
          className="rv-row press flex min-h-16 items-center justify-between gap-3 py-3"
        >
          <span className="min-w-0">
            <span className="block text-[17px] leading-snug font-medium">
              {sortTitle(lists.left)}
            </span>
            <span className="mt-0.5 block text-[13px] text-muted">
              {sortSubLine(lists, date === today ? 'today' : `on ${dayMonth(date)}`)}
            </span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold so-link">
            {lists.left > 0 ? 'Sort' : 'Look over'}
          </span>
        </Link>
      </div>
    </section>
  )
}
