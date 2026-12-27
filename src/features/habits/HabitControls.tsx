import { useState, type CSSProperties } from 'react'
import { CheckIcon } from '../../components/icons'
import { Sheet } from '../../components/Sheet'
import { showToast } from '../../components/toast'
import { btn } from '../../components/ui'
import { amountStep } from '../../life/features/habits/habitLogging'
import type { CheckinState, TodayHabitStatus } from '../../life/features/habits/types'
import { setCheckin, toggleBooleanLog, upsertHabitLog } from '../../life/services/habits'

/** Runs a habit write and says so when it is refused (a closed day, a missing habit). */
export async function attempt(run: () => Promise<unknown>): Promise<boolean> {
  try {
    await run()
    return true
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'That did not save. Try again.')
    return false
  }
}

/** The facets that fly off a tick as it lands: how far round each goes, and how far out. */
const SHARDS = Array.from({ length: 8 }, (_, i) => ({ a: i * 45 + 12, d: i % 2 ? -26 : -31 }))

function Burst() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {SHARDS.map(({ a, d }) => (
        <i
          key={a}
          className="tick-shard"
          style={{ '--a': `${a}deg`, '--d': `${d}px` } as CSSProperties}
        />
      ))}
    </span>
  )
}

/**
 * The round tick on a habit's focus card and Today row: filled when done, filling from the bottom as an
 * amount builds up. A tap ticks a yes/no or check-in habit, and opens the amount sheet for a quantity
 * or timer. The card's tick words its label the other way round ("Mark Read done") so each control on
 * the screen has its own name.
 */
export function Tick({
  status,
  date,
  variant = 'row',
}: {
  status: TodayHabitStatus
  date: string
  variant?: 'row' | 'card'
}) {
  const [amount, setAmount] = useState(false)
  const { habit, completed, progress, excused } = status
  // Counts the times it was ticked while on screen, so each one bursts afresh; undoing it does not.
  const [was, setWas] = useState(completed)
  const [bursts, setBursts] = useState(0)
  if (was !== completed) {
    setWas(completed)
    if (completed) setBursts(bursts + 1)
  }
  const isAmount = habit.type === 'quantity' || habit.type === 'timer'
  const fill = completed ? 100 : Math.round(progress * 100)
  const label =
    variant === 'card'
      ? completed
        ? `Undo ${habit.name}`
        : isAmount
          ? `Log ${habit.name} amount`
          : `Mark ${habit.name} done`
      : completed
        ? `${habit.name}, done. Undo`
        : isAmount
          ? `${habit.name}, log an amount`
          : `${habit.name}, mark done`
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-pressed={isAmount ? undefined : completed}
        disabled={Boolean(excused)}
        onClick={() =>
          isAmount ? setAmount(true) : void attempt(() => toggleBooleanLog(habit.id!, date, 'user'))
        }
        className="press relative grid size-11 shrink-0 place-items-center disabled:opacity-40"
      >
        {bursts > 0 && completed && <Burst key={bursts} />}
        <span
          className={`hb-tick relative grid size-[30px] place-items-center overflow-hidden rounded-full border-2 ${completed ? 'hb-tick-on border-[var(--pr-fill)] text-[var(--pr-fg)]' : 'border-line text-transparent'}`}
          style={
            !completed && fill > 0
              ? {
                  backgroundImage: `linear-gradient(to top, var(--pr-fill) ${fill}%, transparent ${fill}%)`,
                }
              : undefined
          }
        >
          <i
            aria-hidden="true"
            className={`tick-fill absolute -inset-0.5 rounded-[inherit] bg-[var(--pr-fill)] ${completed ? '' : 'scale-0'}`}
          />
          <CheckIcon className="relative size-4" />
        </span>
      </button>
      {amount && <AmountSheet status={status} date={date} onClose={() => setAmount(false)} />}
    </>
  )
}

/** An auto habit's tick: a dashed circle that fills when the data ticks it. It cannot be tapped. */
export function AutoTick({ done }: { done: boolean }) {
  return (
    <span
      role="img"
      aria-label={done ? 'Ticked itself, done' : 'Ticks itself'}
      className="grid size-11 shrink-0 place-items-center"
    >
      <span
        className={`hb-tick grid size-[30px] place-items-center rounded-full border-2 ${done ? 'hb-tick-on border-[var(--pr-fill)] bg-[var(--pr-fill)] text-[var(--pr-fg)]' : 'border-dashed border-muted text-transparent'}`}
      >
        <CheckIcon className="size-4" />
      </span>
    </span>
  )
}

/** Set the day's amount with − and +, in steps that suit the target. */
export function AmountSheet({
  status,
  date,
  onClose,
}: {
  status: TodayHabitStatus
  date: string
  onClose: () => void
}) {
  const { habit } = status
  const step = amountStep(habit)
  const [value, setValue] = useState(status.value ?? 0)
  const unit = habit.unit ?? ''
  const save = async () => {
    if (await attempt(() => upsertHabitLog(habit.id!, date, { value, setBy: 'user' }))) onClose()
  }
  return (
    <Sheet open onClose={onClose} title={habit.name}>
      <div className="flex flex-col gap-4 px-5 pt-2 pb-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            className={`${btn.icon} !size-14`}
            aria-label={`Less, by ${step}`}
            disabled={value <= 0}
            onClick={() => setValue(Math.max(0, value - step))}
          >
            <span className="text-[26px] leading-none">−</span>
          </button>
          <div className="text-center" aria-live="polite">
            <p className="figure text-[44px] leading-none">{value}</p>
            <p className="mt-1 text-[15px] text-muted">
              {habit.targetValue ? `of ${habit.targetValue} ` : ''}
              {unit}
            </p>
          </div>
          <button
            type="button"
            className={`${btn.icon} !size-14`}
            aria-label={`More, by ${step}`}
            onClick={() => setValue(value + step)}
          >
            <span className="text-[26px] leading-none">+</span>
          </button>
        </div>
        <button type="button" className={btn.primary} onClick={() => void save()}>
          Save
        </button>
      </div>
    </Sheet>
  )
}

/** A check-in habit's moments: tap to cycle not logged, done, missed. */
export function CheckinChips({ status, date }: { status: TodayHabitStatus; date: string }) {
  const progress = status.checkins
  if (!progress) return null
  const next = (s: CheckinState | undefined): CheckinState | null =>
    s === undefined ? 'done' : s === 'done' ? 'missed' : null
  return (
    <div className="flex flex-wrap gap-2 pl-14">
      {progress.items.map(({ checkin, state, time }) => (
        <button
          key={checkin.id}
          type="button"
          aria-label={`${checkin.label} ${time}, ${state ?? 'not logged'}. Tap to change`}
          onClick={() =>
            void attempt(() => setCheckin(status.habit.id!, date, checkin.id, next(state), 'user'))
          }
          className={`press hit min-h-9 rounded-lg border px-3 text-[15px] font-semibold ${
            state === 'done'
              ? 'border-[var(--pr-fill)] bg-[var(--pr-fill)] text-[var(--pr-fg)]'
              : state === 'missed'
                ? 'border-danger text-danger line-through'
                : 'border-line bg-surface text-fg'
          }`}
        >
          {checkin.label} <span className="mono text-[13px] opacity-70">{time}</span>
        </button>
      ))}
    </div>
  )
}
