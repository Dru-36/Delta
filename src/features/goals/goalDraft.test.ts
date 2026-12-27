import { describe, expect, it } from 'vitest'
import { draftProblem, draftToInput, emptyDraft } from './goalDraft'

describe('goal draft', () => {
  it('needs a name and a target', () => {
    expect(draftProblem(emptyDraft())).toMatch(/name/)
    expect(draftProblem({ ...emptyDraft(), name: 'x' })).toMatch(/target/)
    expect(draftProblem({ ...emptyDraft(), name: 'x', target: '5' })).toBeNull()
  })
  it('saves money goals in paise, linked to an account', () => {
    const input = draftToInput({
      ...emptyDraft(),
      name: 'Fund',
      category: 'finance',
      target: '300000',
      accountId: 'acc',
    })
    expect(input.targetValue).toBe(30000000)
    expect(input.unit).toBe('₹')
    expect(input.linkedAccountId).toBe('acc')
    expect(input.currentValue).toBeUndefined()
  })
  it('needs milestones or habits for those types', () => {
    expect(draftProblem({ ...emptyDraft(), name: 'x', type: 'milestone' })).toMatch(/milestone/)
    expect(draftProblem({ ...emptyDraft(), name: 'x', type: 'habit_based' })).toMatch(/habit/)
  })
})
