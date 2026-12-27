import { Fragment } from 'react'
import type { FoodDay } from '../../domain/health/food'
import { kcalText } from './energyView'

const MACRO_COLOR = { protein: 'bg-protein', carb: 'bg-carbs', fat: 'bg-fat' } as const

/** Protein, carbs and fat eaten, each against its goal when one is set. */
export function Macros({ food }: { food: FoodDay }) {
  if (food.macros.length === 0) return null
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
      {food.macros.map((m) => (
        <Fragment key={m.key}>
          <span className="text-[15px] font-semibold">{m.name}</span>
          <span aria-hidden="true" className="block h-2 overflow-hidden rounded bg-surface-2">
            {m.goal != null && (
              <span
                className={`block h-full rounded ${MACRO_COLOR[m.key]}`}
                style={{ width: `${Math.round(m.pct * 100)}%` }}
              />
            )}
          </span>
          <span className="tabular text-right text-[13px] whitespace-nowrap">
            <b className="text-[15px] text-fg">{m.have}</b>
            <span className="text-muted">{m.goal != null ? ` / ${m.goal} g` : ' g'}</span>
          </span>
        </Fragment>
      ))}
    </div>
  )
}

/** What was burned, and how the day's eating sits against it. */
export function Burned({ food }: { food: FoodDay }) {
  const b = food.burned
  if (!b) return null
  return (
    <p className="tabular text-[13px] text-muted">
      {b.partial ? 'Burned so far' : 'Burned'} {kcalText(b.kcal)} kcal
      {b.word === 'even' ? (
        ' · even'
      ) : (
        <>
          {' · '}
          <b className={b.word === 'under' ? 'text-beat' : 'text-warn'}>
            {kcalText(b.gap)} {b.word}
          </b>
          {b.partial ? ' for now' : ''}
        </>
      )}
    </p>
  )
}
