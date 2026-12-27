/**
 * Ask: the shapes shared by the parser, the answer builders, the payload builder and the screen.
 *
 * A question becomes an Intent (names, dates and switches only, never amounts from the data), the
 * device computes an Answer from the owner's data, and only an Answer's `facts` (totals, averages
 * and counts) may ever be sent to Gemini, and only when the owner asks for it.
 */
import type { BucketReason, MissBucket } from '../../life/data/missBuckets'

export interface Period {
  /** Inclusive local dates, YYYY-MM-DD. */
  from: string
  to: string
  /** "Last month", "This week". */
  label: string
}

export type HealthMetric = 'sleep' | 'steps' | 'heart' | 'all'
/** What a day comparison measures. */
export type DayMetric = 'spend' | 'sleep' | 'steps' | 'kcal' | 'won' | 'misses'
/** How a day comparison splits the days. */
export type DaySplit = 'trained' | 'habit' | 'won' | 'slept_well' | 'night_out'

export type Intent =
  | {
      kind: 'money_total'
      period: Period
      /** Category names. */
      categories?: string[]
      /** Label names. */
      labels?: string[]
      /** Only spend marked Avoidable. */
      avoidable?: boolean
      /** "Why did I go over on Food": the over-plan view by label. */
      explain?: boolean
      flow?: 'spent' | 'received'
      /** The owner's own word ("petrol"), shown only. */
      alias?: string
    }
  | { kind: 'money_compare'; periods: [Period, Period]; categories?: string[]; labels?: string[] }
  | {
      kind: 'money_top'
      period: Period
      limit: number
      /** "What made this month expensive": what share of the spending those few were. */
      share?: boolean
    }
  /** Spend at a place, or with a word in the note. `term` is the question's own word. */
  | { kind: 'money_search'; period: Period; term: string }
  /** Everything with a tag ("Portugal"), over all time unless a period is named. */
  | {
      kind: 'money_tag'
      tags: string[]
      period?: Period
      categories?: string[]
      /** A word to look for in the entries, inside the tag. */
      term?: string
      avoidable?: boolean
    }
  /** Spend a day on weekends against weekdays. */
  | { kind: 'money_weekends'; period: Period }
  | { kind: 'cards_debt' }
  | { kind: 'savings_target'; amount?: number; by?: string }
  | { kind: 'afford'; amount: number; by?: string }
  | { kind: 'habit_one'; habit: string; period: Period }
  | { kind: 'habits_all'; period: Period; sort: 'missed' | 'best' }
  | { kind: 'days'; period: Period }
  | {
      kind: 'miss_reasons'
      period: Period
      habit?: string
      bucket?: MissBucket
      missReason?: BucketReason
      along?: boolean
    }
  | { kind: 'miss_after'; habit: string; period: Period }
  | { kind: 'review'; period: Period }
  | { kind: 'nights_out'; period: Period }
  | { kind: 'goals'; goal?: string }
  | { kind: 'training'; period: Period; gym?: string }
  | { kind: 'training_skips'; period: Period }
  | { kind: 'health'; period: Period; metric: HealthMetric }
  | { kind: 'food'; period: Period }
  | { kind: 'body'; period: Period }
  | { kind: 'plan'; period: Period }
  | { kind: 'compare_days'; period: Period; metric: DayMetric; split: DaySplit; habit?: string }
  | { kind: 'unknown'; reason: string }

export type IntentKind = Intent['kind']

export const INTENT_KINDS: IntentKind[] = [
  'money_total',
  'money_compare',
  'money_top',
  'money_search',
  'money_weekends',
  'money_tag',
  'cards_debt',
  'savings_target',
  'afford',
  'habit_one',
  'habits_all',
  'days',
  'miss_reasons',
  'miss_after',
  'review',
  'nights_out',
  'goals',
  'training',
  'training_skips',
  'health',
  'food',
  'body',
  'plan',
  'compare_days',
  'unknown',
]

export type Area =
  | 'money'
  | 'habits'
  | 'days'
  | 'goals'
  | 'training'
  | 'health'
  | 'food'
  | 'body'
  | 'plan'
  | 'cross'
  | 'review'
  | 'unknown'

export interface Row {
  label: string
  value: string
  indent?: boolean
  heading?: boolean
  /**
   * The label is the owner's own text (an entry's note, a merchant): shown on this device only and
   * never part of the facts.
   */
  local?: boolean
}

/** One figure that may be sent for reasoning: a plain label and a number the device computed. */
export interface Fact {
  label: string
  value: number
  unit?: string
}

/** A miss listed under "Show the days". Rendered on the device only; never sent. */
export interface ShownDay {
  date: string
  name: string
  label: string
  note?: string
}

export interface Answer {
  kind: IntentKind
  area: Area
  /** "Money · last month". */
  tag: string
  headline: string
  rows: Row[]
  /** Where the numbers came from: "From 31 entries · 1–31 Dec". */
  source: string
  /** Honesty lines: sample sizes, "A pattern, not proof", what was left out. */
  notes: string[]
  /** Figures that may be reasoned about (totals, averages, counts). Empty when there is nothing to send. */
  facts: Fact[]
  days?: ShownDay[]
  /** The screen that holds the numbers. */
  link?: { to: string; label: string }
}
