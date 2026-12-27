import { describe, expect, it } from 'vitest'
import type { HabitAuto } from '../features/habits/types'
import { autoMet, autoState, type DayFacts } from './autoFacts'

const DATE = '2026-12-19'
const EVENING = new Date(2026, 11, 19, 21, 0)
const AFTER_SETTLE = new Date(2026, 11, 20, 8, 0)
/** Fetched after 1 AM on the 20th. */
const FRESH = new Date(2026, 11, 20, 7, 30).toISOString()
/** Fetched the evening before (a half-day count). */
const STALE = new Date(2026, 11, 19, 19, 40).toISOString()

const facts = (over: Partial<DayFacts> = {}): DayFacts => ({
  workout: false,
  asleepMinutes: null,
  steps: null,
  proteinG: null,
  spentCategoryIds: new Set(),
  ...over,
})
const goals = { stepsGoal: 8000, proteinGoal: 120 }
const steps: HabitAuto = { source: 'steps' }

const state = (auto: HabitAuto, f: DayFacts, now: Date, fitbitFinalAt: string | null = FRESH) =>
  autoState({ auto, facts: f, goals, date: DATE, now, fitbitFinalAt })

describe('autoState', () => {
  it('is met as soon as the data says so', () => {
    expect(state(steps, facts({ steps: 8100 }), EVENING, STALE)).toBe('met')
  })

  it('waits before the day settles, even when short', () => {
    expect(state(steps, facts({ steps: 6240 }), EVENING, STALE)).toBe('waiting')
  })

  it('settles as missed after 1 AM once Fitbit data was fetched after settling', () => {
    expect(state(steps, facts({ steps: 6240 }), AFTER_SETTLE, FRESH)).toBe('missed')
  })

  it('keeps waiting after 1 AM when the only Fitbit data is from before settling', () => {
    expect(state(steps, facts({ steps: 6240 }), AFTER_SETTLE, STALE)).toBe('waiting')
  })

  it('keeps waiting with no Fitbit value at all', () => {
    expect(state(steps, facts(), AFTER_SETTLE, FRESH)).toBe('waiting')
    expect(state(steps, facts(), AFTER_SETTLE, null)).toBe('waiting')
  })

  it('misses a workout habit with no workout once settled', () => {
    expect(state({ source: 'workout' }, facts(), EVENING)).toBe('waiting')
    expect(state({ source: 'workout' }, facts(), AFTER_SETTLE, null)).toBe('missed')
  })

  it('settles no-spend from local money data, without Fitbit', () => {
    const auto: HabitAuto = { source: 'no_spend', categoryIds: ['food'] }
    expect(state(auto, facts({ spentCategoryIds: new Set(['food']) }), AFTER_SETTLE, null)).toBe(
      'missed',
    )
  })

  it('treats protein from the Fitbit food log like steps', () => {
    const auto: HabitAuto = { source: 'protein' }
    expect(state(auto, facts({ proteinG: 90 }), AFTER_SETTLE, STALE)).toBe('waiting')
    expect(state(auto, facts({ proteinG: 90 }), AFTER_SETTLE, FRESH)).toBe('missed')
  })

  describe('workout and steps together', () => {
    const both: HabitAuto = { source: 'workout', and: [{ source: 'steps', goal: 7500 }] }

    it('is met only when both are met', () => {
      expect(state(both, facts({ workout: true, steps: 7600 }), EVENING, STALE)).toBe('met')
      expect(state(both, facts({ workout: true, steps: 6240 }), EVENING, STALE)).toBe('waiting')
      expect(state(both, facts({ workout: false, steps: 9000 }), EVENING, STALE)).toBe('waiting')
    })

    it('misses at 1 AM when either falls short', () => {
      expect(state(both, facts({ workout: false, steps: 9000 }), AFTER_SETTLE, FRESH)).toBe(
        'missed',
      )
      expect(state(both, facts({ workout: true, steps: 7000 }), AFTER_SETTLE, FRESH)).toBe('missed')
    })

    it('keeps waiting after 1 AM while the steps are unsynced and the workout is done', () => {
      expect(state(both, facts({ workout: true, steps: 7000 }), AFTER_SETTLE, STALE)).toBe(
        'waiting',
      )
    })

    it('misses without a workout even before steps sync', () => {
      expect(state(both, facts({ workout: false, steps: 7000 }), AFTER_SETTLE, STALE)).toBe(
        'missed',
      )
    })
  })

  it('autoMet needs every source', () => {
    const both: HabitAuto = { source: 'workout', and: [{ source: 'steps', goal: 7500 }] }
    expect(autoMet(both, facts({ workout: true, steps: 7500 }), goals)).toBe(true)
    expect(autoMet(both, facts({ workout: true, steps: 7499 }), goals)).toBe(false)
    expect(autoMet(both, facts({ workout: true }), goals)).toBeNull()
    expect(autoMet(both, facts({ steps: 9000 }), goals)).toBeNull()
  })
})
