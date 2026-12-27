import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PlusIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { ActionList, Sheet } from '../../components/Sheet'
import { showToast } from '../../components/toast'
import { btn, card, chip, input } from '../../components/ui'
import { planForMonth } from '../../life/features/finance/ledger'
import {
  CATEGORY_GROUPS,
  type Category,
  type CategoryGroup,
} from '../../life/features/finance/types'
import {
  addDefaultCategories,
  CATEGORY_COLORS,
  createCategory,
  deleteCategory,
  updateCategory,
  upsertBudgetMonth,
} from '../../life/services/moneyBudgets'
import { useMoneyData, type MoneyData } from '../../life/services/moneyQueries'
import { displayColor } from '../../life/shared/lib/palette'
import { formatWholeINR, todayISODate } from '../../life/shared/lib/money'
import { attempt, Field, paiseText, rupeesText, RupeeInput, Toggle, useBack } from './moneyUi'
import { budgetList, formatPlan } from './moneyView'

const thisMonth = () => {
  const [y, m] = todayISODate().split('-').map(Number) as [number, number]
  return { year: y, monthIndex: m - 1 }
}

/** money/budgets: this month's plan by category, and the income categories. */
export function BudgetsScreen() {
  const data = useMoneyData()
  const today = todayISODate()
  const { year, monthIndex } = thisMonth()
  if (!data) return null
  const rows = budgetList(data, today)
  const apart = data.categories.filter((c) => c.kind !== 'income' && c.apart)
  const income = data.categories.filter((c) => c.kind === 'income')
  const total = rows.reduce((s, r) => s + r.plan, 0)
  const row = (c: Category, right: string) => (
    <Link
      key={c.id}
      to={c.id!}
      className="press flex min-h-11 items-center gap-2.5 border-t border-line py-1.5"
    >
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: displayColor(c.color) }}
      />
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{c.name}</span>
      <span className="tabular text-[13px] text-muted">{right}</span>
    </Link>
  )
  return (
    <div className="flex flex-col gap-[14px]">
      <PageHeader
        title="Budgets"
        subtitle={`${formatWholeINR(total)} planned this month`}
        fallback="/money"
        trailing={
          <Link to="new" aria-label="Add category" className={btn.icon}>
            <PlusIcon />
          </Link>
        }
      />
      {data.categories.length === 0 && (
        <section className={`${card} flex flex-col items-start gap-3`}>
          <p className="text-[15px] text-muted">No categories yet.</p>
          <button
            type="button"
            className={btn.primary}
            onClick={() => void attempt(() => addDefaultCategories(year, monthIndex))}
          >
            Add a starter set
          </button>
        </section>
      )}
      {rows.length > 0 && (
        <section aria-label="Spending" className={`${card} !pt-3 !pb-0`}>
          <p className="eyebrow pb-2">Spending · this month</p>
          {rows.map((r) => {
            const c = data.categories.find((x) => x.id === r.id)!
            return (
              <Link
                key={r.id}
                to={r.id}
                className="press flex min-h-14 flex-col justify-center gap-1.5 border-t border-line py-2"
              >
                <span className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: displayColor(c.color) }}
                  />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                    {r.name}
                  </span>
                  <span className="tabular text-[13px] text-muted">
                    {formatWholeINR(r.spent)} of {formatPlan(c, r.plan)}
                  </span>
                </span>
                <span
                  className={`pl-5 text-[13px] ${r.over || r.warn ? 'font-semibold text-warn' : 'text-muted'}`}
                >
                  {r.text}
                </span>
              </Link>
            )
          })}
        </section>
      )}
      {apart.length > 0 && (
        <section aria-label="Tracked apart" className={`${card} !pt-3 !pb-0`}>
          <p className="eyebrow pb-2">Tracked apart from spending</p>
          {apart.map((c) =>
            row(c, formatWholeINR(planForMonth(c, year, monthIndex, data.budgetRows))),
          )}
        </section>
      )}
      {income.length > 0 && (
        <section aria-label="Income" className={`${card} !pt-3 !pb-0`}>
          <p className="eyebrow pb-2">Income</p>
          {income.map((c) => row(c, c.earnings === false ? 'Not earnings' : 'Earnings'))}
        </section>
      )}
    </div>
  )
}

/** money/budgets/new and money/budgets/:id. */
export function CategoryForm() {
  const { id } = useParams()
  const data = useMoneyData()
  if (!data) return null
  const category = id ? data.categories.find((c) => c.id === id) : undefined
  if (id && !category)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Category" fallback="/money/budgets" />
        <p className="text-muted">That category is gone.</p>
      </div>
    )
  return <CategoryFields key={id ?? 'new'} data={data} category={category} />
}

function CategoryFields({ data, category }: { data: MoneyData; category: Category | undefined }) {
  const navigate = useNavigate()
  const back = useBack('/money/budgets')
  const { year, monthIndex } = thisMonth()
  const thisPlan = category ? planForMonth(category, year, monthIndex, data.budgetRows) : 0
  const [name, setName] = useState(category?.name ?? '')
  const [kind, setKind] = useState<'expense' | 'income'>(category?.kind ?? 'expense')
  const [group, setGroup] = useState<CategoryGroup>(category?.group ?? 'lifestyle')
  const [period, setPeriod] = useState<'month' | 'year'>(category?.period ?? 'month')
  const [plan, setPlan] = useState(
    paiseText(category ? (category.period === 'year' ? category.monthlyBudget : thisPlan) : 0),
  )
  const [onlyThisMonth, setOnlyThisMonth] = useState(false)
  const [rollover, setRollover] = useState(category?.rollover ?? false)
  const [earnings, setEarnings] = useState(category?.earnings !== false)
  const [apart, setApart] = useState(category?.apart ?? false)
  const [everyMonth, setEveryMonth] = useState(category?.everyMonth ?? false)
  const [color, setColor] = useState(
    category?.color || CATEGORY_COLORS[data.categories.length % CATEGORY_COLORS.length]!,
  )
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const income = kind === 'income'

  const save = async () => {
    setError(null)
    const amount = income ? 0 : rupeesText(plan)
    if (amount == null || amount < 0) return setError('Enter the plan in rupees.')
    const keepDefault = Boolean(category && onlyThisMonth && period === 'month' && !income)
    const input = {
      name,
      monthlyBudget: keepDefault ? category!.monthlyBudget : amount,
      color,
      kind,
      group,
      period,
      rollover,
      earnings,
      apart,
      everyMonth,
    }
    try {
      if (category?.id) {
        await updateCategory(category.id, input, year, monthIndex)
        if (keepDefault) await upsertBudgetMonth(category.id, year, monthIndex, amount)
      } else await createCategory(input, year, monthIndex)
    } catch (err) {
      return setError(err instanceof Error ? err.message : 'That did not save.')
    }
    back()
  }

  const remove = async () => {
    setConfirm(false)
    if (await attempt(() => deleteCategory(category!.id!))) {
      showToast(`${category!.name} deleted`)
      navigate('/money/budgets')
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-4">
      <PageHeader title={category ? 'Edit category' : 'Add category'} fallback="/money/budgets" />
      <Field label="Name">
        <input
          className={input}
          value={name}
          placeholder="Groceries"
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Kind">
        {(['expense', 'income'] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={chip(kind === k)}
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
          >
            {k === 'expense' ? 'Spending' : 'Income'}
          </button>
        ))}
      </div>
      {!income && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Plan period">
            {(['month', 'year'] as const).map((p) => (
              <button
                key={p}
                type="button"
                className={chip(period === p)}
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
              >
                {p === 'month' ? 'Monthly plan' : 'Yearly plan'}
              </button>
            ))}
          </div>
          <Field
            label={period === 'year' ? 'Plan for the year' : 'Plan for the month'}
            hint={period === 'year' ? 'Spread evenly over the twelve months.' : undefined}
          >
            <RupeeInput
              label={period === 'year' ? 'Plan for the year' : 'Plan for the month'}
              value={plan}
              onChange={setPlan}
            />
          </Field>
          {category && period === 'month' && (
            <Toggle
              label="Only this month"
              hint={`Keep ${formatWholeINR(category.monthlyBudget)} as the plan for other months.`}
              on={onlyThisMonth}
              onChange={setOnlyThisMonth}
            />
          )}
          <div className="flex flex-col gap-2">
            <p className="eyebrow">Group</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Group">
              {CATEGORY_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={chip(group === g.id)}
                  aria-pressed={group === g.id}
                  onClick={() => setGroup(g.id)}
                >
                  {g.label}
                </button>
              ))}
            </div>
            {group === 'commitments' && (
              <p className="text-[13px] text-muted">
                Fixed bills: not part of what is safe to spend each day.
              </p>
            )}
          </div>
          <div className="flex flex-col">
            {period === 'month' && (
              <Toggle
                label="Roll over"
                hint="Last month's unspent plan carries into this one."
                on={rollover}
                onChange={setRollover}
              />
            )}
            <Toggle
              label="Every month"
              hint="A recurring cost: subscriptions, house bills, EMI."
              on={everyMonth}
              onChange={setEveryMonth}
            />
            <Toggle
              label="Track apart"
              hint="Investments, loan EMIs: never counted as spending."
              on={apart}
              onChange={setApart}
            />
          </div>
        </>
      )}
      {income && (
        <Toggle
          label="Counts as earnings"
          hint="Off for reimbursements and the like."
          on={earnings}
          onChange={setEarnings}
        />
      )}
      <div className="flex flex-col gap-2">
        <p className="eyebrow">Colour</p>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Colour">
          {CATEGORY_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              aria-pressed={color === c}
              className="press grid size-11 place-items-center"
              onClick={() => setColor(c)}
            >
              <span
                className={`size-7 rounded-full ${color === c ? 'outline-2 outline-offset-2 outline-accent' : ''}`}
                style={{ background: displayColor(c) }}
              />
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <button type="button" className={btn.primary} onClick={() => void save()}>
          Save category
        </button>
        {category && (
          <button type="button" className={btn.danger} onClick={() => setConfirm(true)}>
            Delete
          </button>
        )}
      </div>
      <Sheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Delete ${category?.name ?? ''}?`}
      >
        <p className="px-5 text-[13px] text-muted">
          Its entries stay, with no category. Its plans go.
        </p>
        <ActionList
          actions={[
            { label: 'Delete category', danger: true, onClick: () => void remove() },
            { label: 'Keep it', onClick: () => setConfirm(false) },
          ]}
        />
      </Sheet>
    </div>
  )
}
