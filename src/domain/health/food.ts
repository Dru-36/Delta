// Food: a day's intake from the Fitbit food log against the daily goals set in Settings. Pure.

export const FOOD = {
  /** The evening hint starts at this local hour. */
  hintHour: 18,
  /** ...and only when at least this many grams of protein are still to go. */
  hintProteinG: 20,
} as const

export interface FoodIntake {
  kcal: number | null
  protein: number | null
  carb: number | null
  fat: number | null
}

export interface FoodGoals {
  kcal: number | null
  protein: number | null
  carb: number | null
  fat: number | null
}

export type FoodState = 'nothing' | 'under' | 'over'

export interface FoodMacro {
  key: 'protein' | 'carb' | 'fat'
  name: 'Protein' | 'Carbs' | 'Fat'
  /** Grams eaten, whole. */
  have: number
  /** Goal in grams, or null when none is set (the row then shows `have` only, with no bar). */
  goal: number | null
  /** Bar fill 0 to 1, capped; 0 without a goal. */
  pct: number
}

export interface FoodDay {
  state: FoodState
  calories: {
    /** Whole kcal; 0 when nothing is logged. */
    eaten: number
    goal: number | null
    /** kcal to the goal, never below 0; null without a goal. */
    left: number | null
    /** kcal past the goal, never below 0; null without a goal. */
    over: number | null
    /** Bar fill 0 to 1, capped; 0 without a goal. */
    pct: number
  }
  /** Rows with a goal; when no macro goal is set at all, the logged macros as have-only rows. Empty when nothing is logged. */
  macros: FoodMacro[]
  /** True when no goal of any kind is set (the card offers "Set daily goals"). */
  noGoals: boolean
  /** Against what was burned; null without both. `gap` is whole kcal, `word` the side. */
  burned: { kcal: number; gap: number; word: 'under' | 'over' | 'even'; partial: boolean } | null
  /** The evening nudge, or null. */
  hint: string | null
}

const whole = (v: number | null | undefined): number | null => (v != null && Number.isFinite(v) ? Math.round(v) : null)
const posGoal = (v: number | null | undefined): number | null => {
  const r = whole(v)
  return r != null && r > 0 ? r : null
}
const pctOf = (have: number, goal: number | null): number => (goal ? Math.min(1, Math.max(0, have / goal)) : 0)

const MACROS = [
  ['protein', 'Protein'],
  ['carb', 'Carbs'],
  ['fat', 'Fat'],
] as const

/**
 * @param intake the day's totals from health_day (null = not logged)
 * @param goals the profile's daily goals (null = none; zero or below counts as none)
 * @param burned calories burned from energyDay (so far, for today)
 * @param isToday the date is today: the burned line is "so far" and the evening hint may show
 * @param hour the local hour, 0 to 23
 */
export function foodDay(intake: FoodIntake, goals: FoodGoals, burned: number | null, isToday: boolean, hour: number): FoodDay {
  const kcal = whole(intake.kcal)
  const goalKcal = posGoal(goals.kcal)
  const g = { protein: posGoal(goals.protein), carb: posGoal(goals.carb), fat: posGoal(goals.fat) }
  const noGoals = goalKcal == null && g.protein == null && g.carb == null && g.fat == null
  const eaten = kcal ?? 0

  const state: FoodState = kcal == null ? 'nothing' : goalKcal != null && eaten > goalKcal ? 'over' : 'under'

  const calories = {
    eaten,
    goal: goalKcal,
    left: goalKcal != null ? Math.max(0, goalKcal - eaten) : null,
    over: goalKcal != null ? Math.max(0, eaten - goalKcal) : null,
    pct: pctOf(eaten, goalKcal),
  }

  const anyMacroGoal = g.protein != null || g.carb != null || g.fat != null
  const macros: FoodMacro[] = []
  if (kcal != null) {
    for (const [key, name] of MACROS) {
      const have = whole(intake[key])
      if (anyMacroGoal ? g[key] == null : have == null) continue
      const h = have ?? 0
      macros.push({ key, name, have: h, goal: g[key], pct: pctOf(h, g[key]) })
    }
  }

  const b = whole(burned)
  let burnedLine: FoodDay['burned'] = null
  if (kcal != null && b != null) {
    const gap = Math.abs(b - eaten)
    burnedLine = { kcal: b, gap, word: gap === 0 ? 'even' : eaten < b ? 'under' : 'over', partial: isToday }
  }

  let hint: string | null = null
  const protein = whole(intake.protein)
  if (isToday && hour >= FOOD.hintHour && kcal != null && g.protein != null && calories.left != null && calories.left > 0) {
    const toGo = g.protein - (protein ?? 0)
    if (toGo >= FOOD.hintProteinG) {
      hint = `${toGo} g of protein to go with ${calories.left.toLocaleString('en-GB')} kcal left: lean protein for dinner, such as chicken breast or egg whites.`
    }
  }

  return { state, calories, macros, noGoals, burned: burnedLine, hint }
}
