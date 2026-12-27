import { describe, expect, it } from 'vitest'
import { CHASE_COPY } from '../themes/chase/copy'
import { LAB_COPY } from '../themes/lab/copy'
import { ROADWORK_COPY } from '../themes/roadwork/copy'
import { greetingAt, launchDay } from './launchDay'

const base = { hour: 14, run: 6, best: 14, state: 'pending' as const, due: 4, done: 2 }

describe('launchDay', () => {
  it('shows the run, the best and what is left', () => {
    expect(launchDay({ ...base, copy: LAB_COPY.launch })).toEqual({
      greeting: 'Good afternoon',
      figure: 6,
      isRun: true,
      unit: 'days won in a row',
      best: 'best 14',
      today: '2 habits left today',
    })
  })
  it('speaks in each look', () => {
    expect(launchDay({ ...base, copy: ROADWORK_COPY.launch })?.today).toBe('Two left today')
    expect(launchDay({ ...base, copy: CHASE_COPY.launch })?.today).toBe('Need 2 to win today')
  })
  it('counts the habits to do when there is no run', () => {
    const v = launchDay({ ...base, run: 0, copy: LAB_COPY.launch })
    expect(v).toMatchObject({ figure: 2, isRun: false, unit: 'habits to win today', today: null })
    expect(v?.best).toBe('best run 14')
    expect(launchDay({ ...base, run: 0, best: 0, copy: LAB_COPY.launch })?.best).toBeNull()
  })
  it('names a won or paused day, and a best run', () => {
    const won = launchDay({ ...base, state: 'won', run: 14, copy: LAB_COPY.launch })
    expect(won).toMatchObject({ best: 'your best yet', today: 'Today is won' })
    expect(launchDay({ ...base, state: 'paused', copy: LAB_COPY.launch })?.today).toBe(
      'Today is paused',
    )
  })
  it('has nothing to say with no run and nothing due', () => {
    expect(
      launchDay({ ...base, run: 0, state: 'unscored', due: 0, done: 0, copy: LAB_COPY.launch }),
    ).toBeNull()
  })
  it('greets by the hour', () => {
    expect([4, 5, 11, 12, 16, 17, 23].map(greetingAt)).toEqual([
      'Good evening',
      'Good morning',
      'Good morning',
      'Good afternoon',
      'Good afternoon',
      'Good evening',
      'Good evening',
    ])
  })
})
