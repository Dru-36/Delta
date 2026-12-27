/**
 * Converters between Arc's camelCase domain types (src/life) and Delta's snake_case row types
 * (src/db/types.ts). Each pair has xFromRow (row to domain) and xToRow (domain to the columns the
 * repo writes; BaseRow fields are left out, because the repo sets created_at and updated_at).
 *
 * Null rule: an optional domain field (x?: T) is stored as a nullable column. Undefined is written
 * as null, and a null column is read back as the field being absent, so the key is not set at all.
 * A field typed T | null keeps null as null. A sample flag is written as false when undefined, and
 * only a true sample is read back. jsonb columns are passed through as given.
 */
import type {
  Account as AccountRow,
  BaseRow,
  BudgetMonth as BudgetMonthRow,
  Habit as HabitRow,
  HabitLog as HabitLogRow,
  JsonValue,
  LifeDay as DayRow,
  LifeGoal as GoalRow,
  LifeReview as ReviewRow,
  LifeSettings as SettingsRow,
  MoneyCategory as CategoryRow,
  MoneyTransaction as TransactionRow,
  PlanBlock as BlockRow,
} from '../db/types'
import type { DayBlock } from './data/dayPlan'
import type {
  DayMiss,
  DayRecord,
  DayVerdict,
  NonNegotiable,
  PauseKind,
  WeekReviewRow,
} from './data/dayRules'
import type { HabitReasonSet } from './data/missReasons'
import type { SpendWhy, WithWhom } from './features/finance/spendWhy'
import type {
  Account as DomainAccount,
  AccountType,
  AppSettings,
  BudgetMonth as DomainBudgetMonth,
  Category as DomainCategory,
  CategoryGroup,
  Transaction as DomainTransaction,
} from './features/finance/types'
import type {
  Goal as DomainGoal,
  GoalCategory,
  GoalStatus,
  GoalType,
  Milestone,
} from './features/goals/types'
import type {
  CheckinState,
  Habit as DomainHabit,
  HabitAuto,
  HabitCheckin,
  HabitFrequency,
  HabitLog as DomainHabitLog,
  HabitType,
  LogSetBy,
} from './features/habits/types'

/** The columns a repo insert or update takes: every row field except BaseRow, plus an optional id. */
export type RowInput<R extends BaseRow> = Omit<R, keyof BaseRow> & { id?: string }

type PreMap = NonNullable<DomainTransaction['preMap']>
type PriorVerdict = NonNullable<DayRecord['priorVerdict']>
type Adjustment = NonNullable<WeekReviewRow['adjustment']>

/** `{ id }` when the domain object has one, else nothing. */
function idPart(id: string | undefined): { id?: string } {
  return id === undefined ? {} : { id }
}

/** `{ [key]: value }`, or nothing when the column is null: keeps an absent optional field absent. */
function some<K extends string, V>(key: K, value: V | null): { [P in K]?: V } {
  return value === null ? {} : ({ [key]: value } as { [P in K]?: V })
}

/** `{ sample: true }` only for a real sample row; a false flag is left out. */
function sampleFromRow(sample: boolean): { sample?: true } {
  return sample ? { sample: true } : {}
}

/** Reads a jsonb column as the domain type. The database stores it as given, so this is an assertion. */
function fromJson<T>(value: JsonValue | null): T {
  return value as unknown as T
}

/** Writes a domain value into a jsonb column. */
function toJson(value: unknown): JsonValue {
  return value as JsonValue
}

/** Writes an optional domain value into a nullable jsonb column: undefined is stored as null. */
function toJsonOrNull(value: unknown): JsonValue | null {
  return value === undefined || value === null ? null : (value as JsonValue)
}

/* ---------- Money: accounts, categories, budgets, transactions ---------- */

export function accountFromRow(row: AccountRow): DomainAccount {
  return {
    id: row.id,
    name: row.name,
    type: row.type as AccountType,
    openingBalance: row.opening_balance,
    // Not stored: Arc derives the balance from the opening balance and the postings. This is the
    // starting point; the ledger works out the real figure before anything shows it.
    balance: row.opening_balance,
    ...some('archivedAt', row.archived_at),
    creditLimit: row.credit_limit,
    dueDayOfMonth: row.due_day_of_month,
    ...some('statementDayOfMonth', row.statement_day_of_month),
    ...some('dueBack', row.due_back),
    notes: row.notes,
    createdAt: row.created_at,
    ...sampleFromRow(row.sample),
  }
}

export function accountToRow(a: DomainAccount): RowInput<AccountRow> {
  return {
    ...idPart(a.id),
    name: a.name,
    type: a.type,
    opening_balance: a.openingBalance,
    archived_at: a.archivedAt ?? null,
    credit_limit: a.creditLimit,
    due_day_of_month: a.dueDayOfMonth,
    statement_day_of_month: a.statementDayOfMonth ?? null,
    due_back: a.dueBack ?? null,
    notes: a.notes,
    sample: a.sample ?? false,
  }
}

export function categoryFromRow(row: CategoryRow): DomainCategory {
  return {
    id: row.id,
    name: row.name,
    monthlyBudget: row.monthly_budget,
    color: row.color,
    createdAt: row.created_at,
    ...sampleFromRow(row.sample),
    ...some('kind', row.kind as 'expense' | 'income' | null),
    ...some('group', row.category_group as CategoryGroup | null),
    ...some('period', row.period as 'month' | 'year' | null),
    ...some('rollover', row.rollover),
    ...some('earnings', row.earnings),
    ...some('apart', row.apart),
    ...some('everyMonth', row.every_month),
  }
}

export function categoryToRow(c: DomainCategory): RowInput<CategoryRow> {
  return {
    ...idPart(c.id),
    name: c.name,
    monthly_budget: c.monthlyBudget,
    color: c.color,
    kind: c.kind ?? null,
    category_group: c.group ?? null,
    period: c.period ?? null,
    rollover: c.rollover ?? null,
    earnings: c.earnings ?? null,
    apart: c.apart ?? null,
    every_month: c.everyMonth ?? null,
    sample: c.sample ?? false,
  }
}

export function budgetMonthFromRow(row: BudgetMonthRow): DomainBudgetMonth {
  return {
    id: row.id,
    categoryId: row.category_id,
    year: row.year,
    monthIndex: row.month_index,
    amount: row.amount,
    ...sampleFromRow(row.sample),
  }
}

export function budgetMonthToRow(b: DomainBudgetMonth): RowInput<BudgetMonthRow> {
  return {
    ...idPart(b.id),
    category_id: b.categoryId,
    year: b.year,
    month_index: b.monthIndex,
    amount: b.amount,
    sample: b.sample ?? false,
  }
}

export function transactionFromRow(row: TransactionRow): DomainTransaction {
  return {
    id: row.id,
    date: row.date,
    amount: row.amount,
    kind: row.kind as DomainTransaction['kind'],
    accountId: row.account_id,
    counterpartAccountId: row.counterpart_account_id,
    categoryId: row.category_id,
    note: row.note,
    ...some('recurring', row.recurring),
    ...some('labels', row.labels),
    ...some('adjustment', row.adjustment),
    ...some('captureId', row.capture_id),
    ...some('why', row.why as SpendWhy | null),
    ...some('withWhom', row.with_whom as WithWhom | null),
    ...some('preMap', fromJson<PreMap>(row.pre_map)),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...sampleFromRow(row.sample),
  }
}

export function transactionToRow(t: DomainTransaction): RowInput<TransactionRow> {
  return {
    ...idPart(t.id),
    date: t.date,
    amount: t.amount,
    kind: t.kind,
    account_id: t.accountId,
    counterpart_account_id: t.counterpartAccountId,
    category_id: t.categoryId,
    note: t.note,
    recurring: t.recurring ?? null,
    labels: t.labels ?? null,
    adjustment: t.adjustment ?? null,
    capture_id: t.captureId ?? null,
    why: t.why ?? null,
    with_whom: t.withWhom ?? null,
    pre_map: toJsonOrNull(t.preMap),
    sample: t.sample ?? false,
  }
}

/* ---------- Goals and habits ---------- */

export function goalFromRow(row: GoalRow): DomainGoal {
  return {
    id: row.id,
    name: row.name,
    ...some('description', row.description),
    ...some('why', row.why),
    category: row.category as GoalCategory,
    type: row.type as GoalType,
    ...some('targetValue', row.target_value),
    ...some('currentValue', row.current_value),
    ...some('unit', row.unit),
    ...some('linkedAccountId', row.linked_account_id),
    ...some('deadline', row.deadline),
    ...some('targetDate', row.target_date),
    ...some('milestones', fromJson<Milestone[]>(row.milestones)),
    ...some('habitIds', row.habit_ids),
    status: row.status as GoalStatus,
    createdAt: row.created_at,
    ...some('completedAt', row.completed_at),
    ...sampleFromRow(row.sample),
  }
}

export function goalToRow(g: DomainGoal): RowInput<GoalRow> {
  return {
    ...idPart(g.id),
    name: g.name,
    description: g.description ?? null,
    why: g.why ?? null,
    category: g.category,
    type: g.type,
    target_value: g.targetValue ?? null,
    current_value: g.currentValue ?? null,
    unit: g.unit ?? null,
    linked_account_id: g.linkedAccountId ?? null,
    deadline: g.deadline ?? null,
    target_date: g.targetDate ?? null,
    milestones: toJsonOrNull(g.milestones),
    habit_ids: g.habitIds ?? null,
    status: g.status,
    completed_at: g.completedAt ?? null,
    sample: g.sample ?? false,
  }
}

export function habitFromRow(row: HabitRow): DomainHabit {
  return {
    id: row.id,
    name: row.name,
    ...some('description', row.description),
    ...some('icon', row.icon),
    ...some('color', row.color),
    type: row.type as HabitType,
    ...some('targetValue', row.target_value),
    ...some('unit', row.unit),
    frequency: fromJson<HabitFrequency>(row.frequency),
    ...some('goalId', row.goal_id),
    ...some('identity', row.identity),
    ...some('checkins', fromJson<HabitCheckin[]>(row.checkins)),
    ...some('requiredCheckins', row.required_checkins),
    ...some('missReasons', row.miss_reasons as HabitReasonSet | null),
    ...some('private', row.private),
    ...some('auto', fromJson<HabitAuto>(row.auto ?? null)),
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    ...some('archivedAt', row.archived_at),
    ...sampleFromRow(row.sample),
  }
}

export function habitToRow(h: DomainHabit): RowInput<HabitRow> {
  return {
    ...idPart(h.id),
    name: h.name,
    description: h.description ?? null,
    icon: h.icon ?? null,
    color: h.color ?? null,
    type: h.type,
    target_value: h.targetValue ?? null,
    unit: h.unit ?? null,
    frequency: toJson(h.frequency),
    goal_id: h.goalId ?? null,
    identity: h.identity ?? null,
    checkins: toJsonOrNull(h.checkins),
    required_checkins: h.requiredCheckins ?? null,
    miss_reasons: h.missReasons ?? null,
    private: h.private ?? null,
    auto: toJsonOrNull(h.auto),
    sort_order: h.sortOrder,
    archived_at: h.archivedAt ?? null,
    sample: h.sample ?? false,
  }
}

export function habitLogFromRow(row: HabitLogRow): DomainHabitLog {
  return {
    id: row.id,
    habitId: row.habit_id,
    date: row.date,
    completed: row.completed,
    ...some('excused', row.excused as PauseKind | null),
    ...some('missed', row.missed),
    ...some('value', row.value),
    ...some('checkins', fromJson<Record<string, CheckinState>>(row.checkins)),
    ...some('note', row.note),
    ...some('setBy', (row.set_by ?? null) as LogSetBy | null),
    loggedAt: row.logged_at,
    ...sampleFromRow(row.sample),
  }
}

export function habitLogToRow(l: DomainHabitLog): RowInput<HabitLogRow> {
  return {
    ...idPart(l.id),
    habit_id: l.habitId,
    date: l.date,
    completed: l.completed,
    excused: l.excused ?? null,
    missed: l.missed ?? null,
    value: l.value ?? null,
    checkins: toJsonOrNull(l.checkins),
    note: l.note ?? null,
    set_by: l.setBy ?? null,
    logged_at: l.loggedAt,
    sample: l.sample ?? false,
  }
}

/* ---------- Days, plan blocks, reviews ---------- */

export function dayFromRow(row: DayRow): DayRecord {
  return {
    id: row.id,
    date: row.date,
    ...some('planAt', row.plan_at),
    nonNegotiables: fromJson<NonNegotiable[]>(row.non_negotiables),
    safeToSpendPaise: row.safe_to_spend_paise,
    ...some('reviewAt', row.review_at),
    misses: fromJson<DayMiss[]>(row.misses),
    ...some('verdict', row.verdict as DayVerdict | null),
    ...some('verdictReason', row.verdict_reason),
    ...some('paused', row.paused as PauseKind | null),
    ...some('unscored', row.unscored),
    ...some('priorVerdict', fromJson<PriorVerdict>(row.prior_verdict)),
    ...sampleFromRow(row.sample),
  }
}

export function dayToRow(d: DayRecord): RowInput<DayRow> {
  return {
    ...idPart(d.id),
    date: d.date,
    plan_at: d.planAt ?? null,
    non_negotiables: toJson(d.nonNegotiables),
    safe_to_spend_paise: d.safeToSpendPaise,
    review_at: d.reviewAt ?? null,
    misses: toJson(d.misses),
    verdict: d.verdict ?? null,
    verdict_reason: d.verdictReason ?? null,
    paused: d.paused ?? null,
    unscored: d.unscored ?? null,
    prior_verdict: toJsonOrNull(d.priorVerdict),
    sample: d.sample ?? false,
  }
}

export function blockFromRow(row: BlockRow): DayBlock {
  return {
    id: row.id,
    date: row.date,
    start: row.start,
    minutes: row.minutes,
    title: row.title,
    ...some('habitId', row.habit_id),
    ...some('checkinId', row.checkin_id),
    ...some('done', row.done),
    ...sampleFromRow(row.sample),
  }
}

export function blockToRow(b: DayBlock): RowInput<BlockRow> {
  return {
    ...idPart(b.id),
    date: b.date,
    start: b.start,
    minutes: b.minutes,
    title: b.title,
    habit_id: b.habitId ?? null,
    checkin_id: b.checkinId ?? null,
    done: b.done ?? null,
    sample: b.sample ?? false,
  }
}

export function reviewFromRow(row: ReviewRow): WeekReviewRow {
  return {
    id: row.id,
    kind: row.kind as WeekReviewRow['kind'],
    periodKey: row.period_key,
    completedAt: row.completed_at,
    ...some('adjustment', row.adjustment as Adjustment | null),
    ...sampleFromRow(row.sample),
  }
}

export function reviewToRow(r: WeekReviewRow): RowInput<ReviewRow> {
  return {
    ...idPart(r.id),
    kind: r.kind,
    period_key: r.periodKey,
    completed_at: r.completedAt,
    adjustment: r.adjustment ?? null,
    sample: r.sample ?? false,
  }
}

/* ---------- Settings: one row per user, the whole AppSettings as jsonb ---------- */

/**
 * The settings row keeps every AppSettings field except id, askKey and askModels. The Ask key and
 * model choice stay on the device (src/features/ask/gemini.ts), so they are stripped here and never synced.
 */
export function settingsFromRow(row: SettingsRow): AppSettings {
  const data = fromJson<Partial<AppSettings>>(row.data)
  return {
    ...data,
    currency: data.currency ?? 'INR',
    hasSeededDemoData: data.hasSeededDemoData ?? false,
    id: row.id,
  }
}

export function settingsToRow(s: AppSettings): RowInput<SettingsRow> {
  const { id: _id, askKey: _askKey, askModels: _askModels, ...data } = s
  return { ...idPart(s.id), data: toJson(data) }
}
