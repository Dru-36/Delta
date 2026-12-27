import { useMemo } from 'react'
import { addDays, toLocalDate, type LocalDate } from '../../domain/dates'
import { ACTIVITY, activityDay, hasSteps, stepsGoal } from '../../domain/health/activity'
import { energyDay } from '../../domain/health/energy'
import { foodDay } from '../../domain/health/food'
import { useProfile } from '../body/queries'
import { energyMode, workoutKcalByDate } from './energyView'
import { useFitbitWorkouts, useHealthDays } from './queries'
import { useHealthStatus, useHealthSyncNote } from './useHealth'

/*
 * Today's food and activity, read once for every layout of Today: the cards (FoodCard, ActivityCard),
 * the body's details and the full-screen numbers.
 */

/** A day's eating against its goals. Null for a future day, while loading, or before any food data. */
export function useFoodDay(date: LocalDate) {
  const today = toLocalDate()
  const status = useHealthStatus()
  const days = useHealthDays(date)
  const workouts = useFitbitWorkouts(date)
  const profile = useProfile()
  const note = useHealthSyncNote()
  const isToday = date === today
  const hour = new Date().getHours()

  const energy = useMemo(() => {
    if (!days || !workouts) return null
    const kcal = workoutKcalByDate(workouts.filter((w) => w.date === date))[date] ?? 0
    return energyDay(
      days.find((d) => d.date === date),
      date,
      kcal,
      today,
    )
  }, [days, workouts, date, today])

  const food = useMemo(() => {
    if (!energy) return null
    const eaten = energy.macros
    return foodDay(
      {
        kcal: energy.eaten,
        protein: eaten?.protein ?? null,
        carb: eaten?.carb ?? null,
        fat: eaten?.fat ?? null,
      },
      {
        kcal: profile?.goal_kcal ?? null,
        protein: profile?.goal_protein_g ?? null,
        carb: profile?.goal_carb_g ?? null,
        fat: profile?.goal_fat_g ?? null,
      },
      energy.burned,
      isToday,
      hour,
    )
  }, [energy, profile, isToday, hour])

  if (!energy || !food || date > today) return null
  const mode = energyMode(energy, status?.food)
  if (mode === 'none') return null
  return { food, mode, isToday, lastGood: note?.okAt }
}

/** A day's steps and Active Zone Minutes. Null for a future day, while loading, or before any steps. */
export function useActivityDay(date: LocalDate) {
  const today = toLocalDate()
  // Reaches back far enough for both "usual" (30 prior days) and Monday of the week.
  const days = useHealthDays(addDays(date, -ACTIVITY.usualWindowDays))
  const profile = useProfile()
  const note = useHealthSyncNote()
  const goal = stepsGoal(profile?.steps_goal)
  const a = useMemo(
    () => (days ? activityDay(days, date, today, goal) : null),
    [days, date, today, goal],
  )
  if (!days || !a || date > today || !hasSteps(days)) return null
  return { a, lastGood: note?.okAt }
}
