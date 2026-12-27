/**
 * Category and budget service. A category holds a name, colour, group and a default plan; each
 * calendar month can override the plan in budget_month (one row per category and month, by a
 * deterministic id; an existing row for the same key, say one brought over from Arc, is updated in
 * place), so changing July does not rewrite August. Income categories have no plan; a yearly
 * category's plan is one yearly figure spread over the months (no month rows); rollover carries last
 * month's unspent plan into this one (the ledger's planForMonth). As Arc's categoryService.
 */
import { planForMonth } from '../features/finance/ledger'
import type { BudgetMonth, Category, CategoryGroup } from '../features/finance/types'
import { categoryToRow } from '../rows'
import { DOT_COLORS } from '../shared/lib/palette'
import { budgetMonthId, getCategory } from './moneyData'
import { isLive, lifeDb, lifeRepo } from './store'

export interface CategoryInput {
  name: string
  /** Default / this month's plan in paise. For a yearly category: the yearly amount. */
  monthlyBudget: number
  color: string
  /** Missing = expense. */
  kind?: 'expense' | 'income'
  group?: CategoryGroup
  /** 'year': monthlyBudget is the yearly amount. */
  period?: 'month' | 'year'
  rollover?: boolean
  /** Income categories only. Missing = counts as earnings. */
  earnings?: boolean
  /** Tracked apart from spending (Loan EMI, Investments). Left out on an update = keep. */
  apart?: boolean
  /** A recurring cost shown under Every month. Left out on an update = keep. */
  everyMonth?: boolean
}

export const CATEGORY_COLORS = DOT_COLORS.map((option) => option.value)

/**
 * The starter categories Arc offered (its seed.ts), plans in paise. Offered on first run; nothing
 * else is seeded, never sample transactions.
 */
export const DEFAULT_CATEGORIES: CategoryInput[] = [
  { name: 'Groceries', group: 'essentials', monthlyBudget: 12_000_00, color: CATEGORY_COLORS[0]! },
  {
    name: 'Food & dining',
    group: 'lifestyle',
    monthlyBudget: 8_000_00,
    color: CATEGORY_COLORS[1]!,
  },
  { name: 'Travel', group: 'lifestyle', monthlyBudget: 5_000_00, color: CATEGORY_COLORS[2]! },
  {
    name: 'Bills & utilities',
    group: 'commitments',
    monthlyBudget: 7_000_00,
    color: CATEGORY_COLORS[5]!,
  },
]

function problem(input: CategoryInput): string | null {
  if (!input.name.trim()) return 'A category needs a name.'
  if (!Number.isInteger(input.monthlyBudget) || input.monthlyBudget < 0)
    return 'Enter the plan in rupees.'
  return null
}

const planned = (c: Pick<Category, 'kind' | 'period'>) => c.kind !== 'income' && c.period !== 'year'

/** The category as the input describes it (income categories carry no plan fields). */
function fromInput(input: CategoryInput, base?: Category): Category {
  const income = input.kind === 'income'
  return {
    ...(base ?? { createdAt: new Date().toISOString() }),
    name: input.name.trim(),
    monthlyBudget: input.monthlyBudget,
    color: input.color,
    kind: input.kind,
    group: input.group,
    period: income ? undefined : input.period,
    rollover: income ? undefined : input.rollover,
    earnings: income ? input.earnings : undefined,
    apart: input.apart ?? base?.apart,
    everyMonth: input.everyMonth ?? base?.everyMonth,
  } as Category
}

/** Sets one category's plan for one month (paise). */
export async function upsertBudgetMonth(
  categoryId: string,
  year: number,
  monthIndex: number,
  amount: number,
): Promise<void> {
  await lifeRepo().transact(async () => {
    const rows = await lifeDb()
      .budget_month.where('[category_id+year+month_index]')
      .equals([categoryId, year, monthIndex])
      .toArray()
    const existing = rows.find(isLive) ?? rows[0]
    if (existing) {
      if (existing.deleted_at) await lifeRepo().restore('budget_month', existing.id)
      if (existing.amount !== amount || existing.deleted_at)
        await lifeRepo().update('budget_month', existing.id, { amount })
      return
    }
    await lifeRepo().insert('budget_month', {
      id: budgetMonthId(categoryId, year, monthIndex),
      category_id: categoryId,
      year,
      month_index: monthIndex,
      amount,
      sample: false,
    })
  })
}

/** Gives every planned category a row for this month when it has none: last month's plan, else its default. */
export async function ensureMonthBudgets(year: number, monthIndex: number): Promise<number> {
  return lifeRepo().transact(async () => {
    const categories = (await lifeDb().money_category.toArray()).filter(isLive)
    if (categories.length === 0) return 0
    const rows = (await lifeDb().budget_month.toArray()).filter(isLive)
    const prev = new Date(year, monthIndex - 1, 1)
    let added = 0
    for (const category of categories) {
      if (category.kind === 'income' || category.period === 'year') continue
      const has = (y: number, m: number) =>
        rows.find((r) => r.category_id === category.id && r.year === y && r.month_index === m)
      if (has(year, monthIndex)) continue
      const copied = has(prev.getFullYear(), prev.getMonth())
      await upsertBudgetMonth(
        category.id,
        year,
        monthIndex,
        copied?.amount ?? category.monthly_budget,
      )
      added += 1
    }
    return added
  })
}

/** Adds a category; a monthly expense category also gets this month's plan row. */
export async function createCategory(
  input: CategoryInput,
  year: number,
  monthIndex: number,
): Promise<string> {
  const issue = problem(input)
  if (issue) throw new Error(issue)
  return lifeRepo().transact(async () => {
    const category = fromInput(input)
    const { id: _id, ...columns } = categoryToRow(category)
    const { id } = await lifeRepo().insert('money_category', columns)
    if (planned(category)) await upsertBudgetMonth(id, year, monthIndex, input.monthlyBudget)
    return id
  })
}

/** Edits a category; the plan typed becomes the default and this month's plan. */
export async function updateCategory(
  id: string,
  input: CategoryInput,
  year: number,
  monthIndex: number,
): Promise<void> {
  const issue = problem(input)
  if (issue) throw new Error(issue)
  await lifeRepo().transact(async () => {
    const existing = await getCategory(id)
    if (!existing) throw new Error('That category is gone.')
    const category = fromInput(input, existing)
    const { id: _id, ...columns } = categoryToRow(category)
    await lifeRepo().update('money_category', id, columns)
    if (planned(category)) await upsertBudgetMonth(id, year, monthIndex, input.monthlyBudget)
  })
}

/**
 * Deletes a category: its month plans go with it and its entries become uncategorized (they keep
 * their amounts and still count). All in one transaction.
 */
export async function deleteCategory(id: string): Promise<void> {
  await lifeRepo().transact(async () => {
    const at = new Date().toISOString()
    const linked = await lifeDb().money_transaction.where('category_id').equals(id).toArray()
    for (const tx of linked.filter(isLive))
      await lifeRepo().update('money_transaction', tx.id, { category_id: null })
    const plans = await lifeDb().budget_month.where('category_id').equals(id).toArray()
    for (const row of plans.filter(isLive)) await lifeRepo().softDelete('budget_month', row.id, at)
    await lifeRepo().softDelete('money_category', id, at)
  })
}

/** Adds Arc's starter categories whose names are not taken yet. Returns how many were added. */
export async function addDefaultCategories(year: number, monthIndex: number): Promise<number> {
  return lifeRepo().transact(async () => {
    const taken = new Set(
      (await lifeDb().money_category.toArray())
        .filter(isLive)
        .map((c) => c.name.trim().toLowerCase()),
    )
    let added = 0
    for (const input of DEFAULT_CATEGORIES) {
      if (taken.has(input.name.toLowerCase())) continue
      await createCategory(input, year, monthIndex)
      added += 1
    }
    return added
  })
}

/** Sum of every category's plan for a month (income is never planned). */
export function totalMonthlyBudget(
  categories: Category[],
  year: number,
  monthIndex: number,
  rows: BudgetMonth[],
): number {
  return categories.reduce(
    (sum, category) =>
      sum + (category.id == null ? 0 : planForMonth(category, year, monthIndex, rows)),
    0,
  )
}
