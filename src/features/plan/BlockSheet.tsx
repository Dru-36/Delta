import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { showToast } from '../../components/toast'
import { btn, chip, input } from '../../components/ui'
import { toHHMM, type DayBlock } from '../../life/data/dayPlan'
import { checkinSpot, isBackToDefault } from '../../life/features/plan/checkinTimeline'
import {
  addHabitBlock,
  commitCheckinHabit,
  deleteBlock,
  resetCheckinBlock,
  restoreBlock,
  saveBlock,
  saveCheckinBlock,
  setBlockDone,
} from '../../life/services/plan'
import type { PlanDay } from '../../life/services/planQueries'
import {
  blockKind,
  commitableHabits,
  defaultSlot,
  draftProblem,
  formatRange,
  lengthLabel,
  lengthOptions,
  placeableHabits,
  startOptions,
} from './planLayout'

export type SheetState =
  { kind: 'add'; start?: string; habitId?: string } | { kind: 'edit'; block: DayBlock }

interface Props {
  state: SheetState | null
  plan: PlanDay
  today: string
  /** Blocks on this day can be added, moved and removed. */
  editable: boolean
  /** Minutes since midnight, when the plan is for today: new blocks start from here. */
  fromMinute?: number
  onClose: () => void
}

/** Adds a block, or edits one: time, length, title or habit, done, delete. */
export function BlockSheet({ state, plan, today, editable, fromMinute, onClose }: Props) {
  // Re-key per target so a different block starts from its own values.
  const key = !state
    ? 'closed'
    : state.kind === 'add'
      ? `add-${state.start}-${state.habitId}`
      : `edit-${state.block.id ?? state.block.checkinId}`
  return (
    <Sheet
      open={state != null}
      onClose={onClose}
      title={state?.kind === 'add' ? 'Add a block' : 'Block'}
    >
      {state && (
        <Form
          key={key}
          state={state}
          plan={plan}
          today={today}
          editable={editable}
          fromMinute={fromMinute}
          onClose={onClose}
        />
      )}
    </Sheet>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="eyebrow">{label}</span>
      {children}
    </label>
  )
}

function Form({
  state,
  plan,
  today,
  editable,
  fromMinute,
  onClose,
}: Props & { state: SheetState }) {
  const { date, window } = plan
  const adding = state.kind === 'add'
  const editing = state.kind === 'edit' ? state.block : null
  const placeable = placeableHabits(plan.onPlan)
  const commitable = commitableHabits(plan.onPlan)

  const slot = defaultSlot(plan.blocks, window, fromMinute)
  const [habitId, setHabitId] = useState<string | null>(adding ? (state.habitId ?? null) : null)
  const [mode, setMode] = useState<'block' | 'habit'>(adding && state.habitId ? 'habit' : 'block')
  const picked = placeable.find((row) => row.habit.id === habitId)?.habit
  const [title, setTitle] = useState(editing?.title ?? '')
  const [start, setStart] = useState(
    editing?.start ??
      (adding ? (state.start ?? slot?.start) : undefined) ??
      toHHMM(window.startHour * 60),
  )
  const [minutes, setMinutes] = useState(editing?.minutes ?? Math.min(slot?.minutes ?? 60, 60))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const kind = editing ? blockKind(editing) : mode === 'habit' ? 'habit' : 'block'
  const spot = editing ? checkinSpot(editing, plan.onPlan) : undefined
  const name = kind === 'block' ? title : (picked?.name ?? editing?.title ?? '')
  const base = editing ?? { date, ...(picked ? { habitId: picked.id } : {}) }
  const problem =
    adding && kind === 'habit' && !picked
      ? 'Pick a habit.'
      : draftProblem(
          { title: name || title, start, minutes },
          { ...base, date },
          plan.blocks,
          window,
        )

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save. Try again.')
      setBusy(false)
    }
  }

  const save = () =>
    run(async () => {
      if (adding && kind === 'habit' && picked?.id) {
        await addHabitBlock({ date, habitId: picked.id, start, minutes }, today)
      } else if (editing && spot && editing.habitId && editing.checkinId) {
        if (isBackToDefault(spot, start, minutes))
          await resetCheckinBlock(date, editing.habitId, editing.checkinId, today)
        else await saveCheckinBlock(date, editing.habitId, editing.checkinId, start, minutes, today)
      } else {
        await saveBlock({ ...(editing ?? {}), date, start, minutes, title: title.trim() }, today)
      }
    })

  const remove = () =>
    run(async () => {
      if (!editing) return
      if (spot && editing.habitId && editing.checkinId) {
        await resetCheckinBlock(date, editing.habitId, editing.checkinId, today)
        return
      }
      const gone = editing.id ? await deleteBlock(editing.id, today) : undefined
      if (gone) showToast('Block deleted', () => restoreBlock(gone, today))
    })

  const canMarkDone = editing != null && kind === 'block' && editing.id != null && date <= today
  const savedCheckin = spot != null && editing?.id != null

  // A past day, or one that has started: the plan is fixed, only the tick is left.
  if (!editable) {
    return (
      <div className="flex flex-col gap-4 px-5 pt-1 pb-5">
        <div>
          <p className="text-[17px] font-semibold">{editing?.title}</p>
          <p className="mono text-[13px] text-muted">{editing ? formatRange(editing) : ''}</p>
        </div>
        <p className="text-[13px] text-muted">This day has started; its plan is fixed.</p>
        {canMarkDone && editing?.id && (
          <button
            className={btn.primary}
            onClick={() => void run(() => setBlockDone(editing.id!, !editing.done))}
          >
            {editing.done ? 'Mark not done' : 'Mark done'}
          </button>
        )}
      </div>
    )
  }

  return (
    <form
      className="flex flex-col gap-4 px-5 pt-1 pb-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!problem && !busy) void save()
      }}
    >
      {adding && (placeable.length > 0 || commitable.length > 0) && (
        <div
          role="tablist"
          aria-label="What to add"
          className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1"
        >
          {(['block', 'habit'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`press min-h-11 rounded-lg text-[15px] ${mode === m ? 'bg-surface font-bold' : 'font-medium text-muted'}`}
            >
              {m === 'block' ? 'Block' : 'Habit'}
            </button>
          ))}
        </div>
      )}

      {kind === 'block' ? (
        <Field label="Title">
          <input
            className={input}
            value={title}
            maxLength={80}
            placeholder="Deep work"
            autoFocus={adding}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
      ) : adding ? (
        <div className="flex flex-col gap-2">
          <span className="eyebrow">Habit</span>
          <div className="flex flex-wrap gap-2">
            {placeable.map((row) => (
              <button
                key={row.habit.id}
                type="button"
                className={chip(habitId === row.habit.id)}
                onClick={() => setHabitId(row.habit.id ?? null)}
              >
                {row.habit.name}
              </button>
            ))}
          </div>
          {commitable.map((row) => (
            <button
              key={row.habit.id}
              type="button"
              disabled={busy}
              className={`${btn.secondary} normal-case tracking-normal`}
              onClick={() => void run(() => commitCheckinHabit(date, row.habit.id!, today))}
            >
              Add all {row.habit.name} check-ins
            </button>
          ))}
        </div>
      ) : (
        <div>
          <p className="text-[17px] font-semibold">{name}</p>
          {spot && (
            <p className="text-[13px] text-muted">
              Check-in {spot.index} of {spot.total} · {spot.item.checkin.label}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts">
          <select className={input} value={start} onChange={(e) => setStart(e.target.value)}>
            {!startOptions(window).includes(start) && <option value={start}>{start}</option>}
            {startOptions(window).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Length">
          <select
            className={input}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
          >
            {lengthOptions(minutes).map((value) => (
              <option key={value} value={value}>
                {lengthLabel(value)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {error ? (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      ) : (
        problem &&
        (title || editing || kind === 'habit') && (
          <p className="text-[13px] text-muted" aria-live="polite">
            {problem}
          </p>
        )
      )}

      {canMarkDone && editing?.id && (
        <button
          type="button"
          className={btn.secondary}
          onClick={() => void run(() => setBlockDone(editing.id!, !editing.done))}
        >
          {editing.done ? 'Mark not done' : 'Mark done'}
        </button>
      )}

      <div className="flex gap-3">
        {editing && (editing.id || spot) && (
          <button
            type="button"
            className={`${btn.danger} flex-1`}
            disabled={busy || (spot != null && !savedCheckin)}
            onClick={() => void remove()}
          >
            {spot ? 'Default time' : 'Delete'}
          </button>
        )}
        <button
          type="submit"
          className={`${btn.primary} flex-[2]`}
          disabled={busy || problem != null}
        >
          {adding ? 'Add' : 'Save'}
        </button>
      </div>
    </form>
  )
}
