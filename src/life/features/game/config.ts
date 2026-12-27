/**
 * The game layer's numbers, in one place. Every theme plays the same game; a theme only names the
 * steps (see src/themes/<theme>/copy.ts). Nothing here is stored: it is all worked out from won
 * days, habit logs, workouts, money and goals.
 */

/** A run (won days in a row) earns a milestone when it reaches one of these. */
export const RUN_MILESTONES = [3, 7, 14, 30, 50, 100] as const

/**
 * Career rank: total won days ever. Five steps, never going down. A theme gives each step its name
 * (Roadwork: Rookie, Class B, Class A, National champ, World champ).
 */
export const RANK_THRESHOLDS = [0, 25, 75, 150, 365] as const

/** "Early finish": every habit due that day was logged done before this hour, local time. */
export const EARLY_FINISH_HOUR = 18

/** "10k steps all week": every day of a Monday-to-Sunday week at or over this many steps. */
export const STEPS_ALL_WEEK = 10_000

/** Savings goal milestones: a finance goal reaching these shares of its target. */
export const SAVINGS_MILESTONES = [50, 100] as const

/**
 * The weekly challenge is picked from the habit done least often over this many days, ending before
 * the grace window of the week's Monday, so every day it reads is already final.
 */
export const CHALLENGE_LOOKBACK_DAYS = 28
