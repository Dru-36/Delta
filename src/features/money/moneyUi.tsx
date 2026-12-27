/** Small pieces the Money screens share: a write that reports failure, rupee fields, the pace bar. */
import { SwitchMark } from '../../components/SwitchMark'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { showToast } from '../../components/toast'
import { input } from '../../components/ui'
import { rupeesToPaise } from '../../life/features/finance/ledger'

/** Runs a money write and says so, in a toast, when it is refused. Returns whether it worked. */
export async function attempt(run: () => Promise<unknown>): Promise<boolean> {
  try {
    await run()
    return true
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'That did not save. Try again.')
    return false
  }
}

/** Rupees typed in a field to paise; '' is 0, anything unreadable is null. */
export function rupeesText(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, '')
  if (clean === '') return 0
  if (!/^-?\d+(\.\d{0,2})?$/.test(clean)) return null
  return rupeesToPaise(Number(clean))
}

/** Paise to the text a rupee field starts with. */
export const paiseText = (paise: number | null | undefined): string =>
  paise ? String(paise / 100) : ''

/** A labelled text field. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="eyebrow">{label}</span>
      {children}
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
    </label>
  )
}

/** A rupee field with ₹ in front. */
export function RupeeInput({
  value,
  onChange,
  placeholder = '0',
  label,
}: {
  value: string
  onChange: (text: string) => void
  placeholder?: string
  label: string
}) {
  return (
    <span className="relative flex items-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 text-[17px] text-muted"
      >
        ₹
      </span>
      <input
        aria-label={label}
        className={`${input} tabular pl-7`}
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  )
}

/** The month bar: spend filled, a tick where the month is. */
export function PaceBar({
  usedPct,
  monthPct,
  over,
  thin = false,
}: {
  usedPct: number
  monthPct: number
  over: boolean
  thin?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative block ${thin ? 'h-1.5' : 'h-2'} rounded bg-surface-2`}
    >
      <span
        className={`block h-full rounded ${over ? 'bg-warn' : 'bg-fg'}`}
        style={{ width: `${Math.round(usedPct)}%` }}
      />
      <span
        className="absolute -top-1 w-0.5 rounded-sm bg-accent"
        style={{ left: `${Math.min(99, Math.round(monthPct))}%`, height: thin ? 14 : 16 }}
      />
    </span>
  )
}

/** A toggle row: a label and a switch, 44 px tall. */
export function Toggle({
  label,
  hint,
  on,
  onChange,
}: {
  label: string
  hint?: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="press flex min-h-11 w-full items-center gap-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
      <SwitchMark on={on} />
    </button>
  )
}

/** Goes back where the screen was opened from, else to `fallback` (a link opened directly). */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate()
  const location = useLocation()
  return () => (location.key === 'default' ? navigate(fallback) : navigate(-1))
}
