import { Link } from 'react-router'
import { useNow } from '../../components/useNow'
import { card } from '../../components/ui'
import { useNowNext } from '../../life/services/planQueries'
import { todayISODate } from '../../life/shared/lib/money'
import { useCopy } from '../../themes/look'
import { momentRows } from './planLayout'

/**
 * Today's "Plan · now" card: the block under way with its time left, and the next block (one tied
 * to a habit says what it closes). Hidden when today has no blocks. "Full day" opens the plan.
 */
export function TodayPlanCard() {
  const now = new Date(useNow(30_000))
  const minute = now.getHours() * 60 + now.getMinutes()
  const moment = useNowNext(todayISODate(), minute)
  const words = useCopy().screen
  if (!moment || moment.count === 0) return null
  const rows = momentRows(moment, moment.onPlan)
  return (
    <section className={`${card} flex flex-col gap-3`} aria-label="Plan now">
      <div className="flex items-center justify-between">
        <p className="eyebrow">{words.planHeading}</p>
        <Link
          to="/habits?tab=plan"
          className="hit press inline-grid min-h-9 place-items-center text-[13px] font-semibold text-accent"
        >
          Full day
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-[15px] text-muted">Nothing more planned today.</p>
      ) : (
        rows.map((row) => (
          <div key={row.tag} className="flex items-start gap-3">
            <span
              className={`mono mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[13px] font-bold ${row.tag === 'NOW' ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-fg'}`}
            >
              {row.tag === 'NOW' ? words.planNow : words.planNext}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{row.title}</p>
              <p
                className={`mt-0.5 text-[13px] ${row.closes ? 'font-semibold text-pr' : 'text-muted'}`}
              >
                {row.line}
              </p>
              {row.progress != null && (
                <div className="mt-1.5 h-1.5 rounded-full bg-surface-2" aria-hidden>
                  <div
                    className="h-1.5 rounded-full bg-accent"
                    style={{ width: `${Math.round(Math.min(1, row.progress) * 100)}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        ))
      )}
    </section>
  )
}
