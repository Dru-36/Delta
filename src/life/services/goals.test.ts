import { beforeEach, describe, expect, it } from 'vitest'
import { createHabit } from './habits'
import {
  addMilestone,
  allGoalProgress,
  createGoal,
  deleteGoal,
  getGoal,
  getGoalProgress,
  linkHabits,
  setGoalCurrentValue,
  setGoalStatus,
  toggleMilestone,
  updateGoal,
} from './goals'
import { allHabits, lifeRepo } from './store'
import { accountToRow, transactionToRow } from '../rows'
import { freshLifeDb } from './testHarness'
import type { TrackerDB } from '../../db/db'

describe('goals', () => {
  let db: TrackerDB
  beforeEach(() => {
    db = freshLifeDb()
  })

  it('creates, edits, completes, reopens and deletes a goal', async () => {
    const id = await createGoal({
      name: ' Read 12 books ',
      category: 'learning',
      type: 'target',
      targetValue: 12,
      unit: 'books',
      deadline: '2027-01-01',
    })
    expect((await getGoal(id))?.name).toBe('Read 12 books')
    await setGoalCurrentValue(id, 3)
    expect((await getGoalProgress(id)).percent).toBe(25)
    await updateGoal(id, {
      name: 'Read 10 books',
      category: 'learning',
      type: 'target',
      targetValue: 10,
      currentValue: 5,
      unit: 'books',
    })
    expect((await getGoalProgress(id)).percent).toBe(50)
    await setGoalStatus(id, 'completed')
    expect((await getGoal(id))?.completedAt).toBeTruthy()
    await setGoalStatus(id, 'active')
    expect((await getGoal(id))?.completedAt).toBeUndefined()
    await deleteGoal(id)
    expect(await getGoal(id)).toBeUndefined()
    expect(await db.outbox.count()).toBeGreaterThan(0)
  })

  it('rejects an empty name', async () => {
    await expect(createGoal({ name: ' ', category: 'health', type: 'target' })).rejects.toThrow()
  })

  it('tracks milestones', async () => {
    const id = await createGoal({
      name: 'Course',
      category: 'career',
      type: 'milestone',
      milestones: [{ id: '', name: 'Enroll', completed: false }],
    })
    await addMilestone(id, 'Finish')
    const goal = await getGoal(id)
    expect(goal?.milestones).toHaveLength(2)
    await toggleMilestone(id, goal!.milestones![0]!.id)
    expect((await getGoalProgress(id)).percent).toBe(50)
    expect((await getGoal(id))?.milestones?.[0]?.completedAt).toBeTruthy()
  })

  it('links and unlinks habits, and deleting frees them', async () => {
    const h = await createHabit({ name: 'Run', type: 'boolean', frequency: { type: 'daily' } })
    const id = await createGoal({
      name: 'Fit',
      category: 'health',
      type: 'habit_based',
      habitIds: [h],
    })
    expect((await allHabits())[0]?.goalId).toBe(id)
    expect((await allGoalProgress())[0]?.habitCount).toBe(1)
    await linkHabits(id, [])
    expect((await allHabits())[0]?.goalId ?? null).toBeNull()
    await linkHabits(id, [h])
    await deleteGoal(id)
    expect((await allHabits())[0]?.goalId ?? null).toBeNull()
  })

  it('reads a linked account balance from the ledger', async () => {
    const acct = await lifeRepo().insert('account', {
      ...accountToRow({
        name: 'Savings',
        type: 'bank',
        openingBalance: 100000,
        balance: 0,
        creditLimit: null,
        dueDayOfMonth: null,
        notes: '',
        createdAt: '',
      }),
    } as never)
    await lifeRepo().insert('money_transaction', {
      ...transactionToRow({
        date: '2026-01-02',
        amount: 50000,
        kind: 'income',
        accountId: acct.id,
        categoryId: null,
        note: '',
        createdAt: '',
      } as never),
    } as never)
    const id = await createGoal({
      name: 'Fund',
      category: 'finance',
      type: 'target',
      targetValue: 300000,
      unit: '₹',
      linkedAccountId: acct.id,
    })
    const p = await getGoalProgress(id)
    expect(p.currentValue).toBe(150000)
    expect(p.percent).toBe(50)
    expect((await allGoalProgress())[0]?.accountName).toBe('Savings')
  })
})
