/** The habit form's answers, checked and turned into what the habit service saves. */
import {
  autoParts,
  type AutoSource,
  type Habit,
  type HabitAuto,
  type HabitAutoPart,
  type HabitFrequency,
  type HabitInput,
  type HabitType,
} from '../../life/features/habits/types'
import { clockMinutes, DEFAULT_DOWN_BY, DEFAULT_UP_BY } from '../../life/services/phoneTimes'

/** Text fields stay text while typing; `toInput` reads them. */
export interface HabitDraft {
  name: string
  kind: HabitType
  target: string
  unit: string
  color: string
  /** The habit's icon: '' is automatic (from the name, never saved). Left out, the saved one stays. */
  icon?: string
  frequency: HabitFrequency['type']
  days: number[]
  count: string
  /** Ticks itself from these sources, all of which must be met; empty is manual. */
  autoSources?: AutoSource[]
  /** Sleep: hours. */
  autoHours?: string
  /** Steps: the number needed; empty uses the goal in Settings. */
  autoStepsGoal?: string
  /** Protein: grams needed; empty uses the goal in Settings. */
  autoProteinGoal?: string
  /** Phone times: no phone before, and phone down by, HH:mm. */
  autoUpBy?: string
  autoDownBy?: string
  /** No spend: the money categories to stay out of. */
  autoCategoryIds?: string[]
}

const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : NaN)

const isAmount = (kind: HabitType) => kind === 'quantity' || kind === 'timer'

/** What is wrong with the answers, in a sentence, or null when they can be saved. */
export function formProblem(d: HabitDraft): string | null {
  if (!d.name.trim()) return 'Name the habit first.'
  const sources = d.autoSources ?? []
  if (isAmount(d.kind) && sources.length === 0) {
    const target = Number(d.target.replace(',', '.'))
    if (!d.target.trim() || !Number.isFinite(target) || target <= 0)
      return 'Set a target above zero.'
  }
  if (d.frequency === 'specific_days' && d.days.length === 0) return 'Pick at least one day.'
  if (d.frequency === 'times_per_week' || d.frequency === 'times_per_month') {
    const max = d.frequency === 'times_per_week' ? 7 : 31
    const n = whole(d.count)
    if (!Number.isInteger(n) || n < 1 || n > max) return `Choose 1 to ${max} times.`
  }
  if (sources.includes('sleep')) {
    const hours = Number((d.autoHours ?? '').replace(',', '.'))
    if (!Number.isFinite(hours) || hours < 1 || hours > 14) return 'Choose 1 to 14 hours of sleep.'
  }
  for (const [source, text] of [
    ['steps', d.autoStepsGoal],
    ['protein', d.autoProteinGoal],
  ] as const) {
    if (!sources.includes(source) || !text?.trim()) continue
    const n = whole(text)
    if (!Number.isInteger(n) || n < 1) return 'Set the goal as a whole number above zero.'
  }
  if (
    sources.includes('phone_times') &&
    (clockMinutes(d.autoUpBy) === null || clockMinutes(d.autoDownBy) === null)
  )
    return 'Set both times.'
  if (sources.includes('no_spend') && (d.autoCategoryIds ?? []).length === 0)
    return 'Pick at least one money category.'
  return null
}

/** One source's rule from the draft. */
function partOf(d: HabitDraft, source: AutoSource): HabitAutoPart {
  switch (source) {
    case 'sleep':
      return { source, hours: Number((d.autoHours ?? '').replace(',', '.')) }
    case 'steps':
    case 'protein': {
      const text = source === 'steps' ? d.autoStepsGoal : d.autoProteinGoal
      return { source, ...(text?.trim() ? { goal: whole(text) } : {}) }
    }
    case 'phone_times':
      return { source, upBy: d.autoUpBy, downBy: d.autoDownBy }
    case 'no_spend':
      return { source, categoryIds: [...(d.autoCategoryIds ?? [])] }
    default:
      return { source }
  }
}

/** The form's auto fields for a saved habit (every source it ticks from). */
export function autoDraftOf(
  habit: Pick<Habit, 'auto'>,
): Pick<
  HabitDraft,
  | 'autoSources'
  | 'autoHours'
  | 'autoStepsGoal'
  | 'autoProteinGoal'
  | 'autoUpBy'
  | 'autoDownBy'
  | 'autoCategoryIds'
> {
  const parts = autoParts(habit.auto)
  const find = (source: AutoSource) => parts.find((p) => p.source === source)
  const steps = find('steps')?.goal
  const protein = find('protein')?.goal
  return {
    autoSources: parts.map((p) => p.source),
    autoHours: String(find('sleep')?.hours ?? 7),
    autoStepsGoal: steps ? String(steps) : '',
    autoProteinGoal: protein ? String(protein) : '',
    autoUpBy: find('phone_times')?.upBy ?? DEFAULT_UP_BY,
    autoDownBy: find('phone_times')?.downBy ?? DEFAULT_DOWN_BY,
    autoCategoryIds: find('no_spend')?.categoryIds ?? [],
  }
}

/** The order sources are saved in (and shown): the form's chip order. */
export const SOURCE_ORDER: AutoSource[] = [
  'workout',
  'sleep',
  'steps',
  'protein',
  'phone_times',
  'no_spend',
]

/**
 * The `auto` rule the draft describes, or undefined for a manual habit. Several sources are saved
 * as the first plus `and`, every one of which must be met.
 */
export function autoOf(d: HabitDraft): HabitAuto | undefined {
  const sources = SOURCE_ORDER.filter((s) => (d.autoSources ?? []).includes(s))
  const [first, ...rest] = sources.map((s) => partOf(d, s))
  if (!first) return undefined
  return rest.length ? { ...first, and: rest } : first
}

/**
 * The service input for the draft. Editing keeps what the form does not show (description, who
 * you are, goal, check-ins, miss reasons, private) from the existing habit.
 */
export function toInput(d: HabitDraft, existing?: Habit): HabitInput {
  const auto = autoOf(d)
  // A habit that ticks itself is a plain tick.
  const amount = isAmount(d.kind) && !auto
  const frequency: HabitFrequency =
    d.frequency === 'daily'
      ? { type: 'daily' }
      : d.frequency === 'specific_days'
        ? { type: 'specific_days', days: [...d.days].sort((a, b) => a - b) }
        : { type: d.frequency, count: whole(d.count) }
  const kept: Partial<HabitInput> = existing
    ? {
        description: existing.description,
        identity: existing.identity,
        goalId: existing.goalId,
        checkins: existing.checkins,
        requiredCheckins: existing.requiredCheckins,
        missReasons: existing.missReasons,
        private: existing.private,
      }
    : {}
  return {
    ...kept,
    name: d.name.trim(),
    color: d.color,
    icon: d.icon === undefined ? existing?.icon : d.icon || undefined,
    type: auto ? 'boolean' : d.kind,
    auto,
    targetValue: amount ? Number(d.target.replace(',', '.')) : undefined,
    unit: amount ? d.unit.trim() || undefined : undefined,
    frequency,
  }
}
