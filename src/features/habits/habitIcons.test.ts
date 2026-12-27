import { describe, expect, it } from 'vitest'
import { isIconName } from '../../components/Icon'
import { defaultHabitIcon, HABIT_ICONS, habitIcon, savedHabitIcon } from './habitIcons'

const named = (name: string) => defaultHabitIcon({ name })

describe('defaultHabitIcon', () => {
  it.each([
    ['Gym', 'gym'],
    ['Read 20 min', 'read'],
    ['10k steps', 'walk'],
    ['Protein 145 g', 'protein'],
    ['Drink water', 'water'],
    ['Lights out by 23:00', 'sleep'],
    ['Wake up by 6', 'wake'],
    ['Make the bed', 'home'],
    ['Meditate', 'meditate'],
    ['No sugar', 'no-sugar'],
    ['No alcohol on weekdays', 'no-alcohol'],
    ['Quit smoking', 'no-smoking'],
    ['No phone after 22:00', 'phone'],
    ['Call home', 'call'],
  ])('%s is %s', (name, icon) => expect(named(name)).toBe(icon))

  it('falls back to what ticks the habit, then to the plain icon', () => {
    expect(defaultHabitIcon({ name: 'Zzz', auto: { source: 'steps' } })).toBe('walk')
    expect(named('Zzz')).toBe('habit')
    expect(named('')).toBe('habit')
  })

  it('matches whole words only', () => {
    expect(named('Prepare bread')).not.toBe('read')
  })
})

describe('habitIcon', () => {
  it('the chosen icon wins over the name', () =>
    expect(habitIcon({ name: 'Read', icon: 'coffee' })).toBe('coffee'))
  it('reads emoji and drawing names from an Arc backup', () => {
    expect(savedHabitIcon('✍️')).toBe('write')
    expect(savedHabitIcon('dumbbell')).toBe('gym')
  })
  it('an unknown saved icon falls back to the name', () =>
    expect(habitIcon({ name: 'Read', icon: 'nonsense' })).toBe('read'))
  it('every icon offered can be drawn, once', () => {
    const ids = HABIT_ICONS.map(([id]) => id)
    expect(ids.every(isIconName)).toBe(true)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
