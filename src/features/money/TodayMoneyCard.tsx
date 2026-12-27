import { Link } from 'react-router'
import { card } from '../../components/ui'
import { formatWholeINR } from '../../life/shared/lib/money'
import { currentRate, rateSlipping, requiredRate } from '../../themes/chase/maths'
import { CHASE_WORDS } from '../../themes/chase/copy'
import { useCopy, useLook } from '../../themes/look'
import { PaceBar } from './moneyUi'
import type { TodayMoney } from './moneyView'
import { toSortLine } from './sortView'
import { useTodayMoney } from './useTodayMoney'

/**
 * Today's Money card (Main2.dc.html): what is safe to spend today as the one big number, what was
 * spent today, the month's pace bar and what is left, and payments waiting to be sorted. Not shown
 * until money is set up (an account and a spending category).
 */
export function TodayMoneyCard() {
  const money = useTodayMoney()
  const words = useCopy().screen
  const chase = useLook() === 'chase'
  if (!money) return null
  const { view, toSort } = money
  if (chase) return <ChaseMoneyCard view={view} toSort={toSort} />
  const over = view.overToday > 0
  return (
    <section aria-label="Money" className={`${card} flex flex-col gap-2.5`}>
      <div className="flex items-center justify-between">
        <p className="eyebrow">{words.moneyHeading}</p>
        <Link
          to="/money"
          className="hit -my-2 grid min-h-11 place-items-center text-[13px] font-semibold text-accent"
        >
          Open
        </Link>
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">
            {over ? 'Over today’s line by' : words.safeToday}
          </p>
          <p className={`figure mt-1 text-[30px] leading-none ${over ? 'text-warn' : ''}`}>
            {formatWholeINR(over ? view.overToday : view.safe)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[13px] text-muted">Spent today</p>
          <p className="figure mt-1 text-[30px] leading-none">{formatWholeINR(view.spentToday)}</p>
        </div>
      </div>
      <PaceBar usedPct={view.usedPct} monthPct={view.monthPct} over={view.monthOver > 0} thin />
      <p className="text-[13px] text-muted">
        {view.monthOver > 0
          ? `${formatWholeINR(view.monthOver)} over in ${view.monthName}`
          : `${formatWholeINR(view.monthLeft)} left in ${view.monthName}`}{' '}
        ·{' '}
        <b
          className={
            view.pace.tone === 'warn' || view.pace.tone === 'over'
              ? 'text-warn'
              : view.pace.tone === 'good'
                ? 'text-[var(--pr)]'
                : 'text-fg'
          }
        >
          {words.pace[view.pace.word] ?? view.pace.word}
        </b>
      </p>
      {toSort > 0 && (
        <Link
          to="/money/inbox"
          className="press flex min-h-11 items-center justify-between rounded-[10px] bg-surface-2 px-3 text-[15px] font-semibold"
        >
          <span>{toSortLine(toSort)}</span>
          <span className="text-accent">Sort</span>
        </Link>
      )}
    </section>
  )
}

/**
 * The Chase's money card: the month's budget as a run chase. The required rate is what is left over
 * the days still to come; the current rate is what has been spent a day so far. Same numbers as the
 * card above (todayMoney), phrased as a rate.
 */
function ChaseMoneyCard({ view, toSort }: { view: TodayMoney; toSort: number }) {
  const words = useCopy().screen
  const required = requiredRate({
    monthLeftPaise: view.monthLeft,
    monthOverPaise: view.monthOver,
    day: view.day,
    daysInMonth: view.daysInMonth,
  })
  const current = currentRate(view.monthSpent, view.day)
  const slipping = rateSlipping(current, required)
  const over = view.overToday > 0
  return (
    <section aria-label="Money" className="ch-card">
      <div className="flex items-center justify-between">
        <p className="ch-k">{words.moneyHeading}</p>
        <Link
          to="/money"
          className="hit -my-2 grid min-h-11 place-items-center text-[13px] font-bold text-[var(--need-text)]"
        >
          Open
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="ch-well p-2.5">
          <p className="ch-k">{CHASE_WORDS.requiredRate}</p>
          <p className="ch-t mt-1 text-[34px]">
            {required.state === 'spent' ? '—' : formatWholeINR(required.paise)}
          </p>
          <p className="text-[13px] text-[var(--chalk-soft)]">
            {required.state === 'spent'
              ? CHASE_WORDS.budgetGone
              : required.state === 'last-day'
                ? CHASE_WORDS.lastDay
                : CHASE_WORDS.aDayLeft(required.daysLeft)}
          </p>
        </div>
        <div className="ch-well p-2.5">
          <p className="ch-k">{CHASE_WORDS.currentRate}</p>
          <p className={`ch-t mt-1 text-[34px] ${slipping ? 'ch-short' : ''}`}>
            {formatWholeINR(current)}
          </p>
          <p className="text-[13px] text-[var(--chalk-soft)]">{CHASE_WORDS.aDaySoFar}</p>
        </div>
      </div>
      <p className="text-[13px] text-[var(--chalk-dim)]">
        {over
          ? `${formatWholeINR(view.overToday)} over today’s line`
          : `${formatWholeINR(view.safe)} ${words.safeToday.toLowerCase()}`}{' '}
        ·{' '}
        {view.monthOver > 0
          ? `${formatWholeINR(view.monthOver)} over in ${view.monthName}`
          : `${formatWholeINR(view.monthLeft)} left in ${view.monthName}`}{' '}
        ·{' '}
        <b className={slipping ? 'ch-short' : ''}>{words.pace[view.pace.word] ?? view.pace.word}</b>
      </p>
      {toSort > 0 && (
        <Link
          to="/money/inbox"
          className="press ch-well flex min-h-11 items-center justify-between px-3 text-[15px] font-semibold"
        >
          <span>{toSortLine(toSort)}</span>
          <span className="ch-need">Sort</span>
        </Link>
      )}
    </section>
  )
}
