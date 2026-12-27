import { describe, expect, it } from 'vitest'
import { PAUSE_KINDS } from '../../life/data/dayRules'
import type { HabitAuto } from '../../life/features/habits/types'
import { habitArea, startsPaused } from './startingPauses'

const h = (name: string, auto?: HabitAuto, icon?: string) => ({ name, auto, icon })
const HABITS = {
  train: h('Move daily', {
    source: 'workout',
    and: [{ source: 'steps', goal: 7500 }],
  }),
  eat: h('Eat well', { source: 'protein', goal: 145 }),
  learn: h('New skill'),
  calm: h('Meditate'),
  sleep: h('Sleep well', { source: 'sleep', hours: 7 }),
  phone: h('Evenings off', { source: 'phone_times' }),
}

describe('what each reason starts with paused', () => {
  it('follows the owner’s choices', () => {
    const paused = Object.fromEntries(
      PAUSE_KINDS.map((kind) => [
        kind,
        Object.entries(HABITS)
          .filter(([, habit]) => startsPaused(kind, habit))
          .map(([key]) => key),
      ]),
    )
    expect(paused).toEqual({
      rest: ['train', 'eat'],
      travel: ['train', 'eat', 'learn', 'phone'],
      sick: ['train', 'eat', 'learn'],
      injury: ['train'],
      occasion: ['train', 'eat', 'phone'],
    })
  })

  it('goes by the data source first, then the chosen icon, then the name', () => {
    expect(habitArea(h('Meditate', undefined, 'gym'))).toBe('move')
    expect(habitArea(h('Gym', { source: 'sleep', hours: 7 }))).toBe('other')
    expect(habitArea(h('Read 20 min'))).toBe('other')
  })
})
