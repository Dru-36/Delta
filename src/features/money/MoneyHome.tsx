import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { IconTile } from '../../components/Icon'
import { PlusIcon } from '../../components/icons'
import { showToast } from '../../components/toast'
import { btn, card, well } from '../../components/ui'
import { formatWholeINR } from '../../life/shared/lib/money'
import {
  addDefaultCategories,
  DEFAULT_CATEGORIES,
  ensureMonthBudgets,
} from '../../life/services/moneyBudgets'
import {
  useCaptureInbox,
  useMoneyData,
  usePlannedLine,
  useTrainingDates,
  type MoneyData,
} from '../../life/services/moneyQueries'
import { todayISODate } from '../../life/shared/lib/money'
import { attempt } from './moneyUi'
import { CategoryRingLink, MonthLine, MonthRingView } from './MoneyRings'
import { toSortCount } from './sortView'
import { MoneyTabs } from './MoneyTabs'
import {
  categoryRings,
  fullMonth,
  monthCard,
  monthRing,
  netWorth,
  recentGroups,
  signedINR,
  spotted,
} from './moneyView'

const tone = { out: 'text-fg', in: 'text-[var(--pr)]', move: 'text-muted' } as const

/** First run: an account, then categories (Arc's starters or your own). Never sample entries. */
function FirstRun({
  data,
  year,
  monthIndex,
}: {
  data: MoneyData
  year: number
  monthIndex: number
}) {
  const hasAccount = data.accounts.length > 0
  const hasCategory = data.categories.some((c) => c.kind !== 'income')
  const [busy, setBusy] = useState(false)
  const addStarters = async () => {
    setBusy(true)
    if (await attempt(() => addDefaultCategories(year, monthIndex)))
      showToast('Starter categories added')
    setBusy(false)
  }
  return (
    <section aria-label="Set up money" className={`${card} flex flex-col gap-4`}>
      <div>
        <p className="eyebrow">Set up</p>
        <p className="mt-1 text-[15px] text-muted">
          Two steps and Money can tell you what is safe to spend each day.
        </p>
      </div>
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <p className="text-[16px] font-semibold">
          1. Where your money lives {hasAccount && <span className="text-[var(--pr)]">· done</span>}
        </p>
        <p className="text-[13px] text-muted">
          A bank account, cash or a credit card, with what is in it now.
        </p>
        {!hasAccount && (
          <Link to="accounts/new" className={`${btn.primary} grid place-items-center`}>
            Add an account
          </Link>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <p className="text-[16px] font-semibold">
          2. What you plan to spend{' '}
          {hasCategory && <span className="text-[var(--pr)]">· done</span>}
        </p>
        {!hasCategory && (
          <>
            <ul className={`${well} flex flex-col gap-1 text-[15px]`}>
              {DEFAULT_CATEGORIES.map((c) => (
                <li key={c.name} className="flex justify-between gap-2">
                  <span>{c.name}</span>
                  <span className="tabular text-muted">
                    {formatWholeINR(c.monthlyBudget)} a month
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={btn.primary}
                disabled={busy}
                onClick={() => void addStarters()}
              >
                Use these
              </button>
              <Link to="budgets/new" className={`${btn.secondary} grid place-items-center`}>
                Add my own
              </Link>
            </div>
            <p className="text-[13px] text-muted">You can change every amount later.</p>
          </>
        )}
      </div>
    </section>
  )
}

/** The Money tab: the month as a ring, a ring per budget, the latest entries, net worth. */
export function MoneyHome() {
  const today = todayISODate()
  const [year, month] = today.split('-').map(Number) as [number, number]
  const monthIndex = month - 1
  const data = useMoneyData()
  const planned = usePlannedLine(today)
  const training = useTrainingDates(`${today.slice(0, 7)}-01`, today)
  const inbox = useCaptureInbox(data)

  // Each planned category gets this month's plan row (last month's, else its default), as Arc did.
  const categoryCount = data?.categories.length ?? 0
  useEffect(() => {
    if (categoryCount > 0) void ensureMonthBudgets(year, monthIndex).catch(() => undefined)
  }, [categoryCount, year, monthIndex])

  const view = useMemo(() => {
    if (!data) return null
    return {
      ring: monthRing(monthCard(data, today, planned), today),
      cats: categoryRings(data, today),
      groups: recentGroups(data, today),
      worth: netWorth(data.accounts),
      spotted: spotted(data, today, training ?? new Set()),
    }
  }, [data, today, planned, training])

  const toSort = data ? toSortCount(inbox.items, data.transactions, today) : 0
  const setUp = data && data.accounts.length > 0 && data.categories.some((c) => c.kind !== 'income')

  return (
    <div className="flex flex-col gap-6">
      <MoneyTabs
        active="month"
        title="Money"
        trailing={
          <Link to="add" aria-label="Add entry" className={btn.icon}>
            <PlusIcon />
          </Link>
        }
      />

      {toSort > 0 && (
        <Link
          to="inbox"
          className="press flex min-h-11 items-center gap-3 rounded-[14px] bg-accent px-3.5 py-3 text-accent-fg"
        >
          <span className="figure text-[20px]">{toSort}</span>
          <span className="min-w-0 flex-1 text-[15px] font-semibold">
            {toSort === 1 ? 'payment to sort' : 'payments to sort'}
          </span>
          <span className="text-[13px] font-semibold">Sort</span>
        </Link>
      )}

      {data && !setUp && <FirstRun data={data} year={year} monthIndex={monthIndex} />}

      {view && setUp && (
        <>
          <section aria-label="Left to spend this month" className="flex flex-col gap-3">
            <p className="eyebrow text-center">{fullMonth(today)}</p>
            <MonthRingView ring={view.ring} />
            <MonthLine ring={view.ring} />
          </section>

          <section aria-label="Budgets" className="flex flex-col gap-2">
            {view.cats.rings.length > 0 && (
              <ul className="grid grid-cols-3 gap-x-2 gap-y-4">
                {view.cats.rings.map((r) => (
                  <li key={r.id} className="min-w-0">
                    <CategoryRingLink ring={r} />
                  </li>
                ))}
              </ul>
            )}
            {view.cats.unplanned.length > 0 && (
              <p className="text-[13px] text-muted">
                No plan:{' '}
                {view.cats.unplanned.map((c) => `${c.name} ${formatWholeINR(c.spent)}`).join(' · ')}
              </p>
            )}
            <Link
              to="budgets"
              className="hit grid min-h-11 place-items-center self-center px-4 text-[13px] font-semibold text-accent"
            >
              Edit budgets
            </Link>
          </section>

          {view.spotted && (
            <section
              aria-label="Spotted"
              className="flex flex-col gap-1.5 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3.5"
            >
              <p className="eyebrow !text-accent">Spotted</p>
              <p className="text-[13px] leading-normal">{view.spotted}</p>
            </section>
          )}

          <section aria-label="Recent" className="flex flex-col">
            <div className="flex items-center justify-between">
              <h2 className="eyebrow">Recent</h2>
              <Link
                to="transactions"
                className="hit -my-2 grid min-h-11 place-items-center text-[13px] font-semibold text-accent"
              >
                All
              </Link>
            </div>
            {view.groups.length === 0 && (
              <p className="border-t border-line py-3 text-[15px] text-muted">
                Nothing logged yet.{' '}
                <Link to="add" className="font-semibold text-accent">
                  Log a spend
                </Link>
              </p>
            )}
            {view.groups.map((g) => (
              <div key={g.date} className="flex flex-col">
                <div className="flex items-baseline justify-between pt-3 pb-1">
                  <h3 className="eyebrow">{g.label}</h3>
                  <span className="tabular text-[13px] text-muted">{g.total}</span>
                </div>
                {g.rows.map((t) => (
                  <Link
                    key={t.id}
                    to={`transactions/${t.id}`}
                    className="press flex min-h-14 items-center gap-3 border-t border-line py-2"
                  >
                    <IconTile name={t.icon} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{t.what}</span>
                      <span className="block truncate text-[13px] text-muted">{t.sub}</span>
                    </span>
                    <span className={`tabular shrink-0 text-[15px] font-semibold ${tone[t.tone]}`}>
                      {t.amount}
                    </span>
                  </Link>
                ))}
              </div>
            ))}
          </section>

          <section aria-label="Net worth">
            <Link
              to="accounts"
              className="press flex min-h-11 items-center justify-between gap-2 border-t border-line pt-2"
            >
              <span className="eyebrow">Net worth</span>
              <span className={`figure text-[20px] ${view.worth < 0 ? 'text-warn' : ''}`}>
                {signedINR(view.worth)}
              </span>
            </Link>
          </section>
        </>
      )}

      {data && (
        <Link
          to="settings"
          className="hit min-h-11 self-start py-2 text-[13px] font-semibold text-muted"
        >
          Bank SMS capture
        </Link>
      )}
    </div>
  )
}
