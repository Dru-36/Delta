import { describe, expect, it } from 'vitest'
import { ageDays, expectedPercent, paceStatus } from './goalPace'

const goal = { createdAt: '2026-01-01T00:00:00.000Z', deadline: '2026-01-21' }

describe('goal pace', () => {
  it('expects a straight line from creation to the deadline', () => {
    expect(expectedPercent(goal, '2026-01-01')).toBe(0)
    expect(expectedPercent(goal, '2026-01-11')).toBe(50)
    expect(expectedPercent(goal, '2026-03-01')).toBe(100)
    expect(expectedPercent({ createdAt: goal.createdAt }, '2026-01-11')).toBeNull()
  })
  it('calls behind, on pace and ahead around a 5 point band', () => {
    expect(paceStatus(40, 50)).toBe('behind')
    expect(paceStatus(46, 50)).toBe('on_pace')
    expect(paceStatus(58, 50)).toBe('ahead')
    expect(paceStatus(10, null)).toBe('no_deadline')
  })
  it('never calls a new goal behind', () => {
    expect(paceStatus(0, 50, 3)).toBe('on_pace')
    expect(ageDays(goal, '2026-01-11')).toBe(10)
  })
})
