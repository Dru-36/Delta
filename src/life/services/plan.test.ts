/** The plan service against the repo: block rules, the day lock, check-in blocks and Undo. */
import { beforeEach, describe, expect, it } from 'vitest'
import type { TrackerDB } from '../../db/db'
import { shiftISODate } from '../shared/lib/dates'
import { todayISODate } from '../shared/lib/money'
import { createHabit } from './habits'
import {
  addHabitBlock,
  blocksOn,
  checkinBlockId,
  commitCheckinHabit,
  deleteBlock,
  ensurePlanned,
  moveBlock,
  resetCheckinBlock,
  resizeBlock,
  restoreBlock,
  saveBlock,
  saveCheckinBlock,
  setBlockDone,
  uncommitCheckinHabit,
  windowFromSettings,
} from './plan'
import { readPlanDay } from './planQueries'
import { startDay } from './days'
import { getDay } from './store'
import { freshLifeDb } from './testHarness'

// Habits start on the day they are made, so the dates are relative to the real today.
const TODAY = todayISODate()
const TOMORROW = shiftISODate(TODAY, 1)
const YESTERDAY = shiftISODate(TODAY, -1)
const block = (date: string, start: string, over = {}) => ({
  date,
  start,
  minutes: 60,
  title: 'Deep work',
  ...over,
})

describe('plan service', () => {
  let db: TrackerDB
  beforeEach(() => {
    db = freshLifeDb()
  })

  it('saves a block and lists a date in time order', async () => {
    await saveBlock(block(TOMORROW, '14:00'), TODAY)
    await saveBlock(block(TOMORROW, '09:00', { title: ' Email ' }), TODAY)
    const rows = await blocksOn(TOMORROW)
    expect(rows.map((r) => [r.start, r.title])).toEqual([
      ['09:00', 'Email'],
      ['14:00', 'Deep work'],
    ])
    expect(await blocksOn(TODAY)).toEqual([])
  })

  it('refuses an overlap, an off-step time, a blank name and a time outside the window', async () => {
    await saveBlock(block(TOMORROW, '10:00'), TODAY)
    await expect(saveBlock(block(TOMORROW, '10:30'), TODAY)).rejects.toThrow('overlaps')
    await expect(saveBlock(block(TOMORROW, '12:10'), TODAY)).rejects.toThrow('15-minute')
    await expect(saveBlock(block(TOMORROW, '13:00', { title: ' ' }), TODAY)).rejects.toThrow(
      'Name the block',
    )
    await expect(saveBlock(block(TOMORROW, '04:00'), TODAY)).rejects.toThrow('Keep it between')
    // Touching is fine.
    await saveBlock(block(TOMORROW, '11:00'), TODAY)
    expect(await blocksOn(TOMORROW)).toHaveLength(2)
  })

  it('moves and resizes on 15-minute steps, and refuses a move onto another block', async () => {
    const id = await saveBlock(block(TOMORROW, '09:00'), TODAY)
    await saveBlock(block(TOMORROW, '13:00'), TODAY)
    await moveBlock(id, '10:07', TODAY)
    expect((await blocksOn(TOMORROW))[0]).toMatchObject({ id, start: '10:00', minutes: 60 })
    await resizeBlock(id, 100, TODAY)
    expect((await blocksOn(TOMORROW))[0]?.minutes).toBe(105)
    await resizeBlock(id, 5, TODAY)
    expect((await blocksOn(TOMORROW))[0]?.minutes).toBe(15)
    await expect(moveBlock(id, '13:00', TODAY)).rejects.toThrow('overlaps')
  })

  it('deletes and puts a block back (Undo)', async () => {
    const id = await saveBlock(block(TOMORROW, '09:00'), TODAY)
    const gone = await deleteBlock(id, TODAY)
    expect(await blocksOn(TOMORROW)).toEqual([])
    await restoreBlock(gone!, TODAY)
    expect(await blocksOn(TOMORROW)).toHaveLength(1)
    expect(await deleteBlock('nope', TODAY)).toBeUndefined()
  })

  it('marks a placeholder done, even on a day that has started', async () => {
    const id = await saveBlock(block(TODAY, '10:00'), TODAY)
    await startDay({ date: TODAY, nonNegotiables: [], safeToSpendPaise: 0 })
    await setBlockDone(id, true)
    expect((await blocksOn(TODAY))[0]?.done).toBe(true)
  })

  describe('the day lock', () => {
    it('lets the brief shape an unstarted today without starting it', async () => {
      await saveBlock(block(TODAY, '10:00'), TODAY)
      expect((await getDay(TODAY))?.planAt).toBeUndefined()
    })

    it('fixes today once the day is started', async () => {
      await startDay({ date: TODAY, nonNegotiables: [], safeToSpendPaise: 0 })
      await expect(saveBlock(block(TODAY, '10:00'), TODAY)).rejects.toThrow('its plan is fixed')
    })

    it('marks a coming day planned by its first block', async () => {
      await saveBlock(block(TOMORROW, '10:00'), TODAY)
      expect((await getDay(TOMORROW))?.planAt).toBeTruthy()
      await ensurePlanned(TOMORROW)
      expect(await db.life_day.where('date').equals(TOMORROW).count()).toBe(1)
    })

    it('never reopens a past day, for save or delete', async () => {
      const id = await saveBlock(block(TOMORROW, '10:00'), TODAY)
      await expect(saveBlock(block(YESTERDAY, '10:00'), TODAY)).rejects.toThrow('fixed')
      await expect(deleteBlock(id, shiftISODate(TOMORROW, 1))).rejects.toThrow('fixed')
    })
  })

  it('reads the window from settings, falling back when it is empty', () => {
    expect(windowFromSettings({ dayStartHour: 7, dayEndHour: 22 })).toEqual({
      startHour: 7,
      endHour: 22,
    })
    expect(windowFromSettings({ dayStartHour: 10, dayEndHour: 10 })).toEqual({
      startHour: 6,
      endHour: 23,
    })
  })

  describe('habit blocks', () => {
    it('places a habit once, named after it, and replaces its block when placed again', async () => {
      const habitId = await createHabit({
        name: 'Read',
        type: 'boolean',
        frequency: { type: 'daily' },
      })
      await addHabitBlock({ date: TOMORROW, habitId, start: '07:00', minutes: 30 }, TODAY)
      await addHabitBlock({ date: TOMORROW, habitId, start: '08:00', minutes: 30 }, TODAY)
      const rows = await blocksOn(TOMORROW)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ habitId, title: 'Read', start: '08:00' })
      const plan = await readPlanDay(TOMORROW)
      expect(plan.blocks.map((b) => b.title)).toEqual(['Read'])
      expect(plan.onPlan[0]?.block?.start).toBe('08:00')
    })

    it('refuses a missing habit', async () => {
      await expect(
        addHabitBlock({ date: TOMORROW, habitId: 'nope', start: '07:00', minutes: 30 }, TODAY),
      ).rejects.toThrow('Habit not found')
    })
  })

  describe('check-in blocks', () => {
    const diet = {
      name: 'Clean diet',
      type: 'checkins' as const,
      frequency: { type: 'daily' as const },
      checkins: [
        { id: 'ckb', label: 'Breakfast', time: '08:30' },
        { id: 'ckl', label: 'Lunch', time: '13:00' },
      ],
    }

    it('shows default blocks without storing them, and stores one only once moved', async () => {
      const habitId = await createHabit(diet)
      let plan = await readPlanDay(TOMORROW)
      expect(plan.blocks.map((b) => b.start)).toEqual(['08:30', '13:00'])
      expect(plan.saved).toEqual([])
      const id = await saveCheckinBlock(TOMORROW, habitId, 'ckl', '12:00', undefined, TODAY)
      expect(id).toBe(checkinBlockId(TOMORROW, habitId, 'ckl'))
      plan = await readPlanDay(TOMORROW)
      expect(plan.blocks.map((b) => b.start)).toEqual(['08:30', '12:00'])
      expect(plan.saved).toHaveLength(1)
      // Moving again updates the one row.
      await saveCheckinBlock(TOMORROW, habitId, 'ckl', '12:30', 45, TODAY)
      const saved = await blocksOn(TOMORROW)
      expect(saved).toHaveLength(1)
      expect(saved[0]).toMatchObject({ start: '12:30', minutes: 45, id })
    })

    it('does not let a new block land on a default check-in block', async () => {
      await createHabit(diet)
      await expect(saveBlock(block(TOMORROW, '08:00'), TODAY)).rejects.toThrow('overlaps')
    })

    it('refuses a whole-habit block and an unknown check-in', async () => {
      const habitId = await createHabit(diet)
      await expect(
        addHabitBlock({ date: TOMORROW, habitId, start: '15:00', minutes: 30 }, TODAY),
      ).rejects.toThrow('own')
      await expect(
        saveCheckinBlock(TOMORROW, habitId, 'zzz', '15:00', undefined, TODAY),
      ).rejects.toThrow('no longer part')
    })

    it('resets a moved check-in to its default and brings it back on a later move', async () => {
      const habitId = await createHabit(diet)
      await saveCheckinBlock(TOMORROW, habitId, 'ckb', '09:00', undefined, TODAY)
      await resetCheckinBlock(TOMORROW, habitId, 'ckb', TODAY)
      expect(await blocksOn(TOMORROW)).toEqual([])
      expect((await readPlanDay(TOMORROW)).blocks[0]?.start).toBe('08:30')
      await saveCheckinBlock(TOMORROW, habitId, 'ckb', '09:15', undefined, TODAY)
      expect((await blocksOn(TOMORROW))[0]?.start).toBe('09:15')
    })

    it('commits a times-a-week check-in habit and takes it off again', async () => {
      const habitId = await createHabit({
        ...diet,
        frequency: { type: 'times_per_week', count: 3 },
      })
      expect((await readPlanDay(TOMORROW)).blocks).toEqual([])
      await commitCheckinHabit(TOMORROW, habitId, TODAY)
      expect(await blocksOn(TOMORROW)).toHaveLength(2)
      expect((await readPlanDay(TOMORROW)).blocks).toHaveLength(2)
      await uncommitCheckinHabit(TOMORROW, habitId, TODAY)
      expect(await blocksOn(TOMORROW)).toEqual([])
    })

    it('commits nothing when one check-in would overlap', async () => {
      const habitId = await createHabit({
        ...diet,
        frequency: { type: 'times_per_week', count: 3 },
      })
      await saveBlock(block(TOMORROW, '13:00'), TODAY)
      await expect(commitCheckinHabit(TOMORROW, habitId, TODAY)).rejects.toThrow('overlaps')
      expect(await blocksOn(TOMORROW)).toHaveLength(1)
    })
  })
})
