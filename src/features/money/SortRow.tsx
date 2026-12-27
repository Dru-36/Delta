import { useState, type ReactNode } from 'react'
import type { Category } from '../../life/features/finance/types'
import { formatINR } from '../../life/shared/lib/money'
import '../habits/focus.css'
import '../review/review.css'
import './sort.css'

/** The Avoidable pill: one tap on, one tap off, on any payment of any size. */
export function AvoidPill({
  on,
  name,
  small = false,
  onChange,
}: {
  on: boolean
  /** Which payment, for a screen reader. */
  name: string
  small?: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Avoidable, ${name}`}
      className={`rv-chip so-avoid ${small ? 'so-avoid-sm hit' : ''} ${on ? 'is-on' : ''}`}
      onClick={() => onChange(!on)}
    >
      Avoidable
    </button>
  )
}

/** Category chips. `apart` ones (loans, investments, money lent) come last, dashed. */
export function CategoryChips({
  options,
  apart = [],
  value,
  onPick,
}: {
  options: Category[]
  apart?: Category[]
  value: string | null
  onPick: (id: string) => void
}) {
  return (
    <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
      {[...options, ...apart].map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={c.id === value}
          className={`rv-chip so-chip ${apart.includes(c) ? 'so-apart' : ''} ${c.id === value ? 'is-on' : ''}`}
          onClick={() => onPick(c.id!)}
        >
          {c.name}
        </button>
      ))}
    </div>
  )
}

const link = 'min-h-11 min-w-0 truncate text-left text-[15px] font-semibold so-link'

/**
 * One payment. Without a category it offers three likely ones and "All categories"; with one it is
 * a single line whose category opens the chips to change it. Avoidable is always there.
 */
export function SortRow({
  name,
  amount,
  hint,
  extra,
  category,
  remembered = false,
  likely = [],
  options,
  apart,
  avoidable,
  onPick,
  onAvoidable,
  more,
}: {
  name: string
  amount: number
  /** A muted line under the name: the date, or what is odd about it. */
  hint?: string
  /** Shown above the chips: the account to pick, or "Already logged". */
  extra?: ReactNode
  category: Category | null
  /** Filed just now by the owner's pick, which the next payment there will follow. */
  remembered?: boolean
  likely?: Category[]
  options: Category[]
  apart: Category[]
  avoidable: boolean
  onPick: (categoryId: string) => void
  onAvoidable: (on: boolean) => void
  /** Shown under the chips while they are all open. */
  more?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const pick = (id: string) => {
    setOpen(false)
    onPick(id)
  }
  const head = (
    <div className="flex items-baseline justify-between gap-3">
      <p className="min-w-0 truncate text-[17px] font-semibold">{name}</p>
      <p className="figure shrink-0 text-[24px] leading-none">{formatINR(amount)}</p>
    </div>
  )
  const pill = <AvoidPill on={avoidable} name={name} onChange={onAvoidable} />

  if (category)
    return (
      <li aria-label={name} className="rv-row flex flex-col gap-1 pt-3 pb-1.5">
        {head}
        {hint && <p className="text-[13px] text-muted">{hint}</p>}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${category.name}, change the category of ${name}`}
            className={link}
            onClick={() => setOpen((o) => !o)}
          >
            {category.name}
            {remembered ? ' · remembered' : ''}
          </button>
          {pill}
        </div>
        {open && (
          <div className="flex flex-col gap-1 pt-1.5 pb-2.5">
            <CategoryChips options={options} apart={apart} value={category.id!} onPick={pick} />
            {more}
          </div>
        )}
      </li>
    )

  return (
    <li aria-label={name} className="rv-row flex flex-col gap-2.5 py-3.5">
      <div className="flex flex-col gap-0.5">
        {head}
        {hint && <p className="text-[13px] text-muted">{hint}</p>}
      </div>
      {extra}
      <CategoryChips
        options={open ? options : likely}
        apart={open ? apart : []}
        value={null}
        onPick={pick}
      />
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          aria-expanded={open}
          className={link}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? 'Show fewer' : 'All categories'}
        </button>
        {pill}
      </div>
      {open && more}
    </li>
  )
}
