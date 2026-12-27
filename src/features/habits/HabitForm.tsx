import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { showToast } from '../../components/toast'
import { btn, chip, input, well } from '../../components/ui'
import { db } from '../../db/db'
import type {
  AutoSource,
  Habit,
  HabitFrequency,
  HabitInput,
  HabitType,
} from '../../life/features/habits/types'
import { trainDays } from '../../life/services/autoTicks'
import {
  archiveHabit,
  createHabit,
  HABIT_TEMPLATES,
  MAX_ACTIVE_HABITS,
  unarchiveHabit,
  updateHabit,
} from '../../life/services/habits'
import { DEFAULT_DOWN_BY, DEFAULT_UP_BY } from '../../life/services/phoneTimes'
import { useHabits } from '../../life/services/queries'
import { getSettings } from '../../life/services/settings'
import { DOT_COLORS, displayColor } from '../../life/shared/lib/palette'
import { attempt } from './HabitControls'
import { IconPicker } from './IconPicker'
import { autoDraftOf, autoOf, formProblem, toInput, type HabitDraft } from './habitDraft'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const ORDER = [1, 2, 3, 4, 5, 6, 0]

const FREQUENCIES: [HabitFrequency['type'], string][] = [
  ['daily', 'Every day'],
  ['specific_days', 'Certain days'],
  ['times_per_week', 'Times a week'],
  ['times_per_month', 'Times a month'],
]

const SOURCES: [AutoSource | '', string][] = [
  ['', 'None'],
  ['workout', 'Workout'],
  ['sleep', 'Sleep'],
  ['steps', 'Steps'],
  ['protein', 'Protein'],
  ['phone_times', 'Phone times'],
  ['no_spend', 'No spend in…'],
]

const EMPTY: HabitDraft = {
  name: '',
  kind: 'boolean',
  target: '',
  unit: '',
  color: DOT_COLORS[0].value,
  icon: '',
  frequency: 'daily',
  days: [],
  count: '3',
  autoSources: [],
  autoHours: '7',
  autoUpBy: DEFAULT_UP_BY,
  autoDownBy: DEFAULT_DOWN_BY,
  autoStepsGoal: '',
  autoProteinGoal: '',
  autoCategoryIds: [],
}

function draftOf(habit: Habit): HabitDraft {
  return {
    name: habit.name,
    kind:
      habit.type === 'timer'
        ? 'timer'
        : habit.type === 'quantity'
          ? 'quantity'
          : habit.type === 'checkins'
            ? 'checkins'
            : 'boolean',
    target: habit.targetValue ? String(habit.targetValue) : '',
    unit: habit.unit ?? '',
    color: habit.color ?? DOT_COLORS[0].value,
    icon: habit.icon ?? '',
    frequency: habit.frequency.type,
    days: habit.frequency.days ?? [],
    count: String(habit.frequency.count ?? 3),
    ...autoDraftOf(habit),
  }
}

function templateDraft(t: HabitInput): HabitDraft {
  // The icon stays automatic, so it follows the name if that is changed.
  return { ...draftOf({ ...t, sortOrder: 0, createdAt: '' }), icon: '' }
}

/** Add a habit (`habits/new`) or edit one (`habits/:id/edit`). */
export function HabitForm() {
  const { id } = useParams()
  const habits = useHabits(true)
  if (!habits) return null
  const existing = id ? habits.find((h) => h.id === id) : undefined
  if (id && !existing) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Edit habit" backTo="/habits" />
        <p className="text-muted">That habit is gone.</p>
      </div>
    )
  }
  const activeCount = habits.filter((h) => !h.archivedAt).length
  return (
    <Form
      existing={existing}
      activeCount={activeCount}
      names={habits.filter((h) => !h.archivedAt).map((h) => h.name.toLowerCase())}
    />
  )
}

function Form({
  existing,
  activeCount,
  names,
}: {
  existing?: Habit
  activeCount: number
  names: string[]
}) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<HabitDraft>(existing ? draftOf(existing) : EMPTY)
  const [tried, setTried] = useState(false)
  const set = (patch: Partial<HabitDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const capped = !existing && activeCount >= MAX_ACTIVE_HABITS
  const problem = formProblem(draft)
  const templates = HABIT_TEMPLATES.filter((t) => !names.includes(t.name.toLowerCase()))
  const sources = draft.autoSources ?? []
  const has = (source: AutoSource) => sources.includes(source)
  const amount = (draft.kind === 'quantity' || draft.kind === 'timer') && sources.length === 0
  const categories = useLiveQuery(
    async () =>
      (await db.money_category.toArray())
        .filter((c) => c.deleted_at === null && c.kind !== 'income')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [],
  )

  const inboxOff = useLiveQuery(async () => !(await getSettings()).captureUrl?.trim(), [])

  // Sources add up: a habit can need several (all must be met). None clears them.
  // Turning on Workout prefills "certain days" with the days of the Train plan, editable.
  const pickSource = async (source: AutoSource | '') => {
    if (source === '') return set({ autoSources: [] })
    const on = sources.includes(source)
    set({ autoSources: on ? sources.filter((x) => x !== source) : [...sources, source] })
    if (!on && source === 'workout' && draft.frequency === 'daily') {
      const days = await trainDays()
      if (days.length > 0) setDraft((d) => ({ ...d, frequency: 'specific_days', days }))
    }
  }

  const save = async () => {
    if (problem) return setTried(true)
    const ok = await attempt(() =>
      existing ? updateHabit(existing.id!, toInput(draft, existing)) : createHabit(toInput(draft)),
    )
    if (ok) {
      showToast('Habit saved')
      navigate('/habits')
    }
  }

  const archive = async () => {
    if (!existing) return
    const habitId = existing.id!
    if (await attempt(() => archiveHabit(habitId))) {
      showToast(`${existing.name} archived`, () => unarchiveHabit(habitId))
      navigate('/habits')
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-4">
      <PageHeader title={existing ? 'Edit habit' : 'New habit'} backTo="/habits" size="large" />
      {capped && (
        <p className={`${well} text-[15px]`}>
          You have {MAX_ACTIVE_HABITS} active habits, the most at once. Archive one to add another.
        </p>
      )}

      {!existing && templates.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="eyebrow">Start from</p>
          <div className="flex flex-wrap gap-2">
            {templates.map((t) => (
              <button
                key={t.name}
                type="button"
                className={chip(draft.name === t.name)}
                onClick={() => setDraft(templateDraft(t))}
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="eyebrow">Name</span>
        <input
          className={input}
          value={draft.name}
          maxLength={60}
          placeholder="Read 20 min"
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>

      <div className="flex flex-col gap-2">
        <p className="eyebrow">Colour</p>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Colour">
          {DOT_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-label={c.name}
              aria-pressed={draft.color === c.value}
              onClick={() => set({ color: c.value })}
              className="press grid size-11 place-items-center"
            >
              <span
                className={`size-7 rounded-full ${draft.color === c.value ? 'outline-2 outline-offset-2 outline-accent' : ''}`}
                style={{ background: displayColor(c.value) }}
              />
            </button>
          ))}
        </div>
      </div>

      <IconPicker
        habit={{ name: draft.name, auto: autoOf(draft) }}
        value={draft.icon ?? ''}
        color={draft.color}
        onChange={(icon) => set({ icon })}
      />

      <div className="flex flex-col gap-2">
        <p className="eyebrow">How it is done</p>
        {draft.kind === 'checkins' ? (
          <p className={`${well} text-[13px] text-muted`}>
            This habit has check-ins through the day. Its name, how often and colour can change
            here; its check-ins can not yet.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2" role="group" aria-label="How it is done">
            {(
              [
                ['boolean', 'A tick'],
                ['quantity', 'A count'],
                ['timer', 'Minutes'],
              ] as [HabitType, string][]
            ).map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                aria-pressed={draft.kind === kind}
                className={chip(draft.kind === kind)}
                onClick={() =>
                  set({ kind, unit: kind === 'timer' && !draft.unit ? 'minutes' : draft.unit })
                }
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {existing && existing.type !== draft.kind && draft.kind !== 'checkins' && (
          <p className="text-[13px] text-muted">
            Past days keep their result. The change starts when you save.
          </p>
        )}
        {amount && (
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Target</span>
              <input
                className={input}
                inputMode="decimal"
                value={draft.target}
                placeholder={draft.kind === 'timer' ? '30' : '8'}
                onChange={(e) => set({ target: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Unit</span>
              <input
                className={input}
                value={draft.unit}
                maxLength={20}
                placeholder={draft.kind === 'timer' ? 'minutes' : 'glasses'}
                onChange={(e) => set({ unit: e.target.value })}
              />
            </label>
          </div>
        )}
      </div>

      {draft.kind !== 'checkins' && (
        <div className="flex flex-col gap-2">
          <p className="eyebrow">Ticks itself from</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ticks itself from">
            {SOURCES.map(([source, label]) => (
              <button
                key={source || 'none'}
                type="button"
                aria-pressed={source === '' ? sources.length === 0 : has(source)}
                className={chip(source === '' ? sources.length === 0 : has(source))}
                onClick={() => void pickSource(source)}
              >
                {label}
              </button>
            ))}
          </div>
          {sources.length > 1 && (
            <p className="text-[13px] font-semibold text-accent">
              Ticks only when all of these are met.
            </p>
          )}
          {has('workout') && (
            <p className="text-[13px] text-muted">
              Ticks when you finish a workout that day, at either gym.
            </p>
          )}
          {has('sleep') && (
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] text-muted">
                Hours asleep (the night before; last night counts for today)
              </span>
              <input
                className={`${input} max-w-[8rem]`}
                inputMode="decimal"
                value={draft.autoHours}
                onChange={(e) => set({ autoHours: e.target.value })}
              />
            </label>
          )}
          {(['steps', 'protein'] as const).filter(has).map((source) => (
            <label key={source} className="flex flex-col gap-1.5">
              <span className="text-[13px] text-muted">
                {source === 'steps' ? 'Steps' : 'Grams of protein'} needed. Leave empty to use your
                goal in Settings.
              </span>
              <input
                className={`${input} max-w-[10rem]`}
                inputMode="numeric"
                aria-label={source === 'steps' ? 'Steps needed' : 'Grams of protein needed'}
                value={(source === 'steps' ? draft.autoStepsGoal : draft.autoProteinGoal) ?? ''}
                placeholder="Your goal"
                onChange={(e) =>
                  set(
                    source === 'steps'
                      ? { autoStepsGoal: e.target.value }
                      : { autoProteinGoal: e.target.value },
                  )
                }
              />
            </label>
          ))}
          {has('phone_times') && (
            <>
              <p className="text-[13px] text-muted">
                Ticks when both are kept. MacroDroid sends the times each morning.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ['No phone before', 'autoUpBy'],
                    ['Phone down by', 'autoDownBy'],
                  ] as const
                ).map(([label, key]) => (
                  <label key={key} className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-[13px] text-muted">{label}</span>
                    <input
                      type="time"
                      className={`${input} min-w-0`}
                      value={draft[key] ?? ''}
                      onChange={(e) => set({ [key]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              {inboxOff && (
                <p className="text-[13px] font-semibold">
                  Connect your inbox first, in Money › Bank SMS capture. The times arrive through
                  it.
                </p>
              )}
            </>
          )}
          {has('no_spend') &&
            (categories && categories.length === 0 ? (
              <p className={`${well} text-[13px] text-muted`}>
                No money categories yet. Money comes first: add its categories, then come back here.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-[13px] text-muted">
                  Ticked while nothing is spent in these. It unticks if you log an expense that day.
                </p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Categories">
                  {(categories ?? []).map((c) => {
                    const on = (draft.autoCategoryIds ?? []).includes(c.id)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={on}
                        className={chip(on)}
                        onClick={() =>
                          set({
                            autoCategoryIds: on
                              ? (draft.autoCategoryIds ?? []).filter((x) => x !== c.id)
                              : [...(draft.autoCategoryIds ?? []), c.id],
                          })
                        }
                      >
                        {c.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          {existing && sources.length > 0 && (
            <p className="text-[13px] text-muted">
              A tap on the habit always wins: data never overrides it.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className="eyebrow">How often</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="How often">
          {FREQUENCIES.map(([type, label]) => (
            <button
              key={type}
              type="button"
              aria-pressed={draft.frequency === type}
              className={chip(draft.frequency === type)}
              onClick={() => set({ frequency: type })}
            >
              {label}
            </button>
          ))}
        </div>
        {draft.frequency === 'specific_days' && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Days">
            {ORDER.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={draft.days.includes(d)}
                className={chip(draft.days.includes(d))}
                onClick={() =>
                  set({
                    days: draft.days.includes(d)
                      ? draft.days.filter((x) => x !== d)
                      : [...draft.days, d],
                  })
                }
              >
                {WEEKDAYS[d]}
              </button>
            ))}
          </div>
        )}
        {(draft.frequency === 'times_per_week' || draft.frequency === 'times_per_month') && (
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] text-muted">
              How many times a {draft.frequency === 'times_per_week' ? 'week' : 'month'}
            </span>
            <input
              className={`${input} max-w-[8rem]`}
              inputMode="numeric"
              value={draft.count}
              onChange={(e) => set({ count: e.target.value })}
            />
          </label>
        )}
      </div>

      {tried && problem && (
        <p role="alert" className="text-[13px] text-danger">
          {problem}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <button type="button" className={btn.primary} disabled={capped} onClick={() => void save()}>
          Save habit
        </button>
        {existing && !existing.archivedAt && (
          <button type="button" className={btn.danger} onClick={() => void archive()}>
            Archive habit
          </button>
        )}
      </div>
    </div>
  )
}
