import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PlusIcon } from '../../components/icons'
import { MoneyTabs } from './MoneyTabs'
import { PageHeader } from '../../components/PageHeader'
import { Sheet } from '../../components/Sheet'
import { showToast } from '../../components/toast'
import { btn, card, chip, input } from '../../components/ui'
import { loanLeft } from '../../life/features/finance/loans'
import type { Account, AccountType } from '../../life/features/finance/types'
import {
  archiveAccount,
  createAccount,
  creditUtilizationPercent,
  restoreAccount,
  updateAccount,
} from '../../life/services/moneyAccounts'
import { addLoan, removeLoan } from '../../life/services/moneyLabels'
import { useMoneyData, type MoneyData } from '../../life/services/moneyQueries'
import { formatWholeINR, todayISODate } from '../../life/shared/lib/money'
import { attempt, Field, paiseText, rupeesText, RupeeInput, useBack } from './moneyUi'
import { accountLine, ACCOUNT_TYPE_LABEL, netWorth, signedINR } from './moneyView'
import { ChipGroup } from './TransactionForm'

const TYPES: AccountType[] = ['bank', 'cash', 'credit_card', 'receivable']

/** money/accounts: every account with its ledger balance, archived ones, and loans. */
export function AccountsScreen() {
  const data = useMoneyData()
  const today = todayISODate()
  const [showArchived, setShowArchived] = useState(false)
  const [loanOpen, setLoanOpen] = useState(false)
  if (!data) return null
  return (
    <div className="flex flex-col gap-[14px]">
      <MoneyTabs
        active="accounts"
        title="Accounts"
        trailing={
          <Link to="new" aria-label="Add account" className={btn.icon}>
            <PlusIcon />
          </Link>
        }
      />
      <p className="tabular text-[15px] text-muted">
        Net worth {signedINR(netWorth(data.accounts))}
      </p>
      <section aria-label="Accounts" className={`${card} !py-0`}>
        {data.accounts.length === 0 && (
          <div className="flex flex-col items-start gap-3 py-4">
            <p className="text-[15px] text-muted">No accounts yet.</p>
            <Link to="new" className={`${btn.primary} grid place-items-center`}>
              Add an account
            </Link>
          </div>
        )}
        {data.accounts.map((a, i) => {
          const line = accountLine(a, today)
          const used = creditUtilizationPercent(a)
          return (
            <Link
              key={a.id}
              to={a.id!}
              className={`press flex min-h-14 items-center gap-2.5 py-2 ${i ? 'border-t border-line' : ''}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{a.name}</span>
                <span className="block text-[13px] text-muted">
                  {line.kind}
                  {used != null ? ` · ${Math.round(used)}% of limit` : ''}
                </span>
              </span>
              <span
                className={`tabular text-[15px] font-semibold ${line.negative ? 'text-warn' : ''}`}
              >
                {signedINR(line.value)}
              </span>
            </Link>
          )
        })}
      </section>

      {data.archived.length > 0 && (
        <section aria-label="Archived accounts" className={`${card} !py-0`}>
          <button
            type="button"
            className="press flex min-h-11 w-full items-center justify-between py-2 text-left"
            aria-expanded={showArchived}
            onClick={() => setShowArchived((v) => !v)}
          >
            <span className="eyebrow">Archived · {data.archived.length}</span>
            <span className="text-[13px] font-semibold text-accent">
              {showArchived ? 'Hide' : 'Show'}
            </span>
          </button>
          {showArchived &&
            data.archived.map((a) => (
              <div key={a.id} className="flex items-center gap-2 border-t border-line py-1.5">
                <span className="min-w-0 flex-1 truncate pl-1 text-[15px]">{a.name}</span>
                <button
                  type="button"
                  className={btn.ghost}
                  onClick={() => void attempt(() => restoreAccount(a.id!))}
                >
                  Restore
                </button>
              </div>
            ))}
        </section>
      )}

      <section aria-label="Loans" className={`${card} flex flex-col !pb-1`}>
        <div className="flex items-center justify-between pb-1">
          <p className="eyebrow">Loans</p>
          <button type="button" className={`${btn.ghost} -my-1`} onClick={() => setLoanOpen(true)}>
            Add loan
          </button>
        </div>
        {(data.settings.loans ?? []).length === 0 && (
          <p className="border-t border-line py-3 text-[13px] text-muted">
            A loan you are paying off: what is left, paid down by the EMIs you log in its category.
          </p>
        )}
        {(data.settings.loans ?? []).map((loan) => (
          <div
            key={loan.id}
            className="flex min-h-11 items-center gap-2 border-t border-line py-1.5"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{loan.name}</span>
              <span className="block text-[13px] text-muted">
                {loan.emiPaise ? `EMI ${formatWholeINR(loan.emiPaise)} · ` : ''}
                {data.categories.find((c) => c.id === loan.categoryId)?.name ?? 'Category gone'}
              </span>
            </span>
            <span className="tabular text-[15px] font-semibold">
              {formatWholeINR(loanLeft(loan, data.transactions))} left
            </span>
            <button
              type="button"
              className={btn.ghost}
              aria-label={`Remove ${loan.name}`}
              onClick={() => void attempt(() => removeLoan(loan.id))}
            >
              Remove
            </button>
          </div>
        ))}
      </section>
      <Sheet open={loanOpen} onClose={() => setLoanOpen(false)} title="Add a loan">
        {loanOpen && <LoanForm data={data} onDone={() => setLoanOpen(false)} />}
      </Sheet>
    </div>
  )
}

function LoanForm({ data, onDone }: { data: MoneyData; onDone: () => void }) {
  const [name, setName] = useState('')
  const [left, setLeft] = useState('')
  const [emi, setEmi] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    const leftPaise = rupeesText(left)
    const emiPaise = rupeesText(emi)
    if (leftPaise == null || emiPaise == null) return setError('Enter amounts in rupees.')
    try {
      await addLoan({
        name,
        leftPaise,
        emiPaise: emiPaise || null,
        asOf: todayISODate(),
        categoryId,
      })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save.')
    }
  }
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-5">
      <Field label="Name">
        <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Left to pay today">
        <RupeeInput label="Left to pay today" value={left} onChange={setLeft} />
      </Field>
      <Field label="EMI (optional)">
        <RupeeInput label="EMI" value={emi} onChange={setEmi} />
      </Field>
      <ChipGroup
        label="EMIs are logged in"
        options={data.categories
          .filter((c) => c.kind !== 'income')
          .map((c) => ({ id: c.id!, name: c.name }))}
        value={categoryId}
        onPick={setCategoryId}
        empty="Add a category first."
      />
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <button type="button" className={btn.primary} onClick={() => void save()}>
        Save loan
      </button>
    </div>
  )
}

/** money/accounts/new and money/accounts/:id. */
export function AccountForm() {
  const { id } = useParams()
  const data = useMoneyData()
  if (!data) return null
  const account = id ? [...data.accounts, ...data.archived].find((a) => a.id === id) : undefined
  if (id && !account)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Account" fallback="/money/accounts" />
        <p className="text-muted">That account is gone.</p>
      </div>
    )
  return <AccountFields key={id ?? 'new'} account={account} />
}

function AccountFields({ account }: { account: Account | undefined }) {
  const navigate = useNavigate()
  const back = useBack('/money/accounts')
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'bank')
  const [opening, setOpening] = useState(account ? String(account.openingBalance / 100) : '')
  const [limit, setLimit] = useState(paiseText(account?.creditLimit))
  const [due, setDue] = useState(account?.dueDayOfMonth ? String(account.dueDayOfMonth) : '')
  const [statement, setStatement] = useState(
    account?.statementDayOfMonth ? String(account.statementDayOfMonth) : '',
  )
  const [dueBack, setDueBack] = useState(account?.dueBack ?? '')
  const [notes, setNotes] = useState(account?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const card = type === 'credit_card'
  const day = (text: string) => (text.trim() ? Number(text) : null)

  const save = async () => {
    setError(null)
    const openingBalance = rupeesText(opening)
    const creditLimit = rupeesText(limit)
    if (openingBalance == null || creditLimit == null) return setError('Enter amounts in rupees.')
    const input = {
      name,
      type,
      openingBalance,
      creditLimit: card && creditLimit ? creditLimit : null,
      dueDayOfMonth: card ? day(due) : null,
      statementDayOfMonth: card ? day(statement) : null,
      dueBack: type === 'receivable' ? dueBack || null : null,
      notes,
    }
    try {
      if (account?.id) await updateAccount(account.id, input)
      else await createAccount(input)
    } catch (err) {
      return setError(err instanceof Error ? err.message : 'That did not save.')
    }
    back()
  }

  const archive = async () => {
    const id = account!.id!
    if (await attempt(() => archiveAccount(id))) {
      showToast(`${account!.name} archived`, () => restoreAccount(id))
      navigate('/money/accounts')
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-4">
      <PageHeader title={account ? 'Edit account' : 'Add account'} fallback="/money/accounts" />
      <Field label="Name">
        <input
          className={input}
          value={name}
          placeholder="HDFC savings"
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <div className="flex flex-col gap-2">
        <p className="eyebrow">Type</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Type">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className={chip(type === t)}
              aria-pressed={type === t}
              onClick={() => setType(t)}
            >
              {ACCOUNT_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
      </div>
      <Field
        label={card ? 'Owed on it now' : type === 'receivable' ? 'They owe you' : 'Balance now'}
        hint={account ? 'The starting figure; what you log since moves the balance.' : undefined}
      >
        <RupeeInput
          label={card ? 'Owed on it now' : type === 'receivable' ? 'They owe you' : 'Balance now'}
          value={opening}
          onChange={setOpening}
        />
      </Field>
      {card && (
        <>
          <Field label="Credit limit">
            <RupeeInput label="Credit limit" value={limit} onChange={setLimit} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bill due day">
              <input
                className={input}
                inputMode="numeric"
                value={due}
                placeholder="4"
                onChange={(e) => setDue(e.target.value)}
              />
            </Field>
            <Field label="Statement day">
              <input
                className={input}
                inputMode="numeric"
                value={statement}
                placeholder="15"
                onChange={(e) => setStatement(e.target.value)}
              />
            </Field>
          </div>
        </>
      )}
      {type === 'receivable' && (
        <Field label="Due back by (optional)">
          <input
            type="date"
            className={input}
            value={dueBack}
            onChange={(e) => setDueBack(e.target.value)}
          />
        </Field>
      )}
      <Field label="Notes">
        <input className={input} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <button type="button" className={btn.primary} onClick={() => void save()}>
          Save account
        </button>
        {account && !account.archivedAt && (
          <button type="button" className={btn.danger} onClick={() => void archive()}>
            Archive
          </button>
        )}
      </div>
    </div>
  )
}
