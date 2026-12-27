/**
 * Which habits a day off starts with paused: the owner's choices for each reason, by what a habit is
 * about (what ticks it, else its name or icon), so a new or renamed habit falls in line by itself.
 * Every one can be flipped in the sheet, for that day off only.
 */
import type { Icon } from '../../components/Icon'
import type { PauseKind } from '../../life/data/dayRules'
import { autoParts, type Habit } from '../../life/features/habits/types'
import { habitIcon } from '../habits/habitIcons'

/** Training and steps, food, learning, the day's routine, or anything else (calm, sleep, money…). */
export type HabitArea = 'move' | 'food' | 'learn' | 'routine' | 'other'

/** Rest: a rest day can be a cheat day. An injury is no reason to eat badly. Sleep and calm always count. */
export const PAUSED_AREAS: Record<PauseKind, readonly HabitArea[]> = {
  rest: ['move', 'food'],
  travel: ['move', 'food', 'learn', 'routine'],
  sick: ['move', 'food', 'learn'],
  injury: ['move'],
  occasion: ['move', 'food', 'routine'],
}

type HabitIconName = Parameters<typeof Icon>[0]['name']

const BY_ICON: Partial<Record<HabitIconName, HabitArea>> = {
  gym: 'move',
  walk: 'move',
  run: 'move',
  cycle: 'move',
  swim: 'move',
  food: 'food',
  protein: 'food',
  salad: 'food',
  fruit: 'food',
  'no-sugar': 'food',
  study: 'learn',
  language: 'learn',
  code: 'learn',
  work: 'learn',
  music: 'learn',
  art: 'learn',
  phone: 'routine',
  wake: 'routine',
}

export function habitArea(habit: Pick<Habit, 'name' | 'icon' | 'auto'>): HabitArea {
  const sources = autoParts(habit.auto).map((part) => part.source)
  if (sources.some((s) => s === 'workout' || s === 'steps')) return 'move'
  if (sources.includes('protein')) return 'food'
  if (sources.includes('phone_times')) return 'routine'
  if (sources.length > 0) return 'other'
  if (/\bskills?\b/i.test(habit.name)) return 'learn'
  return BY_ICON[habitIcon(habit)] ?? 'other'
}

export const startsPaused = (
  kind: PauseKind,
  habit: Pick<Habit, 'name' | 'icon' | 'auto'>,
): boolean => PAUSED_AREAS[kind].includes(habitArea(habit))
