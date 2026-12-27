import { Link } from 'react-router'
import { card } from '../../components/ui'
import { useGoals } from '../../life/services/goalQueries'
import { todayISODate } from '../../life/shared/lib/money'
import { useCopy } from '../../themes/look'
import { GoalBar, paceColor } from './GoalBar'
import { todayGoalsView } from './goalView'

/** Today's goals card: only goals that are behind, then one line for the rest. Hidden with no goals. */
export function TodayGoalsCard() {
  const today = todayISODate()
  const goals = useGoals(today)
  const words = useCopy().screen
  const view = goals ? todayGoalsView(goals, today) : null
  if (!view) return null
  const first = view.behind[0]
  return (
    <section aria-label="Goals" className={`${card} flex flex-col gap-1`}>
      <p className="eyebrow">{words.goalsHeading}</p>
      {first ? (
        <Link to="/habits?tab=goals" className="press flex flex-col gap-1">
          <span className="line-clamp-2 text-[15px] leading-snug font-semibold">{first.name}</span>
          <span className={`text-[13px] font-semibold ${paceColor(first.status)}`}>
            {first.label}
          </span>
          <GoalBar percent={first.percent} expected={first.expected} status={first.status} />
          <span className="text-[13px] text-muted">{first.detail}</span>
        </Link>
      ) : (
        view.restLine && (
          <p className="text-[15px] font-semibold text-[var(--pr)]">{view.restLine}</p>
        )
      )}
      <Link
        to="/habits?tab=goals"
        className="press -mb-2 inline-flex min-h-11 items-center text-[13px] font-semibold text-accent"
      >
        {view.behind.length > 1
          ? `${view.behind.length - 1} more · All ${view.total}`
          : `All ${view.total}`}
      </Link>
    </section>
  )
}
