/**
 * Test data for Ask (used by the vitest files only). Synthetic: 1–19 Dec 2026, full of distinctive
 * notes, merchants, card names and a private habit, so the privacy tests can check none of it is
 * ever in what would be sent.
 */
import type { HealthDay } from '../../db/types'
import type { DayRecord } from '../../life/data/dayRules'
import type { Account, Category, Transaction } from '../../life/features/finance/types'
import type { Habit, HabitLog } from '../../life/features/habits/types'
import type { AskData } from './askData'
import { eachDay } from './periods'

export const TODAY = '2026-12-19'

/** Text that must never leave the device. */
export const SECRETS = {
  foodNote: 'Burgerhouse Downtown order',
  barNote: 'Hopyard brewpub with Rohan',
  fuelNote: 'HP pump Riverside',
  logNote: 'fight with Priya',
  missNote: 'boss yelled secret',
  card: 'Regalia Platinum Card',
  bank: 'Axis Salary Account',
  privateHabit: 'Quiet Time',
  key: 'AQ.FAKEKEY_1234567890abcdefghij',
}

const created = '2026-11-01T08:00:00.000Z'
const cat = (id: string, name: string, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  monthlyBudget: 0,
  color: '#000',
  createdAt: created,
  ...extra,
})

let txId = 0
const tx = (
  date: string,
  amount: number,
  categoryId: string,
  note: string,
  extra: Partial<Transaction> = {},
): Transaction => ({
  id: `tx-${++txId}`,
  date,
  amount,
  kind: 'expense',
  accountId: 'a-bank',
  counterpartAccountId: null,
  categoryId,
  note,
  createdAt: `${date}T10:00:00.000Z`,
  ...extra,
})

const habit = (id: string, name: string, extra: Partial<Habit> = {}): Habit => ({
  id,
  name,
  type: 'boolean',
  frequency: { type: 'daily' },
  sortOrder: 0,
  createdAt: '2026-11-01T08:00:00.000Z',
  ...extra,
})

export function healthDay(date: string, over: Partial<HealthDay> = {}): HealthDay {
  return {
    id: `h-${date}`,
    user_id: 'u',
    created_at: created,
    updated_at: created,
    deleted_at: null,
    synced_at: null,
    date,
    sleep_start: null,
    sleep_end: null,
    sleep_minutes_asleep: null,
    sleep_minutes_awake: null,
    sleep_minutes_in_period: null,
    sleep_deep_minutes: null,
    sleep_light_minutes: null,
    sleep_rem_minutes: null,
    sleep_awake_minutes: null,
    sleep_efficiency_pct: null,
    hrv_ms: null,
    hrv_deep_ms: null,
    resting_hr: null,
    breathing_rate: null,
    spo2_pct: null,
    skin_temp_c: null,
    skin_temp_baseline_c: null,
    skin_temp_sd_c: null,
    zone_light_min: null,
    zone_moderate_min: null,
    zone_vigorous_min: null,
    zone_peak_min: null,
    steps: null,
    active_zone_minutes: null,
    vo2_max: null,
    sleep_timeline: null,
    calories_total: null,
    calories_active: null,
    calories_in: null,
    protein_g: null,
    carb_g: null,
    fat_g: null,
    meals: null,
    scale_weight_kg: null,
    body_fat_pct: null,
    source: 'google_health',
    fetched_at: created,
    ...over,
  }
}

const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`

/** 1–18 Dec reviewed: Gym on even dates (won), missed on odd dates (lost, worked late). */
export function fixtureData(): AskData {
  txId = 0
  const categories = [
    cat('c-food', 'Food', { monthlyBudget: 300_000 }),
    cat('c-alc', 'Alcohol'),
    cat('c-tr', 'Transport'),
    cat('c-emi', 'Loan EMI', { apart: true }),
    cat('c-sal', 'Salary', { kind: 'income' }),
  ]
  const accounts: Account[] = [
    {
      id: 'a-bank',
      name: SECRETS.bank,
      type: 'bank',
      openingBalance: 50_000_00,
      balance: 50_000_00,
      creditLimit: null,
      dueDayOfMonth: null,
      notes: '',
      createdAt: created,
    },
    {
      id: 'a-card',
      name: SECRETS.card,
      type: 'credit_card',
      openingBalance: 12_000_00,
      balance: 12_000_00,
      creditLimit: 100_000_00,
      dueDayOfMonth: 5,
      notes: '',
      createdAt: created,
    },
  ]
  const transactions: Transaction[] = []
  for (let n = 1; n <= 18; n += 1) {
    transactions.push(
      tx(day(n), 30_000, 'c-food', `${SECRETS.foodNote} ${n}`, {
        labels: n % 3 === 0 ? ['Delivery', 'Unnecessary'] : ['Delivery'],
      }),
    )
  }
  transactions.push(
    tx(day(5), 200_000, 'c-alc', SECRETS.barNote, { labels: ['Bars & clubs', 'Unnecessary'] }),
    tx(day(12), 150_000, 'c-alc', SECRETS.barNote),
    tx(day(3), 150_000, 'c-tr', SECRETS.fuelNote, { labels: ['Fuel'] }),
    tx(day(5), 1_000_000, 'c-emi', 'EMI'),
    tx('2026-11-10', 400_000, 'c-food', SECRETS.foodNote, { labels: ['Delivery'] }),
  )
  for (const m of ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'])
    transactions.push(tx(m, 10_000_000, 'c-sal', 'Salary', { kind: 'income' }))

  const habits = [
    habit('h-gym', 'Gym'),
    habit('h-read', 'Read'),
    habit('h-zen', SECRETS.privateHabit, { private: true }),
  ]
  const habitLogs: HabitLog[] = []
  const days: DayRecord[] = []
  for (let n = 1; n <= 18; n += 1) {
    const d = day(n)
    const gym = n % 2 === 0
    const read = n !== 6 && n !== 13
    habitLogs.push(
      {
        id: `l-g${n}`,
        habitId: 'h-gym',
        date: d,
        completed: gym,
        ...(gym ? {} : { missed: true }),
        loggedAt: created,
      },
      { id: `l-r${n}`, habitId: 'h-read', date: d, completed: read, loggedAt: created },
      {
        id: `l-z${n}`,
        habitId: 'h-zen',
        date: d,
        completed: n % 2 === 1,
        note: SECRETS.logNote,
        loggedAt: created,
      },
    )
    const misses: DayRecord['misses'] = []
    if (!gym)
      misses.push({
        kind: 'habit',
        refId: 'h-gym',
        reason: 'work',
        detail: 'worked_late',
        also: [{ reason: 'body', detail: 'slept_badly' }],
        note: SECRETS.missNote,
      })
    if (!read)
      misses.push({ kind: 'habit', refId: 'h-read', reason: 'social', detail: 'night_out' })
    if (n % 2 === 0)
      misses.push({
        kind: 'habit',
        refId: 'h-zen',
        reason: 'me',
        detail: 'forgot',
        note: SECRETS.missNote,
      })
    days.push({
      date: d,
      nonNegotiables: [],
      safeToSpendPaise: 0,
      misses,
      verdict: gym ? 'won' : 'lost',
      reviewAt: `${d}T21:00:00.000Z`,
    })
  }

  const sessions = eachDay('2026-12-01', '2026-12-18')
    .filter((d) => Number(d.slice(8)) % 2 === 0)
    .map((d) => ({
      date: d,
      gym: 'Cult Riverside',
      routine: 'Push',
      volume: 5000,
      sets: 15,
      prs: d === '2026-12-02' ? 2 : 0,
      minutes: 60,
    }))
  sessions.push({
    date: '2026-11-20',
    gym: 'Cult Riverside',
    routine: 'Push',
    volume: 4000,
    sets: 12,
    prs: 0,
    minutes: 55,
  })

  const health = eachDay('2026-12-01', TODAY).map((d) => {
    const n = Number(d.slice(8))
    return healthDay(d, {
      sleep_minutes_asleep: n % 2 === 1 ? 450 : 360,
      sleep_efficiency_pct: 90,
      steps: n % 2 === 0 ? 12_000 : 8000,
      resting_hr: 55,
      hrv_ms: 60,
      calories_in: 2200,
      protein_g: 120,
      body_fat_pct: n === 1 ? 19 : n === 18 ? 18.4 : null,
    })
  })

  return {
    categories,
    accounts,
    budgetRows: [],
    transactions,
    settings: { moneyLabels: [] },
    habits,
    habitLogs,
    days,
    blocks: [
      { date: day(17), start: '07:00', minutes: 60, title: 'Gym', habitId: 'h-gym' },
      { date: day(18), start: '07:00', minutes: 60, title: 'Gym', habitId: 'h-gym' },
      { date: day(18), start: '20:00', minutes: 30, title: 'Plan the week', done: true },
    ],
    goals: [
      {
        name: 'Emergency fund',
        status: 'active',
        percent: 40,
        expected: 50,
        pace: 'behind',
        deadline: '2027-06-30',
        linked: true,
      },
    ],
    sessions,
    fitbitWorkouts: [],
    routines: [{ name: 'Push', weekdays: [1, 3, 5] }],
    health,
    weighIns: [
      { date: day(1), kg: 80 },
      { date: day(18), kg: 79 },
    ],
    restDays: [],
    goalsDaily: { steps: 10_000, kcal: 2300, protein: 140 },
    diary: [],
  }
}
