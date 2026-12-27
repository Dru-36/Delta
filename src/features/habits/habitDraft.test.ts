import { describe, expect, it } from 'vitest'
import type { Habit } from '../../life/features/habits/types'
import { autoDraftOf, formProblem, toInput, type HabitDraft } from './habitDraft'

const draft = (over: Partial<HabitDraft> = {}): HabitDraft => ({
  name: 'Read',
  kind: 'boolean',
  target: '',
  unit: '',
  color: '#3F7D58',
  frequency: 'daily',
  days: [],
  count: '3',
  ...over,
})

describe('formProblem', () => {
  it('accepts a plain daily tick', () => expect(formProblem(draft())).toBeNull())
  it('wants a name', () => expect(formProblem(draft({ name: '  ' }))).toMatch(/Name/))
  it('wants a target for amounts', () => {
    expect(formProblem(draft({ kind: 'quantity' }))).toMatch(/target/)
    expect(formProblem(draft({ kind: 'timer', target: '0' }))).toMatch(/target/)
    expect(formProblem(draft({ kind: 'timer', target: '20' }))).toBeNull()
  })
  it('wants days for certain days', () => {
    expect(formProblem(draft({ frequency: 'specific_days' }))).toMatch(/day/)
    expect(formProblem(draft({ frequency: 'specific_days', days: [1] }))).toBeNull()
  })
  it('keeps counts within the week and month', () => {
    expect(formProblem(draft({ frequency: 'times_per_week', count: '8' }))).toMatch(/1 to 7/)
    expect(formProblem(draft({ frequency: 'times_per_month', count: '8' }))).toBeNull()
    expect(formProblem(draft({ frequency: 'times_per_month', count: 'x' }))).toMatch(/1 to 31/)
  })
})

describe('toInput', () => {
  it('builds an amount habit with a sorted-day rule', () => {
    expect(
      toInput(
        draft({
          kind: 'quantity',
          target: '8',
          unit: ' glasses ',
          frequency: 'specific_days',
          days: [5, 1],
        }),
      ),
    ).toMatchObject({
      type: 'quantity',
      targetValue: 8,
      unit: 'glasses',
      frequency: { type: 'specific_days', days: [1, 5] },
    })
  })
  it('drops the target from a plain tick', () => {
    expect(toInput(draft({ target: '9', unit: 'x' }))).toMatchObject({
      targetValue: undefined,
      unit: undefined,
    })
  })
  it('reads a count rule', () => {
    expect(toInput(draft({ frequency: 'times_per_week', count: '5' })).frequency).toEqual({
      type: 'times_per_week',
      count: 5,
    })
  })
  it('keeps what the form does not show when editing', () => {
    const existing: Habit = {
      id: 'h',
      name: 'Eat',
      type: 'checkins',
      frequency: { type: 'daily' },
      sortOrder: 1,
      createdAt: '',
      icon: '🍽',
      identity: 'I eat well.',
      checkins: [{ id: 'a', label: 'Lunch', time: '13:00' }],
      requiredCheckins: 1,
      private: true,
    }
    expect(toInput(draft({ kind: 'checkins', name: 'Eat well' }), existing)).toMatchObject({
      name: 'Eat well',
      icon: '🍽',
      identity: 'I eat well.',
      requiredCheckins: 1,
      private: true,
      checkins: [{ id: 'a', label: 'Lunch', time: '13:00' }],
    })
  })
})

describe('ticks itself from', () => {
  it('is manual by default', () => expect(toInput(draft()).auto).toBeUndefined())
  it('checks each source parameter', () => {
    expect(formProblem(draft({ autoSources: ['sleep'], autoHours: '' }))).toMatch(/hours/)
    expect(formProblem(draft({ autoSources: ['sleep'], autoHours: '7.5' }))).toBeNull()
    expect(formProblem(draft({ autoSources: ['steps'], autoStepsGoal: 'x' }))).toMatch(/goal/)
    expect(formProblem(draft({ autoSources: ['steps'], autoStepsGoal: '' }))).toBeNull()
    expect(formProblem(draft({ autoSources: ['no_spend'], autoCategoryIds: [] }))).toMatch(
      /categor/,
    )
    expect(formProblem(draft({ autoSources: ['workout'] }))).toBeNull()
  })
  it('saves the rule, as a plain tick', () => {
    const input = toInput(
      draft({ kind: 'quantity', target: '', autoSources: ['no_spend'], autoCategoryIds: ['c1'] }),
    )
    expect(input.auto).toEqual({ source: 'no_spend', categoryIds: ['c1'] })
    expect(input.type).toBe('boolean')
    expect(input.targetValue).toBeUndefined()
    expect(toInput(draft({ autoSources: ['sleep'], autoHours: '7' })).auto).toEqual({
      source: 'sleep',
      hours: 7,
    })
    expect(toInput(draft({ autoSources: ['steps'], autoStepsGoal: '8000' })).auto).toEqual({
      source: 'steps',
      goal: 8000,
    })
    expect(toInput(draft({ autoSources: ['protein'], autoProteinGoal: '' })).auto).toEqual({
      source: 'protein',
    })
  })
  it('saves several sources as the first plus `and`, in chip order', () => {
    const auto = toInput(draft({ autoSources: ['steps', 'workout'], autoStepsGoal: '7500' })).auto
    expect(auto).toEqual({ source: 'workout', and: [{ source: 'steps', goal: 7500 }] })
  })
  it('reads several sources back into the form', () => {
    expect(
      autoDraftOf({ auto: { source: 'workout', and: [{ source: 'steps', goal: 7500 }] } }),
    ).toMatchObject({ autoSources: ['workout', 'steps'], autoStepsGoal: '7500' })
    expect(autoDraftOf({ auto: undefined }).autoSources).toEqual([])
  })
  it('checks every chosen source', () => {
    expect(
      formProblem(draft({ autoSources: ['workout', 'steps'], autoStepsGoal: 'lots' })),
    ).toMatch(/goal/)
  })
})

describe('the icon', () => {
  const existing = { id: 'h', icon: 'read' } as Habit
  it('saves the one chosen', () =>
    expect(toInput(draft({ icon: 'gym' }), existing).icon).toBe('gym'))
  it('automatic saves nothing, and clears a saved one', () => {
    expect(toInput(draft({ icon: '' })).icon).toBeUndefined()
    expect(toInput(draft({ icon: '' }), existing).icon).toBeUndefined()
  })
  it('a draft that says nothing keeps the saved one', () =>
    expect(toInput(draft(), existing).icon).toBe('read'))
})

describe('phone times', () => {
  it('saves both times, reads them back and refuses an empty one', () => {
    const d = draft({ autoSources: ['phone_times'], autoUpBy: '08:30', autoDownBy: '23:00' })
    const auto = toInput(d).auto
    expect(auto).toEqual({ source: 'phone_times', upBy: '08:30', downBy: '23:00' })
    expect(autoDraftOf({ auto })).toMatchObject({ autoUpBy: '08:30', autoDownBy: '23:00' })
    expect(formProblem({ ...d, autoDownBy: '' })).toBe('Set both times.')
  })
})
