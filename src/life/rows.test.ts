import { describe, expect, it } from 'vitest'
import type {
  Account as AccountRow,
  BaseRow,
  BudgetMonth as BudgetMonthRow,
  Habit as HabitRow,
  HabitLog as HabitLogRow,
  LifeDay as DayRow,
  LifeGoal as GoalRow,
  LifeReview as ReviewRow,
  LifeSettings as SettingsRow,
  MoneyCategory as CategoryRow,
  MoneyTransaction as TransactionRow,
  PlanBlock as BlockRow,
} from '../db/types'
import {
  accountFromRow,
  accountToRow,
  blockFromRow,
  blockToRow,
  budgetMonthFromRow,
  budgetMonthToRow,
  categoryFromRow,
  categoryToRow,
  dayFromRow,
  dayToRow,
  goalFromRow,
  goalToRow,
  habitFromRow,
  habitLogFromRow,
  habitLogToRow,
  habitToRow,
  reviewFromRow,
  reviewToRow,
  type RowInput,
  settingsFromRow,
  settingsToRow,
  transactionFromRow,
  transactionToRow,
} from './rows'
import type { DayBlock } from './data/dayPlan'
import type { DayRecord, WeekReviewRow } from './data/dayRules'
import type {
  Account,
  AppSettings,
  BudgetMonth,
  Category,
  Transaction,
} from './features/finance/types'
import type { Goal } from './features/goals/types'
import type { Habit, HabitLog } from './features/habits/types'

/** The columns every row carries, as the database returns them. */
const BASE = {
  user_id: 'user-1',
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-02T10:00:00.000Z',
  deleted_at: null,
  synced_at: null,
}

/** A row as the database returns it: the converter's columns, the BaseRow fields and the id. */
function stored<R extends BaseRow>(columns: RowInput<R>, id: string): R {
  return { ...BASE, id, ...columns } as R
}

describe('account', () => {
  const full: Account = {
    id: 'acc-1',
    name: 'HDFC card',
    type: 'credit_card',
    openingBalance: 100000,
    balance: 100000,
    archivedAt: '2026-11-01T00:00:00.000Z',
    sample: true,
    creditLimit: 500000,
    dueDayOfMonth: 5,
    statementDayOfMonth: 20,
    dueBack: '2027-01-10',
    notes: 'Main card',
    createdAt: BASE.created_at,
  }
  const minimal: Account = {
    name: 'Wallet',
    type: 'cash',
    openingBalance: 0,
    balance: 0,
    creditLimit: null,
    dueDayOfMonth: null,
    notes: '',
    createdAt: BASE.created_at,
  }

  it('round-trips a fully populated account', () => {
    expect(accountFromRow(stored<AccountRow>(accountToRow(full), 'acc-1'))).toStrictEqual(full)
  })

  it('never stores the derived balance', () => {
    expect(accountToRow({ ...full, balance: 95000 })).not.toHaveProperty('balance')
  })

  it('round-trips a minimal account and leaves optional keys absent', () => {
    expect(accountToRow(minimal)).not.toHaveProperty('id')
    const back = accountFromRow(stored<AccountRow>(accountToRow(minimal), 'acc-2'))
    expect(back).toStrictEqual({ ...minimal, id: 'acc-2' })
  })
})

describe('category', () => {
  const full: Category = {
    id: 'cat-1',
    name: 'Rent',
    monthlyBudget: 2500000,
    color: '#336699',
    createdAt: BASE.created_at,
    sample: true,
    kind: 'income',
    group: 'commitments',
    period: 'year',
    rollover: true,
    earnings: false,
    apart: true,
    everyMonth: true,
  }
  const minimal: Category = {
    name: 'Groceries',
    monthlyBudget: 800000,
    color: '#00aa00',
    createdAt: BASE.created_at,
  }

  it('round-trips a fully populated category', () => {
    expect(categoryFromRow(stored<CategoryRow>(categoryToRow(full), 'cat-1'))).toStrictEqual(full)
  })

  it('round-trips a minimal category and leaves optional keys absent', () => {
    expect(categoryToRow(minimal)).not.toHaveProperty('id')
    const back = categoryFromRow(stored<CategoryRow>(categoryToRow(minimal), 'cat-2'))
    expect(back).toStrictEqual({ ...minimal, id: 'cat-2' })
  })
})

describe('budget month', () => {
  const full: BudgetMonth = {
    id: 'bm-1',
    categoryId: 'cat-1',
    year: 2026,
    monthIndex: 11,
    amount: 5000,
    sample: true,
  }
  const minimal: BudgetMonth = { categoryId: 'cat-1', year: 2027, monthIndex: 0, amount: 0 }

  it('round-trips a fully populated budget month', () => {
    const row = stored<BudgetMonthRow>(budgetMonthToRow(full), 'bm-1')
    expect(budgetMonthFromRow(row)).toStrictEqual(full)
  })

  it('round-trips a minimal budget month and leaves optional keys absent', () => {
    expect(budgetMonthToRow(minimal)).not.toHaveProperty('id')
    const back = budgetMonthFromRow(stored<BudgetMonthRow>(budgetMonthToRow(minimal), 'bm-2'))
    expect(back).toStrictEqual({ ...minimal, id: 'bm-2' })
  })
})

describe('transaction', () => {
  const full: Transaction = {
    id: 'txn-1',
    date: '2026-12-10',
    amount: 45050,
    kind: 'payment',
    accountId: 'acc-1',
    counterpartAccountId: 'acc-card',
    categoryId: null,
    note: 'Card bill',
    recurring: true,
    labels: ['Bills', 'Monthly'],
    adjustment: false,
    captureId: 'cap-1',
    why: 'commitment',
    withWhom: 'family',
    preMap: { categoryId: 'cat-1', labels: ['Old'] },
    createdAt: BASE.created_at,
    updatedAt: BASE.updated_at,
    sample: true,
  }
  const minimal: Transaction = {
    date: '2026-12-11',
    amount: 1200,
    kind: 'expense',
    accountId: 'acc-1',
    counterpartAccountId: null,
    categoryId: null,
    note: '',
    createdAt: BASE.created_at,
  }

  it('round-trips a fully populated transaction', () => {
    const row = stored<TransactionRow>(transactionToRow(full), 'txn-1')
    expect(transactionFromRow(row)).toStrictEqual(full)
  })

  it('round-trips a minimal transaction; updatedAt comes back from updated_at', () => {
    expect(transactionToRow(minimal)).not.toHaveProperty('id')
    const back = transactionFromRow(stored<TransactionRow>(transactionToRow(minimal), 'txn-2'))
    // updated_at is always stored, so updatedAt is always read back.
    expect(back).toStrictEqual({ ...minimal, id: 'txn-2', updatedAt: BASE.updated_at })
  })
})

describe('goal', () => {
  const full: Goal = {
    id: 'goal-1',
    name: 'Emergency fund',
    description: 'Six months of costs',
    why: 'Sleep easier',
    category: 'finance',
    type: 'milestone',
    targetValue: 600000,
    currentValue: 120000,
    unit: 'INR',
    linkedAccountId: 'acc-1',
    deadline: '2027-06-30',
    targetDate: '2027-03-31',
    milestones: [
      {
        id: 'm1',
        name: 'First month',
        targetValue: 100000,
        completed: true,
        completedAt: '2026-10-01',
      },
    ],
    habitIds: ['habit-1'],
    status: 'completed',
    createdAt: BASE.created_at,
    completedAt: '2026-12-01T00:00:00.000Z',
    sample: true,
  }
  const minimal: Goal = {
    name: 'Read more',
    category: 'learning',
    type: 'habit_based',
    status: 'active',
    createdAt: BASE.created_at,
  }

  it('round-trips a fully populated goal', () => {
    expect(goalFromRow(stored<GoalRow>(goalToRow(full), 'goal-1'))).toStrictEqual(full)
  })

  it('round-trips a minimal goal and leaves optional keys absent', () => {
    expect(goalToRow(minimal)).not.toHaveProperty('id')
    const back = goalFromRow(stored<GoalRow>(goalToRow(minimal), 'goal-2'))
    expect(back).toStrictEqual({ ...minimal, id: 'goal-2' })
  })
})

describe('habit', () => {
  const full: Habit = {
    id: 'habit-1',
    name: 'Train',
    description: 'Lift three times a week',
    icon: 'dumbbell',
    color: '#ff8800',
    type: 'checkins',
    targetValue: 1,
    unit: 'session',
    frequency: { type: 'specific_days', days: [1, 3, 5], count: 3 },
    goalId: 'goal-1',
    identity: 'I am someone who trains',
    checkins: [{ id: 'c1', label: 'Breakfast', time: '08:30' }],
    requiredCheckins: 1,
    missReasons: 'training',
    private: true,
    auto: { source: 'no_spend', categoryIds: ['cat-1', 'cat-2'], goal: 1, hours: 7 },
    sortOrder: 2,
    createdAt: BASE.created_at,
    archivedAt: '2026-11-30T00:00:00.000Z',
    sample: true,
  }
  const minimal: Habit = {
    name: 'Water',
    type: 'boolean',
    frequency: { type: 'daily' },
    sortOrder: 0,
    createdAt: BASE.created_at,
  }

  it('round-trips a fully populated habit', () => {
    expect(habitFromRow(stored<HabitRow>(habitToRow(full), 'habit-1'))).toStrictEqual(full)
  })

  it('round-trips a minimal habit and leaves optional keys absent', () => {
    expect(habitToRow(minimal)).not.toHaveProperty('id')
    const back = habitFromRow(stored<HabitRow>(habitToRow(minimal), 'habit-2'))
    expect(back).toStrictEqual({ ...minimal, id: 'habit-2' })
  })
})

describe('habit log', () => {
  const full: HabitLog = {
    id: 'hl-1',
    habitId: 'habit-1',
    date: '2026-12-10',
    completed: false,
    excused: 'sick',
    missed: true,
    value: 2,
    checkins: { c1: 'done', c2: 'missed' },
    note: 'Felt rough',
    setBy: 'user',
    loggedAt: '2026-12-10T21:00:00.000Z',
    sample: true,
  }
  const minimal: HabitLog = {
    habitId: 'habit-1',
    date: '2026-12-11',
    completed: true,
    loggedAt: '2026-12-11T07:00:00.000Z',
  }

  it('round-trips a fully populated habit log', () => {
    expect(habitLogFromRow(stored<HabitLogRow>(habitLogToRow(full), 'hl-1'))).toStrictEqual(full)
  })

  it('round-trips a minimal habit log and leaves optional keys absent', () => {
    expect(habitLogToRow(minimal)).not.toHaveProperty('id')
    const back = habitLogFromRow(stored<HabitLogRow>(habitLogToRow(minimal), 'hl-2'))
    expect(back).toStrictEqual({ ...minimal, id: 'hl-2' })
  })
})

describe('day', () => {
  const full: DayRecord = {
    id: 'day-1',
    date: '2026-12-10',
    planAt: '2026-12-10T07:00:00.000Z',
    nonNegotiables: [
      { id: 'nn-1', text: 'Walk', done: true },
      { id: 'nn-2', text: 'Read' },
    ],
    safeToSpendPaise: 45000,
    reviewAt: '2026-12-10T21:00:00.000Z',
    misses: [
      {
        kind: 'habit',
        refId: 'habit-1',
        reason: 'energy',
        detail: 'tired',
        note: 'Late shift',
        also: [{ reason: 'time', detail: 'started_late' }],
        prior: { reason: 'low_energy' },
      },
    ],
    verdict: 'lost',
    verdictReason: 'habit missed',
    paused: 'rest',
    unscored: false,
    priorVerdict: { verdict: 'won', reason: 'old rule' },
    sample: true,
  }
  const minimal: DayRecord = {
    id: 'day-2',
    date: '2026-12-11',
    nonNegotiables: [],
    safeToSpendPaise: 0,
    misses: [],
  }

  it('round-trips a fully populated day', () => {
    expect(dayFromRow(stored<DayRow>(dayToRow(full), 'day-1'))).toStrictEqual(full)
  })

  it('round-trips a minimal day and leaves optional keys absent', () => {
    expect(dayToRow(minimal)).toHaveProperty('id', 'day-2')
    const back = dayFromRow(stored<DayRow>(dayToRow(minimal), 'day-2'))
    expect(back).toStrictEqual(minimal)
  })
})

describe('plan block', () => {
  const full: DayBlock = {
    id: 'blk-1',
    date: '2026-12-10',
    start: '07:30',
    minutes: 45,
    title: 'Gym',
    habitId: 'habit-1',
    checkinId: 'c1',
    done: false,
    sample: true,
  }
  const minimal: DayBlock = { date: '2026-12-11', start: '18:00', minutes: 30, title: 'Walk' }

  it('round-trips a fully populated block', () => {
    expect(blockFromRow(stored<BlockRow>(blockToRow(full), 'blk-1'))).toStrictEqual(full)
  })

  it('round-trips a minimal block and leaves optional keys absent', () => {
    expect(blockToRow(minimal)).not.toHaveProperty('id')
    const back = blockFromRow(stored<BlockRow>(blockToRow(minimal), 'blk-2'))
    expect(back).toStrictEqual({ ...minimal, id: 'blk-2' })
  })
})

describe('week or month review', () => {
  const full: WeekReviewRow = {
    id: 'rev-1',
    kind: 'week',
    periodKey: '2026-W50',
    completedAt: '2026-12-13T20:00:00.000Z',
    adjustment: 'shrink',
    sample: true,
  }
  const minimal: WeekReviewRow = {
    kind: 'month',
    periodKey: '2026-12',
    completedAt: '2026-12-31T20:00:00.000Z',
  }

  it('round-trips a fully populated review', () => {
    expect(reviewFromRow(stored<ReviewRow>(reviewToRow(full), 'rev-1'))).toStrictEqual(full)
  })

  it('round-trips a minimal review and leaves optional keys absent', () => {
    expect(reviewToRow(minimal)).not.toHaveProperty('id')
    const back = reviewFromRow(stored<ReviewRow>(reviewToRow(minimal), 'rev-2'))
    expect(back).toStrictEqual({ ...minimal, id: 'rev-2' })
  })
})

describe('settings', () => {
  const full: AppSettings = {
    id: 'settings-1',
    currency: 'INR',
    hasSeededDemoData: true,
    reviewStartHour: 21,
    morningReminderHour: 7,
    eveningReminderHour: 20,
    dayStartHour: 6,
    dayEndHour: 23,
    creed: 'Show up and finish',
    theme: 'livery',
    verdictRule: 2,
    captureUrl: 'https://example.com/inbox?token=abc',
    captureDismissed: ['alert-1'],
    captureAccounts: { 'hdfc|card|1234': 'acc-1' },
    moneyLabels: [{ name: 'Food', categoryId: 'cat-1' }],
    labelsV2At: '2026-11-01T00:00:00.000Z',
    loans: [
      {
        id: 'loan-1',
        name: 'Car',
        leftPaise: 1000000,
        asOf: '2026-12-01',
        emiPaise: null,
        categoryId: 'cat-1',
        label: null,
      },
    ],
    askReasoning: false,
    balanceTallies: { 'acc-1': { bankPaise: 100, arcPaise: 90, at: '2026-12-01T00:00:00.000Z' } },
  }
  const minimal: AppSettings = { id: 'settings-2', currency: 'INR', hasSeededDemoData: false }

  it('round-trips a fully populated settings object', () => {
    expect(settingsFromRow(stored<SettingsRow>(settingsToRow(full), 'settings-1'))).toStrictEqual(
      full,
    )
  })

  it('round-trips minimal settings and leaves optional keys absent', () => {
    const back = settingsFromRow(stored<SettingsRow>(settingsToRow(minimal), 'settings-2'))
    expect(back).toStrictEqual(minimal)
  })

  it('strips askKey and askModels so the Ask key and model never reach the row', () => {
    const row = settingsToRow({
      ...full,
      askKey: 'secret-key-value',
      askModels: { lite: 'lite-model', flash: 'flash-model' },
    })
    expect(row.data).not.toHaveProperty('askKey')
    expect(row.data).not.toHaveProperty('askModels')
    expect(JSON.stringify(row)).not.toContain('secret-key-value')
  })
})
