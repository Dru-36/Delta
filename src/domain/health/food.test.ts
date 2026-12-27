import { describe, expect, it } from 'vitest'
import { foodDay, type FoodGoals } from './food'

const goals = { kcal: 1750, protein: 145, carb: 170, fat: 55 }
const none = { kcal: null, protein: null, carb: null, fat: null }
const ate = { kcal: 1240, protein: 92, carb: 128, fat: 38 }

describe('foodDay', () => {
  it('under the goal: left, bar, macros, burned line', () => {
    const d = foodDay(ate, goals, 1860, true, 14)
    expect(d.state).toBe('under')
    expect(d.calories).toMatchObject({ eaten: 1240, goal: 1750, left: 510, over: 0 })
    expect(d.calories.pct).toBeCloseTo(0.709, 2)
    expect(d.macros.map((m) => [m.name, m.have, m.goal])).toEqual([['Protein', 92, 145], ['Carbs', 128, 170], ['Fat', 38, 55]])
    expect(d.macros[0]!.pct).toBeCloseTo(0.634, 2)
    expect(d.burned).toEqual({ kcal: 1860, gap: 620, word: 'under', partial: true })
    expect(d.hint).toBeNull()
    expect(d.noGoals).toBe(false)
  })

  it('over the goal: over, bar capped at 1, over against burned', () => {
    const d = foodDay({ ...ate, kcal: 1920, protein: 200 }, goals, 1700, false, 22)
    expect(d.state).toBe('over')
    expect(d.calories).toMatchObject({ left: 0, over: 170, pct: 1 })
    expect(d.macros[0]!.pct).toBe(1)
    expect(d.burned).toEqual({ kcal: 1700, gap: 220, word: 'over', partial: false })
  })

  it('exactly at the goal is under with nothing left', () => {
    const d = foodDay({ ...ate, kcal: 1750 }, goals, null, true, 12)
    expect(d.state).toBe('under')
    expect(d.calories).toMatchObject({ left: 0, over: 0, pct: 1 })
    expect(d.burned).toBeNull()
  })

  it('nothing logged', () => {
    const d = foodDay({ kcal: null, protein: null, carb: null, fat: null }, goals, 900, true, 20)
    expect(d.state).toBe('nothing')
    expect(d.calories).toMatchObject({ eaten: 0, left: 1750, over: 0, pct: 0 })
    expect(d.macros).toEqual([])
    expect(d.burned).toBeNull()
    expect(d.hint).toBeNull()
  })

  it('even against burned', () => {
    expect(foodDay(ate, goals, 1240, false, 9).burned?.word).toBe('even')
  })

  it('rounds kcal and grams to whole numbers', () => {
    const d = foodDay({ kcal: 1239.6, protein: 91.5, carb: 127.4, fat: 37.5 }, goals, 1859.5, false, 9)
    expect(d.calories.eaten).toBe(1240)
    expect(d.macros.map((m) => m.have)).toEqual([92, 127, 38])
    expect(d.burned?.kcal).toBe(1860)
  })

  it('no goals: intake only, have-only macro rows, no bars', () => {
    const d = foodDay(ate, none, 1860, true, 20)
    expect(d.noGoals).toBe(true)
    expect(d.state).toBe('under')
    expect(d.calories).toMatchObject({ goal: null, left: null, over: null, pct: 0 })
    expect(d.macros.every((m) => m.goal === null && m.pct === 0)).toBe(true)
    expect(d.macros).toHaveLength(3)
    expect(d.hint).toBeNull()
  })

  it('no goals and a macro Fitbit did not send leaves that row out', () => {
    const d = foodDay({ ...ate, fat: null }, none, null, false, 9)
    expect(d.macros.map((m) => m.name)).toEqual(['Protein', 'Carbs'])
  })

  it('some macro goals: rows only for the goals set; zero counts as none', () => {
    const d = foodDay(ate, { kcal: null, protein: 145, carb: 0, fat: null }, null, false, 9)
    expect(d.macros.map((m) => m.name)).toEqual(['Protein'])
    expect(d.state).toBe('under')
    expect(d.noGoals).toBe(false)
    expect(d.calories.left).toBeNull()
  })

  describe('evening protein hint', () => {
    const at = (hour: number, protein: number, kcal = 1480, isToday = true, g: FoodGoals = goals) => foodDay({ ...ate, kcal, protein }, g, 2000, isToday, hour).hint

    it('shows at 18:00 with 20 g to go and kcal left', () => {
      expect(at(18, 125)).toBe('20 g of protein to go with 270 kcal left: lean protein for dinner, such as chicken breast or egg whites.')
      expect(at(21, 96)).toBe('49 g of protein to go with 270 kcal left: lean protein for dinner, such as chicken breast or egg whites.')
    })
    it('not before 18:00', () => expect(at(17, 96)).toBeNull())
    it('not with under 20 g to go', () => expect(at(19, 126)).toBeNull())
    it('not without calories left', () => {
      expect(at(19, 96, 1750)).toBeNull()
      expect(at(19, 96, 1900)).toBeNull()
    })
    it('not on a past day', () => expect(at(19, 96, 1480, false)).toBeNull())
    it('not without a protein goal', () => expect(at(19, 96, 1480, true, { ...goals, protein: null })).toBeNull())
    it('not without a kcal goal', () => expect(at(19, 96, 1480, true, { ...goals, kcal: null })).toBeNull())
    it('not when nothing is logged', () => expect(foodDay(none, goals, 1000, true, 20).hint).toBeNull())
    it('counts missing protein as zero', () => expect(foodDay({ ...ate, protein: null }, goals, 2000, true, 20).hint).toMatch(/^145 g of protein/))
  })
})
