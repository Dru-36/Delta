import { Link } from 'react-router'
import { card } from '../../components/ui'
import type { LocalDate } from '../../domain/dates'
import type { FoodDay } from '../../domain/health/food'
import { useCopy } from '../../themes/look'
import { kcalText } from './energyView'
import { Burned, Macros } from './foodParts'
import { healthPath, updatedAt } from './format'
import { useFoodDay } from './useTodayHealth'

const spoken = (f: FoodDay): string => {
  const c = f.calories
  const parts = [`${kcalText(c.eaten)}${c.goal != null ? ` of ${kcalText(c.goal)}` : ''} kcal eaten`]
  if (f.state === 'over' && c.over) parts.push(`${kcalText(c.over)} over`)
  else if (f.state === 'under' && c.left != null) parts.push(`${kcalText(c.left)} left`)
  for (const m of f.macros) parts.push(`${m.name} ${m.have}${m.goal != null ? ` of ${m.goal}` : ''} g`)
  if (f.burned) parts.push(`burned ${kcalText(f.burned.kcal)}, ${f.burned.word === 'even' ? 'even' : `${kcalText(f.burned.gap)} ${f.burned.word}`}`)
  return `Food: ${parts.join(', ')}`
}

/**
 * Today, between Activity and My Day: calories eaten against your daily goal, the three macros, and
 * how that sits against what you burned. Food comes from the Fitbit food log. The card opens the
 * Energy screen for the day. Not shown for a future day or before Fitbit has sent anything.
 */
export function FoodCard({ date }: { date: LocalDate }) {
  const f = useFoodDay(date)
  const words = useCopy().screen
  if (!f) return null
  const { food, mode, isToday, lastGood } = f
  const c = food.calories
  const over = food.state === 'over'
  const foodOff = mode === 'food-off'

  return (
    <section aria-label="Food" className="mt-4 flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="serif text-[22px] leading-none font-medium">{words.foodHeading}</h2>
        {isToday && lastGood && <span className="tabular text-[13px] whitespace-nowrap text-muted">From Fitbit · Updated {updatedAt(lastGood)}</span>}
      </div>
      <Link to={healthPath('energy', date)} aria-label={spoken(food)} className={`${card} press flex min-h-11 flex-col gap-4`}>
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="figure text-[44px] leading-[0.95]">{kcalText(c.eaten)}</span>
            <span className="tabular text-[13px] whitespace-nowrap text-muted">{c.goal != null ? `of ${kcalText(c.goal)} kcal eaten` : 'kcal eaten'}</span>
          </div>
          {food.state !== 'nothing' && c.goal != null && (
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className={`figure text-[30px] leading-[0.95] ${over ? 'text-warn' : 'text-accent'}`}>{kcalText(over ? c.over! : c.left!)}</span>
              <span className="text-[13px] text-muted">{over ? 'over' : 'left'}</span>
            </span>
          )}
        </div>

        {c.goal != null && food.state !== 'nothing' && (
          <span aria-hidden="true" className="block h-2 overflow-hidden rounded bg-surface-2">
            <span className={`block h-full rounded ${over ? 'bg-warn' : 'bg-fg'}`} style={{ width: `${Math.round(c.pct * 100)}%` }} />
          </span>
        )}

        {food.state === 'nothing' && !foodOff && mode !== 'pending' && (
          <span className="text-[13px] leading-snug text-muted">
            {isToday ? 'Nothing in your Fitbit food log yet today. Log meals in the Fitbit app; they show here on the next update.' : 'Nothing logged in Fitbit that day.'}
          </span>
        )}
        {foodOff && <span className="text-[13px] leading-snug text-muted">Allow your food log in Settings</span>}

        {food.macros.length > 0 && (
          <div className="mt-1.5 border-t border-line pt-4">
            <Macros food={food} />
          </div>
        )}

        {food.hint && <p className="rounded-xl bg-surface-2 px-3 py-2 text-[13px] leading-snug">{food.hint}</p>}

        <Burned food={food} />
      </Link>
      {food.noGoals && (
        <Link to="/settings/goals" className="hit tabular min-h-11 self-start py-2 text-[13px] font-semibold text-accent">
          Set daily goals
        </Link>
      )}
    </section>
  )
}
