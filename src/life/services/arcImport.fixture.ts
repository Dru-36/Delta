/**
 * Synthetic Arc backups for the import's tests (unit and end-to-end). Made-up names and figures,
 * shaped like Arc's own export: Dexie Cloud ids, owner and realmId on rows, an Ask key in settings.
 */

const AT = '2026-10-01T09:00:00.000Z'

/** A current (v3) backup. Balances in paise; each account's stored balance matches its ledger. */
export function arcFixtureV3(): Record<string, unknown> {
  const sync = { owner: 'someone@example.com', realmId: 'rlm-test' }
  return {
    format: 'lifeledger-backup-v3',
    exportedAt: '2026-10-20T18:00:00.000Z',
    accounts: [
      {
        id: 'accBank1',
        name: 'Test bank',
        type: 'bank',
        openingBalance: 1_000_000,
        balance: 1_125_000,
        creditLimit: null,
        dueDayOfMonth: null,
        notes: '',
        createdAt: AT,
        ...sync,
      },
      {
        id: 'accCard1',
        name: 'Test card',
        type: 'credit_card',
        openingBalance: 40_000,
        balance: 22_000,
        creditLimit: 5_000_000,
        dueDayOfMonth: 5,
        notes: 'made up',
        createdAt: AT,
        ...sync,
      },
    ],
    categories: [
      {
        id: 'ctgFood',
        name: 'Food',
        monthlyBudget: 1_000_000,
        color: '#3366ff',
        kind: 'expense',
        group: 'essentials',
        createdAt: AT,
        ...sync,
      },
      {
        id: 'ctgPay',
        name: 'Salary',
        monthlyBudget: 0,
        color: '#22aa66',
        kind: 'income',
        earnings: true,
        createdAt: AT,
      },
    ],
    transactions: [
      tx('trnA', '2026-10-02', 50_000, 'expense', 'accBank1', null, 'ctgFood', {
        labels: ['Lunch'],
        why: 'need',
      }),
      tx('trnB', '2026-10-03', 200_000, 'income', 'accBank1', null, 'ctgPay'),
      tx('trnC', '2026-10-04', 30_000, 'payment', 'accBank1', 'accCard1', null),
      tx('trnD', '2026-10-05', 5_000, 'refund', 'accBank1', null, 'ctgFood'),
      tx('trnE', '2026-10-06', 12_000, 'expense', 'accCard1', null, 'ctgFood', {
        adjustment: false,
      }),
    ],
    budgetMonths: [
      {
        id: 'bdgctgFood_2026_9',
        categoryId: 'ctgFood',
        year: 2026,
        monthIndex: 9,
        amount: 900_000,
      },
      // A duplicate for the same month (an older device's row): Arc keeps its deterministic one.
      { id: 'bdgOld', categoryId: 'ctgFood', year: 2026, monthIndex: 9, amount: 1 },
      {
        id: 'bdgctgFood_2026_8',
        categoryId: 'ctgFood',
        year: 2026,
        monthIndex: 8,
        amount: 800_000,
      },
    ],
    settings: [
      {
        id: 'sttmain',
        currency: 'INR',
        hasSeededDemoData: false,
        creed: 'Show up.',
        dayStartHour: 6,
        dayEndHour: 22,
        verdictRule: 2,
        askKey: 'secret-key',
        askModels: { lite: 'x', flash: 'y' },
        ...sync,
      },
    ],
    habits: [
      {
        id: 'hbtRead',
        name: 'Read',
        type: 'boolean',
        frequency: { type: 'daily' },
        sortOrder: 0,
        createdAt: '2026-09-01T06:00:00.000Z',
        goalId: 'glsBook',
        ...sync,
      },
      {
        id: 'hbtMeals',
        name: 'Meals',
        type: 'checkins',
        frequency: { type: 'daily' },
        checkins: [
          { id: 'ck1', label: 'Breakfast', time: '08:00' },
          { id: 'ck2', label: 'Dinner', time: '20:00' },
        ],
        sortOrder: 1,
        createdAt: '2026-09-01T06:00:00.000Z',
      },
    ],
    habitLogs: [
      log('HbthbtRead_2026-10-01', 'hbtRead', '2026-10-01', true, '2026-10-01T21:00:00.000Z'),
      log('HbthbtRead_2026-10-02', 'hbtRead', '2026-10-02', false, '2026-10-02T21:00:00.000Z', {
        missed: true,
      }),
      // A duplicate for 1 Oct, logged earlier: Arc keeps the latest.
      log('HbtDup', 'hbtRead', '2026-10-01', false, '2026-10-01T07:00:00.000Z'),
      log('HbthbtRead_2026-10-03', 'hbtRead', '2026-10-03', true, '2026-10-03T21:00:00.000Z'),
      log('HbthbtMeals_2026-10-01', 'hbtMeals', '2026-10-01', true, '2026-10-01T20:30:00.000Z', {
        value: 2,
        checkins: { ck1: 'done', ck2: 'done' },
      }),
    ],
    goals: [
      {
        id: 'glsBook',
        name: 'Finish a book',
        category: 'learning',
        type: 'target',
        targetValue: 300,
        currentValue: 120,
        unit: 'pages',
        status: 'active',
        createdAt: AT,
        ...sync,
      },
    ],
    days: [
      {
        id: 'dys2026-10-01',
        date: '2026-10-01',
        nonNegotiables: [],
        safeToSpendPaise: 30_000,
        misses: [],
        verdict: 'won',
        verdictReason: 'All done',
        reviewAt: '2026-10-01T21:30:00.000Z',
      },
      {
        id: 'dys2026-10-02',
        date: '2026-10-02',
        nonNegotiables: [],
        safeToSpendPaise: 30_000,
        misses: [{ kind: 'habit', refId: 'hbtRead', reason: 'time', detail: 'work_ran_late' }],
        verdict: 'lost',
      },
      { id: 'dys2026-10-04', date: '2026-10-04', nonNegotiables: [], paused: 'sick' },
    ],
    reviews: [
      {
        id: 'rvwweek_2026-W40',
        kind: 'week',
        periodKey: '2026-W40',
        completedAt: AT,
        adjustment: 'add',
      },
    ],
    blocks: [
      {
        id: 'blcPlain',
        date: '2026-10-02',
        start: '09:00',
        minutes: 60,
        title: 'Deep work',
        done: true,
      },
      {
        id: 'blcRandom',
        date: '2026-10-02',
        start: '08:30',
        minutes: 15,
        title: 'Breakfast',
        habitId: 'hbtMeals',
        checkinId: 'ck1',
      },
    ],
  }
}

/** An old (v2) backup with Arc's legacy numeric ids, before habits and days existed. */
export function arcFixtureV2(): Record<string, unknown> {
  return {
    format: 'lifeledger-backup-v2',
    exportedAt: '2025-01-10T10:00:00.000Z',
    accounts: [
      {
        id: 1,
        name: 'Old cash',
        type: 'cash',
        openingBalance: 100_000,
        balance: 90_000,
        creditLimit: null,
        dueDayOfMonth: null,
        notes: '',
        createdAt: '2025-01-01T00:00:00.000Z',
      },
    ],
    categories: [{ id: 2, name: 'Snacks', monthlyBudget: 50_000, color: '#aa3300' }],
    transactions: [tx(3, '2025-01-05', 10_000, 'expense', 1, null, 2)],
    budgetMonths: [{ id: 4, categoryId: 2, year: 2025, monthIndex: 0, amount: 50_000 }],
    settings: [{ id: 1, currency: 'INR', hasSeededDemoData: false }],
    goals: [
      {
        id: 5,
        name: 'Save',
        category: 'finance',
        type: 'target',
        linkedAccountId: 1,
        status: 'active',
        createdAt: '2025-01-01T00:00:00.000Z',
      },
    ],
  }
}

function tx(
  id: string | number,
  date: string,
  amount: number,
  kind: string,
  accountId: string | number,
  counterpartAccountId: string | number | null,
  categoryId: string | number | null,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    date,
    amount,
    kind,
    accountId,
    counterpartAccountId,
    categoryId,
    note: `${kind} note`,
    createdAt: `${date}T10:00:00.000Z`,
    updatedAt: `${date}T10:00:00.000Z`,
    ...extra,
  }
}

function log(
  id: string,
  habitId: string,
  date: string,
  completed: boolean,
  loggedAt: string,
  extra: Record<string, unknown> = {},
) {
  return { id, habitId, date, completed, loggedAt, ...extra }
}
