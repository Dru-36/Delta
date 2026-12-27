import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { BackspaceIcon } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { showToast } from '../../components/toast'
import { btn, chip, input } from '../../components/ui'
import { apartCategories, pickerCategories } from '../../life/features/finance/capture/sorter'
import {
  isTagMark,
  isUnnecessary,
  labelsForCategory,
  UNNECESSARY,
} from '../../life/features/finance/labels'
import {
  canTag,
  findTag,
  hasTag,
  labelsWithTag,
  sortedTags,
  tagKey,
  untaggedCategories,
} from '../../life/features/finance/tags'
import {
  formatKeypadAmount,
  keyFromKeyboard,
  keypadToPaise,
  paiseToKeypad,
  pressKey,
  type KeypadKey,
} from '../../life/features/finance/transactions/keypad'
import type { Transaction } from '../../life/features/finance/types'
import { createTag } from '../../life/services/moneyTags'
import { useMoneyData, useTransaction, type MoneyData } from '../../life/services/moneyQueries'
import {
  createTransaction,
  deleteTransaction,
  quickEntry,
  restoreTransaction,
  updateTransaction,
} from '../../life/services/moneyTransactions'
import { formatINR, todayISODate } from '../../life/shared/lib/money'
import { attempt, Field, Toggle } from './moneyUi'
import { KIND_LABEL } from './moneyView'
import { TagPill } from './TagPill'
import { isFullFormState, readLine, type FullFormState } from './quickLine'

type Kind = Transaction['kind']
const KINDS: Kind[] = ['expense', 'income', 'refund', 'payment', 'transfer']
const KEYS: KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back']

interface Draft {
  kind: Kind
  amount: string
  accountId: string
  counterpartId: string
  categoryId: string
  note: string
  date: string
  labels: string[]
  recurring: boolean
  adjustment: boolean
}

function draftOf(tx: Transaction | null, data: MoneyData, today: string): Draft {
  return {
    kind: tx?.kind ?? 'expense',
    amount: tx ? paiseToKeypad(tx.amount) : '',
    accountId: tx?.accountId ?? data.accounts[0]?.id ?? '',
    counterpartId: tx?.counterpartAccountId ?? '',
    categoryId: tx?.categoryId ?? '',
    note: tx?.note ?? '',
    date: tx?.date ?? today,
    labels: tx?.labels ?? [],
    recurring: tx?.recurring ?? false,
    adjustment: tx?.adjustment ?? false,
  }
}

/** A new entry carried over from the one-line screen. */
function fromLine(blank: Draft, state: FullFormState, data: MoneyData): Draft {
  const read = readLine(state.line, data, quickEntry)
  return {
    ...blank,
    amount: read.amount != null ? paiseToKeypad(read.amount) : blank.amount,
    note: read.note,
    accountId: read.accountId ?? blank.accountId,
    categoryId: state.categoryId ?? '',
    labels: [...(state.avoidable ? [UNNECESSARY] : []), ...state.marks],
  }
}

/** Add an entry in full (money/add/full) or edit one (money/transactions/:id). */
export function TransactionForm() {
  const { id } = useParams()
  const data = useMoneyData()
  const tx = useTransaction(id)
  if (!data || (id && tx === undefined)) return null
  if (id && tx === null)
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Entry" fallback="/money" />
        <p className="text-muted">That entry is gone.</p>
      </div>
    )
  return <Form key={id ?? 'new'} data={data} tx={tx ?? null} />
}

function Form({ data, tx }: { data: MoneyData; tx: Transaction | null }) {
  const navigate = useNavigate()
  const today = todayISODate()
  const { state } = useLocation()
  const [d, setD] = useState<Draft>(() => {
    const blank = draftOf(tx, data, today)
    return tx || !isFullFormState(state) ? blank : fromLine(blank, state, data)
  })
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }))

  // A laptop types the amount too, unless a text field has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const key = keyFromKeyboard(e.key)
      if (key) setD((prev) => ({ ...prev, amount: pressKey(prev.amount, key) }))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The everyday ones first, then loans and investments, then the rest.
  const spending = useMemo(() => {
    const first = [...pickerCategories(data.categories), ...apartCategories(data.categories)]
    const rest = data.categories.filter((c) => c.kind !== 'income' && !first.includes(c))
    return [...first, ...rest]
  }, [data.categories])
  const avoidable = d.labels.some(isUnnecessary)
  const untagged = useMemo(() => untaggedCategories(data.categories), [data.categories])
  const taggable = {
    date: d.date,
    kind: d.kind,
    categoryId: d.categoryId || null,
    adjustment: d.adjustment,
    recurring: d.recurring,
    labels: d.labels,
  }
  const tags = canTag(taggable) ? sortedTags(data.settings.moneyTags) : []
  /** Typed in the one-line entry and not made yet. */
  const fresh = d.labels
    .filter((l) => l.startsWith('#') && !findTag(data.settings.moneyTags, l.slice(1)))
    .map((l) => l.slice(1))

  const move = d.kind === 'payment' || d.kind === 'transfer'
  const sources = data.accounts.filter((a) => !move || a.type !== 'credit_card')
  const targets = data.accounts.filter((a) =>
    d.kind === 'payment'
      ? a.type === 'credit_card'
      : a.type !== 'credit_card' && a.id !== d.accountId,
  )
  const categories =
    d.kind === 'income' ? data.categories.filter((c) => c.kind === 'income') : spending
  const labels = useMemo(
    () =>
      d.categoryId && !move
        ? labelsForCategory(data.settings, data.transactions, d.categoryId).slice(0, 8)
        : [],
    [d.categoryId, move, data],
  )

  const save = async () => {
    setError(null)
    const amount = keypadToPaise(d.amount)
    if (amount <= 0) return setError('Enter an amount.')
    if (!d.accountId) return setError('Pick an account.')
    if (move && !d.counterpartId)
      return setError(
        d.kind === 'payment' ? 'Pick the card being paid.' : 'Pick where the money went.',
      )
    const entry = {
      date: d.date,
      amount,
      kind: d.kind,
      accountId: d.accountId,
      counterpartAccountId: move ? d.counterpartId : null,
      categoryId: move ? null : d.categoryId || null,
      note: d.note,
      recurring: d.recurring,
      labels: move
        ? []
        : d.kind === 'expense'
          ? d.labels
          : d.labels.filter((l) => !isUnnecessary(l) && (d.kind === 'refund' || !isTagMark(l))),
      adjustment: d.adjustment,
    }
    try {
      if (canTag(taggable)) for (const name of fresh) await createTag({ name })
      if (tx?.id) await updateTransaction(tx.id, entry)
      else await createTransaction(entry)
    } catch (err) {
      return setError(err instanceof Error ? err.message : 'That did not save.')
    }
    showToast(tx ? 'Entry saved' : `Logged ${formatINR(amount)}`)
    navigate('/money')
  }

  const remove = async () => {
    const txId = tx!.id!
    if (await attempt(() => deleteTransaction(txId))) {
      showToast('Entry deleted', () => restoreTransaction(txId))
      navigate('/money')
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-4">
      <PageHeader title={tx ? 'Edit entry' : 'Add entry'} fallback="/money" />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Kind">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            className={chip(d.kind === k)}
            aria-pressed={d.kind === k}
            onClick={() =>
              set({
                kind: k,
                categoryId: k === 'income' || d.kind === 'income' ? '' : d.categoryId,
                counterpartId: '',
                accountId:
                  (k === 'payment' || k === 'transfer') &&
                  data.accounts.find((a) => a.id === d.accountId)?.type === 'credit_card'
                    ? (data.accounts.find((a) => a.type !== 'credit_card')?.id ?? '')
                    : d.accountId,
              })
            }
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <p
          className="figure text-center text-[44px] leading-none"
          aria-live="polite"
          aria-label="Amount"
        >
          {formatKeypadAmount(d.amount)}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-label={key === 'back' ? 'Delete digit' : key === '.' ? 'Decimal point' : key}
              className="press min-h-12 rounded-xl border border-line bg-surface text-[22px] font-semibold active:bg-surface-2"
              onClick={() => set({ amount: pressKey(d.amount, key) })}
            >
              {key === 'back' ? <BackspaceIcon className="mx-auto size-6" /> : key}
            </button>
          ))}
        </div>
      </div>

      <ChipGroup
        label={d.kind === 'payment' ? 'Paid from' : d.kind === 'transfer' ? 'From' : 'Account'}
        options={sources.map((a) => ({ id: a.id!, name: a.name }))}
        value={d.accountId}
        onPick={(accountId) =>
          set({ accountId, counterpartId: d.counterpartId === accountId ? '' : d.counterpartId })
        }
      />
      {move && (
        <ChipGroup
          label={d.kind === 'payment' ? 'Card paid' : 'To'}
          options={targets.map((a) => ({ id: a.id!, name: a.name }))}
          value={d.counterpartId}
          onPick={(counterpartId) => set({ counterpartId })}
          empty={
            d.kind === 'payment'
              ? 'Add a credit card under Accounts first.'
              : 'Add another account first.'
          }
        />
      )}
      {!move && (
        <ChipGroup
          label="Category"
          options={[
            { id: '', name: 'None' },
            ...categories.map((c) => ({ id: c.id!, name: c.name })),
          ]}
          value={d.categoryId}
          onPick={(categoryId) =>
            set({ categoryId, labels: d.labels.filter((l) => isUnnecessary(l) || isTagMark(l)) })
          }
        />
      )}
      {labels.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="eyebrow">Label</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Label">
            {labels.map((l) => {
              const on = d.labels.some((x) => x.toLowerCase() === l.name.toLowerCase())
              return (
                <button
                  key={l.name}
                  type="button"
                  className={chip(on)}
                  aria-pressed={on}
                  onClick={() =>
                    set({
                      labels: on
                        ? d.labels.filter((x) => x.toLowerCase() !== l.name.toLowerCase())
                        : [...d.labels, l.name],
                    })
                  }
                >
                  {l.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {tags.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="eyebrow">Tags</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Tags">
            {tags.map((t) => (
              <TagPill
                key={tagKey(t.name)}
                tag={t.name}
                name="this entry"
                on={hasTag(taggable, t, untagged)}
                onChange={(on) => set({ labels: labelsWithTag(taggable, t, on, untagged) })}
              />
            ))}
          </div>
        </div>
      )}

      <Field label="Note">
        <input className={input} value={d.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>
      <Field label="Date">
        <input
          type="date"
          className={input}
          value={d.date}
          max={today}
          onChange={(e) => set({ date: e.target.value || today })}
        />
      </Field>
      <div className="flex flex-col">
        {d.kind === 'expense' && (
          <Toggle
            label="Avoidable"
            hint="Money you could have kept. Ask adds these up."
            on={avoidable}
            onChange={(on) =>
              set({
                labels: on ? [...d.labels, UNNECESSARY] : d.labels.filter((l) => !isUnnecessary(l)),
              })
            }
          />
        )}
        <Toggle
          label="Repeats every month"
          on={d.recurring}
          onChange={(recurring) => set({ recurring })}
        />
        {(d.kind === 'expense' || d.kind === 'income') && (
          <Toggle
            label="Balance fix"
            hint="Moves the balance but never counts as spending or income."
            on={d.adjustment}
            onChange={(adjustment) => set({ adjustment })}
          />
        )}
      </div>

      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <button type="button" className={btn.primary} onClick={() => void save()}>
          {tx ? 'Save entry' : 'Log it'}
        </button>
        {tx && (
          <button type="button" className={btn.danger} onClick={() => void remove()}>
            Delete entry
          </button>
        )}
      </div>
    </div>
  )
}

export function ChipGroup({
  label,
  options,
  value,
  onPick,
  empty,
}: {
  label: string
  options: { id: string; name: string }[]
  value: string
  onPick: (id: string) => void
  empty?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="eyebrow">{label}</p>
      {options.length === 0 && empty ? (
        <p className="text-[13px] text-muted">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
          {options.map((o) => (
            <button
              key={o.id || 'none'}
              type="button"
              className={chip(value === o.id)}
              aria-pressed={value === o.id}
              onClick={() => onPick(o.id)}
            >
              {o.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
