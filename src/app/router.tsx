import { lazy, Suspense } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { HabitForm } from '../features/habits/HabitForm'
import HabitsScreen from '../features/habits/HabitsScreen'
import { MoneyScreen } from '../features/money/MoneyScreen'
import { RecordScreen } from '../features/record/RecordScreen'
import { TrophyRoom } from '../features/game/TrophyRoom'
import { ReviewScreen } from '../features/review/ReviewScreen'
import { WeightScreen } from '../features/body/WeightScreen'
import { EnergyScreen } from '../features/health/EnergyScreen'
import { HealthMonitorScreen } from '../features/health/HealthMonitorScreen'
import { PulseAgeScreen } from '../features/health/PulseAgeScreen'
import { RecoveryScreen } from '../features/health/RecoveryScreen'
import { SleepScreen } from '../features/health/SleepScreen'
import { StrainScreen } from '../features/health/StrainScreen'
import { ArcImportScreen } from '../features/settings/ArcImportScreen'
import { AskSettingsScreen } from '../features/settings/AskSettingsScreen'
import { DailyGoalsScreen } from '../features/settings/DailyGoalsScreen'
import { GymsScreen } from '../features/settings/GymsScreen'
import { RecentlyDeletedScreen } from '../features/settings/RecentlyDeletedScreen'
import { SettingsScreen } from '../features/settings/SettingsScreen'
import { SettingsRemindersScreen } from '../features/reminders/SettingsRemindersScreen'
import { TodayScreen } from '../features/today/TodayScreen'
import { ExerciseDetailScreen } from '../features/workout/ExerciseDetailScreen'
import { ExerciseForm } from '../features/workout/ExerciseForm'
import { ExerciseLibrary } from '../features/workout/ExerciseLibrary'
import { HistoryScreen } from '../features/workout/HistoryScreen'
import { RoutineEditor } from '../features/workout/RoutineEditor'
import { SessionSummaryScreen } from '../features/workout/SessionSummaryScreen'
import { SessionDetailScreen } from '../features/workout/SessionDetailScreen'
import { EditSessionScreen, SessionScreen } from '../features/workout/SessionScreen'
import { WorkoutScreen } from '../features/workout/WorkoutScreen'
import { FitbitWorkoutScreen } from '../features/workout/FitbitWorkoutScreen'
import { AppShell } from './AppShell'

// Chart-heavy screens load on demand so Recharts isn't part of start-up.
const ProgressScreen = lazy(() => import('../features/progress/ProgressScreen'))

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <TodayScreen /> },
      { path: 'habits', element: <HabitsScreen /> },
      { path: 'habits/new', element: <HabitForm /> },
      { path: 'habits/:id/edit', element: <HabitForm /> },
      { path: 'money/*', element: <MoneyScreen /> },
      { path: 'record', element: <RecordScreen /> },
      { path: 'record/trophies', element: <TrophyRoom /> },
      { path: 'review/:date?', element: <ReviewScreen /> },
      { path: 'workout', element: <WorkoutScreen /> },
      { path: 'workout/session', element: <SessionScreen /> },
      { path: 'workout/routines/:id', element: <RoutineEditor /> },
      { path: 'workout/exercises', element: <ExerciseLibrary /> },
      { path: 'workout/exercises/new', element: <ExerciseForm /> },
      { path: 'workout/exercises/:id', element: <ExerciseDetailScreen /> },
      { path: 'workout/exercises/:id/edit', element: <ExerciseForm /> },
      { path: 'workout/history', element: <HistoryScreen /> },
      { path: 'workout/history/:id', element: <SessionDetailScreen /> },
      { path: 'workout/fitbit/:id', element: <FitbitWorkoutScreen /> },
      { path: 'workout/history/:id/summary', element: <SessionSummaryScreen /> },
      { path: 'workout/history/:id/edit', element: <EditSessionScreen /> },
      { path: 'food', element: <Navigate to="/" replace /> },
      { path: 'food/*', element: <Navigate to="/" replace /> },
      {
        path: 'progress',
        element: (
          <Suspense fallback={null}>
            <ProgressScreen />
          </Suspense>
        ),
      },
      { path: 'body/weight', element: <WeightScreen /> },
      { path: 'health/recovery', element: <RecoveryScreen /> },
      { path: 'health/sleep', element: <SleepScreen /> },
      { path: 'health/strain', element: <StrainScreen /> },
      { path: 'health/monitor', element: <HealthMonitorScreen /> },
      { path: 'health/energy', element: <EnergyScreen /> },
      { path: 'health/age', element: <PulseAgeScreen /> },
      { path: 'settings', element: <SettingsScreen /> },
      { path: 'settings/deleted', element: <RecentlyDeletedScreen /> },
      { path: 'settings/gyms', element: <GymsScreen /> },
      { path: 'settings/goals', element: <DailyGoalsScreen /> },
      { path: 'settings/arc-import', element: <ArcImportScreen /> },
      { path: 'settings/ask', element: <AskSettingsScreen /> },
      { path: 'settings/reminders', element: <SettingsRemindersScreen /> },
    ],
  },
])
