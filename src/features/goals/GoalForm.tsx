import { useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { showToast } from '../../components/toast'
import { btn, chip, input } from '../../components/ui'
import type { Goal, GoalCategory, GoalType } from '../../life/features/goals/types'
import { createGoal, updateGoal } from '../../life/services/goals'
import { useGoalAccounts } from '../../life/services/goalQueries'
import { useHabits } from '../../life/services/queries'
import {
  draftFromGoal,
  draftProblem,
  draftToInput,
  emptyDraft,
  isMoney,
  type GoalDraft,
} from './goalDraft'
import { CATEGORY_LABEL, TYPE_LABEL } from './goalView'

const CATEGORIES: GoalCategory[] = ['health', 'finance', 'career', 'learning', 'personal']
const TYPES: GoalType[] = ['target', 'milestone', 'habit_based']

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="eyebrow">{label}</span>
      {children}
    </label>
  )
}

/** Create or edit a goal, in a sheet. Pass `goal` to edit. */
export function GoalForm({
  open,
  goal,
  habitIds = [],
  onClose,
}: {
  open: boolean
  goal?: Goal
  /** Habits already pointing at the goal. */
  habitIds?: string[]
  onClose: () => void
}) {
  if (!open) return null
  return <FormSheet goal={goal} habitIds={habitIds} onClose={onClose} />
}

function FormSheet({
  goal,
  habitIds,
  onClose,
}: {
  goal?: Goal
  habitIds: string[]
  onClose: () => void
}) {
  const [d, setD] = useState<GoalDraft>(() => (goal ? draftFromGoal(goal, habitIds) : emptyDraft()))
  const [busy, setBusy] = useState(false)
  const [newMilestone, setNewMilestone] = useState('')
  const accounts = useGoalAccounts()
  const habits = useHabits()
  const set = (patch: Partial<GoalDraft>) => setD((prev) => ({ ...prev, ...patch }))
  const problem = draftProblem(d)
  const money = isMoney(d)
  const linked = accounts?.find((a) => a.id === d.accountId)

  const save = async () => {
    if (problem || busy) return
    setBusy(true)
    try {
      if (goal?.id) await updateGoal(goal.id, draftToInput(d))
      else await createGoal(draftToInput(d))
      onClose()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not save the goal')
      setBusy(false)
    }
  }

  const addMilestone = () => {
    const name = newMilestone.trim()
    if (!name) return
    set({
      milestones: [...d.milestones, { id: crypto.randomUUID(), name, completed: false }],
    })
    setNewMilestone('')
  }

  return (
    <Sheet open onClose={onClose} title={goal ? 'Edit goal' : 'New goal'}>
      <div className="flex flex-col gap-4 px-5 pt-1 pb-5">
        <Field label="Name">
          <input
            className={input}
            value={d.name}
            maxLength={80}
            placeholder="Bench 80 kg × 5"
            onChange={(e) => set({ name: e.target.value })}
          />
        </Field>
        <Field label="Why it matters">
          <input
            className={input}
            value={d.why}
            maxLength={140}
            onChange={(e) => set({ why: e.target.value })}
          />
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="eyebrow">Kind</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Kind">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={d.category === c}
                className={chip(d.category === c)}
                onClick={() => set({ category: c })}
              >
                {CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="eyebrow">How you track it</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="How you track it">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={d.type === t}
                className={chip(d.type === t)}
                onClick={() => set({ type: t })}
              >
                {TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>

        {d.type === 'target' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label={money ? 'Target (₹)' : 'Target'}>
                <input
                  className={input}
                  inputMode="decimal"
                  value={d.target}
                  onChange={(e) => set({ target: e.target.value })}
                />
              </Field>
              {money ? (
                <Field label="Follows account">
                  <select
                    className={input}
                    value={d.accountId}
                    onChange={(e) => set({ accountId: e.target.value })}
                  >
                    <option value="">None, I update it</option>
                    {(accounts ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : (
                <Field label="Unit">
                  <input
                    className={input}
                    value={d.unit}
                    maxLength={12}
                    placeholder="kg, books"
                    onChange={(e) => set({ unit: e.target.value })}
                  />
                </Field>
              )}
            </div>
            {money && linked?.isCard && (
              <p className="text-[13px] text-muted">
                A card is a debt goal. Set the target to what you owe now; progress counts what you
                pay off.
              </p>
            )}
            {!(money && d.accountId) && (
              <Field label={money ? 'Saved so far (₹)' : 'So far'}>
                <input
                  className={input}
                  inputMode="decimal"
                  value={d.current}
                  onChange={(e) => set({ current: e.target.value })}
                />
              </Field>
            )}
          </>
        )}

        {d.type === 'milestone' && (
          <div className="flex flex-col gap-2">
            <span className="eyebrow">Milestones</span>
            {d.milestones.map((m) => (
              <div key={m.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[15px]">{m.name}</span>
                <button
                  type="button"
                  className={btn.ghost}
                  onClick={() => set({ milestones: d.milestones.filter((x) => x.id !== m.id) })}
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                className={input}
                value={newMilestone}
                placeholder="Next step"
                aria-label="New milestone"
                onChange={(e) => setNewMilestone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addMilestone()
                  }
                }}
              />
              <button type="button" className={btn.secondary} onClick={addMilestone}>
                Add
              </button>
            </div>
          </div>
        )}

        {d.type === 'habit_based' && (
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow">Habits that feed it</span>
            {habits && habits.length === 0 && (
              <p className="text-[13px] text-muted">No habits yet. Add one in the Habits tab.</p>
            )}
            <div className="flex flex-wrap gap-2" role="group" aria-label="Habits">
              {(habits ?? []).map((h) => {
                const on = d.habitIds.includes(h.id as string)
                return (
                  <button
                    key={h.id}
                    type="button"
                    aria-pressed={on}
                    className={chip(on)}
                    onClick={() =>
                      set({
                        habitIds: on
                          ? d.habitIds.filter((x) => x !== h.id)
                          : [...d.habitIds, h.id as string],
                      })
                    }
                  >
                    {h.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <Field label="Finish by">
          <input
            type="date"
            className={input}
            value={d.deadline}
            onChange={(e) => set({ deadline: e.target.value })}
          />
        </Field>
        {!d.deadline && (
          <p className="-mt-2 text-[13px] text-muted">
            Without a date there is no pace to compare against.
          </p>
        )}

        {problem && d.name.trim() !== '' && <p className="text-[13px] text-danger">{problem}</p>}
        <button type="button" className={btn.primary} disabled={!!problem || busy} onClick={save}>
          {goal ? 'Save goal' : 'Add goal'}
        </button>
      </div>
    </Sheet>
  )
}
