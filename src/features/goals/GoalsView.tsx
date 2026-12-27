import { useState } from 'react'
import { EmptyState } from '../../components/EmptyState'
import { ActionList, Sheet } from '../../components/Sheet'
import { PlusIcon } from '../../components/icons'
import { showToast } from '../../components/toast'
import { btn, card, input } from '../../components/ui'
import {
  addMilestone,
  deleteGoal,
  removeMilestone,
  setGoalCurrentValue,
  setGoalStatus,
  toggleMilestone,
  type GoalWithProgress,
} from '../../life/services/goals'
import { useGoals } from '../../life/services/goalQueries'
import { useHabits } from '../../life/services/queries'
import { todayISODate } from '../../life/shared/lib/money'
import { useCopy } from '../../themes/look'
import { GoalBar, paceColor } from './GoalBar'
import { GoalForm } from './GoalForm'
import { activeCards, goalCardView, type GoalCardView } from './goalView'

async function attempt(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn()
    return true
  } catch (e) {
    showToast(e instanceof Error ? e.message : 'Something went wrong')
    return false
  }
}

function GoalCard({ view, onOpen }: { view: GoalCardView; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="press flex min-h-11 w-full flex-col gap-1.5 text-left"
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-semibold">{view.name}</span>
        <span className={`shrink-0 text-[13px] font-bold ${paceColor(view.status)}`}>
          {view.label}
        </span>
      </span>
      <GoalBar percent={view.percent} expected={view.expected} status={view.status} />
      <span className="text-[13px] text-muted">{view.detail}</span>
    </button>
  )
}

/** The detail sheet: milestones, a hand-set figure, and complete, abandon, edit, delete. */
function GoalDetail({
  item,
  today,
  onEdit,
  onClose,
}: {
  item: GoalWithProgress
  today: string
  onEdit: () => void
  onClose: () => void
}) {
  const { goal } = item
  const id = goal.id as string
  const view = goalCardView(item, today)
  const [step, setStep] = useState<'main' | 'confirm'>('main')
  const [value, setValue] = useState(String(goal.currentValue ?? 0))
  const [text, setText] = useState('')
  const hand = goal.type === 'target' && !goal.linkedAccountId
  const unit = goal.unit === '₹' ? '₹' : goal.unit
  const active = goal.status === 'active'

  const saveValue = () => {
    const raw = Number(value)
    if (!Number.isFinite(raw) || raw < 0) return showToast('Enter a number')
    void attempt(() => setGoalCurrentValue(id, goal.unit === '₹' ? Math.round(raw * 100) : raw))
  }

  return (
    <Sheet open onClose={onClose} title={goal.name}>
      <div className="flex flex-col gap-4 px-5 pt-1 pb-5">
        {goal.why && <p className="text-[15px] text-muted">{goal.why}</p>}
        <div className="flex flex-col gap-1.5">
          <span className="flex items-baseline justify-between">
            <span className="figure text-[28px]">{Math.round(view.percent)}%</span>
            <span className={`text-[13px] font-bold ${paceColor(view.status)}`}>
              {goal.status === 'completed'
                ? 'Completed'
                : goal.status === 'abandoned'
                  ? 'Set aside'
                  : view.label}
            </span>
          </span>
          <GoalBar percent={view.percent} expected={view.expected} status={view.status} />
          <span className="text-[13px] text-muted">{view.detail}</span>
        </div>

        {goal.type === 'milestone' && (
          <div className="flex flex-col">
            {(goal.milestones ?? []).map((m) => (
              <div key={m.id} className="flex items-center border-t border-line first:border-t-0">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={m.completed}
                  className="press flex min-h-11 flex-1 items-center gap-3 text-left"
                  onClick={() => void attempt(() => toggleMilestone(id, m.id))}
                >
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-md border-2 text-[13px] ${m.completed ? 'border-accent bg-accent text-accent-fg' : 'border-line'}`}
                  >
                    {m.completed ? '✓' : ''}
                  </span>
                  <span className={m.completed ? 'text-muted line-through' : ''}>{m.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${m.name}`}
                  className="press grid size-11 place-items-center text-muted"
                  onClick={() => void attempt(() => removeMilestone(id, m.id))}
                >
                  ×
                </button>
              </div>
            ))}
            {active && (
              <div className="flex gap-2 pt-2">
                <input
                  className={input}
                  value={text}
                  aria-label="New milestone"
                  placeholder="Add a milestone"
                  onChange={(e) => setText(e.target.value)}
                />
                <button
                  type="button"
                  className={btn.secondary}
                  disabled={!text.trim()}
                  onClick={() => {
                    const name = text
                    setText('')
                    void attempt(() => addMilestone(id, name))
                  }}
                >
                  Add
                </button>
              </div>
            )}
          </div>
        )}

        {hand && active && (
          <div className="flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1.5">
              <span className="eyebrow">So far{unit ? ` (${unit})` : ''}</span>
              <input
                className={input}
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            <button type="button" className={btn.secondary} onClick={saveValue}>
              Save
            </button>
          </div>
        )}

        {step === 'main' ? (
          <div className="flex flex-wrap gap-2">
            {active ? (
              <>
                <button
                  type="button"
                  className={btn.primary}
                  onClick={() => {
                    onClose()
                    void attempt(() => setGoalStatus(id, 'completed'))
                  }}
                >
                  Mark complete
                </button>
                <button type="button" className={btn.secondary} onClick={onEdit}>
                  Edit
                </button>
                <button
                  type="button"
                  className={btn.secondary}
                  onClick={() => {
                    onClose()
                    void attempt(() => setGoalStatus(id, 'abandoned'))
                  }}
                >
                  Set aside
                </button>
              </>
            ) : (
              <button
                type="button"
                className={btn.secondary}
                onClick={() => {
                  onClose()
                  void attempt(() => setGoalStatus(id, 'active'))
                }}
              >
                Reopen
              </button>
            )}
            <button type="button" className={btn.danger} onClick={() => setStep('confirm')}>
              Delete
            </button>
          </div>
        ) : (
          <ActionList
            actions={[
              {
                label: 'Delete this goal',
                danger: true,
                onClick: () => {
                  onClose()
                  void attempt(() => deleteGoal(id))
                },
              },
              { label: 'Keep it', onClick: () => setStep('main') },
            ]}
          />
        )}
      </div>
    </Sheet>
  )
}

/** The Goals tab: every active goal with its pace, then finished ones. */
export function GoalsView() {
  const today = todayISODate()
  const empty = useCopy().empty.goals
  const goals = useGoals(today)
  const habits = useHabits()
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<{ id?: string } | null>(null)

  const items = goals ?? []
  const active = items.filter((i) => i.goal.status === 'active')
  const finished = items.filter((i) => i.goal.status !== 'active')
  const cards = new Map(activeCards(active, today).map((c) => [c.id, c]))
  const ordered = [...cards.values()]
  const byId = new Map(items.map((i) => [i.goal.id as string, i]))
  const opened = openId ? byId.get(openId) : undefined
  const editing = form?.id ? byId.get(form.id) : undefined
  const behind = ordered.filter((c) => c.status === 'behind').length

  return (
    <div className="flex flex-col gap-[18px]">
      {goals && items.length === 0 ? (
        <EmptyState
          art="target"
          title={empty.title}
          line={empty.line}
          action={{ label: empty.action, onClick: () => setForm({}) }}
        />
      ) : (
        <section aria-label="Goals" className={`${card} flex flex-col gap-4`}>
          <div className="flex min-h-11 items-center justify-between">
            <p className="eyebrow">
              Goals · {active.length} active{behind > 0 ? ` · ${behind} behind` : ''}
            </p>
            <button
              type="button"
              aria-label="Add goal"
              className={btn.icon}
              onClick={() => setForm({})}
            >
              <PlusIcon />
            </button>
          </div>
          {goals && active.length === 0 && (
            <div className="flex flex-col items-start gap-3">
              <p className="text-[15px] text-muted">
                No goals yet. A goal is a number to hit, a list of steps, or habits to keep up.
              </p>
              <button type="button" className={btn.primary} onClick={() => setForm({})}>
                Add a goal
              </button>
            </div>
          )}
          {ordered.map((c) => (
            <GoalCard key={c.id} view={c} onOpen={() => setOpenId(c.id)} />
          ))}
          {ordered.some((c) => c.expected != null) && (
            <p className="text-[13px] text-muted">The tick is where you should be today.</p>
          )}
        </section>
      )}

      {finished.length > 0 && (
        <section aria-label="Finished goals" className={`${card} flex flex-col`}>
          <p className="eyebrow pb-1">Finished · {finished.length}</p>
          {finished.map((i) => (
            <button
              key={i.goal.id}
              type="button"
              className="press flex min-h-11 items-center justify-between gap-2 border-t border-line text-left"
              onClick={() => setOpenId(i.goal.id as string)}
            >
              <span className="truncate text-[15px]">{i.goal.name}</span>
              <span className="shrink-0 text-[13px] text-muted">
                {i.goal.status === 'completed' ? 'Completed' : 'Set aside'}
              </span>
            </button>
          ))}
        </section>
      )}

      {opened && !form && (
        <GoalDetail
          key={opened.goal.id}
          item={opened}
          today={today}
          onClose={() => setOpenId(null)}
          onEdit={() => setForm({ id: opened.goal.id })}
        />
      )}
      <GoalForm
        key={form?.id ?? 'new'}
        open={form !== null && (!form.id || !!editing)}
        goal={editing?.goal}
        habitIds={(habits ?? []).filter((h) => h.goalId === form?.id).map((h) => h.id as string)}
        onClose={() => {
          setForm(null)
          setOpenId(null)
        }}
      />
    </div>
  )
}
