/**
 * A look is a costume over the same app: its palette and type (CSS under [data-look]) and its words
 * (one copy dictionary). The rules under every look are the same (src/life/features/game). Lab is the
 * default. Your body and One number lay Today out their own way and speak in Lab's words; Roadwork (a
 * dojo) and the Chase (an old scoreboard) carry the game.
 */
import type { BadgeId } from '../life/features/game/badges'

/** The streaks that earn a medal (STREAK_MILESTONES in habitMetrics.ts). */
export type MedalDays = 7 | 21 | 30 | 66 | 100

export type Look = 'lab' | 'body' | 'number' | 'roadwork' | 'chase'

export const LOOKS: Look[] = ['lab', 'body', 'number', 'roadwork', 'chase']

export const isLook = (v: unknown): v is Look => LOOKS.includes(v as Look)

/** Looks that carry the game layer: quotes, ranks, the weekly challenge and a trophy room. */
export const isGameLook = (look: Look): boolean => look === 'roadwork' || look === 'chase'

/** Words a look puts on the existing Today cards. Lab's are the words those cards always had. */
export interface ScreenCopy {
  planHeading: string
  planNow: string
  planNext: string
  moneyHeading: string
  safeToday: string
  /** Replacements for the money pace words ("a little ahead of pace"), by the Lab word. */
  pace: Record<string, string>
  goalsHeading: string
  activityHeading: string
  foodHeading: string
  trainHeading: string
  /** A heading over the sleep, recovery and strain dials; null for none. */
  healthHeading: string | null
  /** The Habits tab: the won-days label, the word under a habit's streak and the mark after it ("6*"). */
  habits: {
    wonDays: string
    streakUnit: string
    streakMark: string
    /** What each streak medal is called, by its days. */
    medals: Record<MedalDays, string>
  }
  /** The Train tab: the heading over the week's volume and the word under the training streak. */
  train: { week: string; streak: string }
  /** The Money tab's month ring: the caps label in its centre, with money left or over. */
  moneyRing: { left: string; over: string }
}

/** The game's words in a look. */
export interface GameCopy {
  /** The day's habits as one thing ("Fight card"). */
  dayName: string
  /** One habit of the day, short ("R" for round). */
  roundShort: string
  roundsLeft: (n: number) => string
  roundDone: string
  roundOpen: string
  roundsCount: (n: number) => string
  bellAt: (hour: number) => string
  /** The run as a record: "6–0". */
  runName: string
  /** The run as it is said: "6 not out", "Undefeated 6 days". */
  runSaid: (run: number) => string
  runValue: (run: number) => string
  won: string
  dayWon: string
  lostHead: string
  /** The lost-day headline when the habits missed are known ("Fell short by 2"). */
  lostBy: (missed: number) => string
  lostLine: string
  ranks: readonly [string, string, string, string, string]
  rankHeading: string
  winsAt: (wins: number, nextName: string | null, nextAt: number | null) => string
  beltName: (n: number) => string
  newBelt: (n: number) => string
  tieBest: (n: number) => string
  bestYet: string
  nextBelt: string
  record: string
  career: string
  careerValue: (wins: number) => string
  dismiss: string
  challengeHeading: string
  challengeText: (habit: string, target: number, planned: number) => string
  challengeProgress: (landed: number, target: number) => string
  challengeReward: string
  challengeWon: string
  daysLeft: (n: number) => string
  inspireHeading: string
  inspireFor: (left: number) => string
  toLand: (what: string) => string
  save: string
  saved: string
  storyUnlocked: string
  comebackPrompt: string
  /** Shown in place of the day card when no habits exist yet. */
  noHabits: { text: string; link: string }
  /** The line over the win moment: the last habit won today, when, and what. */
  winKicker: (n: number, time: string | null, habit: string | null) => string
  trophyRow: { name: string; sub: string }
  trophyEyebrow: string
  trophyTitle: string
  careerHeading: (wins: number) => string
  beltsHeading: string
  bestRun: (n: number) => string
  seasonHeading: (month: string) => string
  seasonLegend: string
  seasonCell: Record<'won' | 'lost' | 'rest' | 'open' | 'today' | 'future', string>
  storiesHeading: string
  storyLocked: (run: number) => string
  storyComebackLocked: string
  storyRead: string
  badgesHeading: (earned: number, total: number) => string
  badges: Record<BadgeId, { name: string; how: string }>
  /** A short line in another script, with its meaning for screen readers; null for none. */
  motto: { text: string; lang: string; meaning: string } | null
}

/** A screen with nothing on it yet: its headline, one line, and the button's label if it has one. */
export interface EmptyCopy {
  title: string
  line: string
  action: string
}

/** The opening screen's words: the run under its big figure, and what is left of today. */
export interface LaunchCopy {
  /** Under the run ("days won in a row"). */
  run: (n: number) => string
  /** What is left today, under a run. */
  left: (n: number) => string
  /** Under the count of habits when there is no run to show. */
  start: (n: number) => string
  won: string
  paused: string
}

export type EmptyScreen =
  | 'history'
  | 'weighIns'
  | 'measurements'
  | 'energy'
  | 'training'
  | 'body'
  | 'health'
  | 'goals'
  | 'entries'
  | 'session'

export interface LookCopy {
  screen: ScreenCopy
  game: GameCopy
  empty: Record<EmptyScreen, EmptyCopy>
  launch: LaunchCopy
}
