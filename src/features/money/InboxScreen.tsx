import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { showToast } from '../../components/toast'
import { btn, card, input, well } from '../../components/ui'
import { parseAlert } from '../../life/features/finance/capture/alertParser'
import {
  accountKey,
  captureLinkProblem,
  isInboxRowReady,
  type InboxChoice,
  type InboxItem,
} from '../../life/features/finance/capture/inbox'
import {
  addFromInbox,
  linkToExisting,
  refreshCapture,
  setCaptureAccount,
  setCaptureUrl,
  skipAlert,
  unskipAlert,
} from '../../life/services/moneyCapture'
import { useCaptureInbox, useMoneyData, type MoneyData } from '../../life/services/moneyQueries'
import { formatINR } from '../../life/shared/lib/money'
import { attempt, Field } from './moneyUi'
import { dayMonth, KIND_LABEL } from './moneyView'

/** A labelled picker. */
export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { id: string; name: string }[]
  onChange: (id: string) => void
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-[13px] text-muted">{label}</span>
      <select
        className={`${input} !text-[15px]`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Pick…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  )
}

/**
 * An alert that is not a plain payment (a card bill, a transfer, money in or back, one that could
 * not be read), or one that corrects an entry: its accounts and category, then Add.
 */
export function InboxRow({ item, data }: { item: InboxItem; data: MoneyData }) {
  const [choice, setChoice] = useState<InboxChoice>({
    accountId: item.accountId ?? '',
    categoryId: item.categoryId ?? '',
    cardId: item.counterpartAccountId ?? '',
  })
  const set = (patch: Partial<InboxChoice>) => setChoice((c) => ({ ...c, ...patch }))
  const cashBank = data.accounts.filter((a) => a.type !== 'credit_card')
  const cards = data.accounts.filter((a) => a.type === 'credit_card')
  const expenseCats = data.categories.filter((c) => c.kind !== 'income')
  const ready = isInboxRowReady(item, choice, {
    cashBankIds: cashBank.map((a) => a.id!),
    hasExpenseCategories: expenseCats.length > 0,
  })
  const kind = item.kind
  const opt = (list: { id?: string; name: string }[]) =>
    list.map((x) => ({ id: x.id!, name: x.name }))

  const add = () =>
    attempt(async () => {
      if (!item.parsed || !kind) return
      await addFromInbox(item, {
        accountId: choice.accountId,
        counterpartAccountId: choice.cardId || null,
        categoryId: choice.categoryId || null,
        note: item.note,
        amount: item.parsed.amount,
        kind: kind as 'expense' | 'income' | 'payment' | 'refund' | 'transfer',
        date: item.date,
      })
      showToast(`Logged ${formatINR(item.parsed.amount)}`)
    })
  const skip = async () => {
    if (await attempt(() => skipAlert(item))) showToast('Skipped', () => unskipAlert(item))
  }

  return (
    <article aria-label={item.note || 'Bank alert'} className={`${card} flex flex-col gap-3`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[16px] font-semibold">
            {item.parsed ? item.note || 'Bank alert' : 'Could not read this one'}
          </p>
          <p className="text-[13px] text-muted">
            {dayMonth(item.date)}
            {kind ? ` · ${KIND_LABEL[kind]}` : ''}
          </p>
        </div>
        {item.parsed && (
          <span className="figure shrink-0 text-[22px]">{formatINR(item.parsed.amount)}</span>
        )}
      </div>
      {!item.parsed && <p className={`${well} text-[13px] break-words`}>{item.alert.text}</p>}
      {item.parsed && kind && (
        <div className="flex flex-wrap gap-2">
          <Select
            label={kind === 'payment' || kind === 'transfer' ? 'From' : 'Account'}
            value={choice.accountId}
            options={opt(kind === 'payment' || kind === 'transfer' ? cashBank : data.accounts)}
            onChange={(accountId) => set({ accountId })}
          />
          {(kind === 'payment' || kind === 'transfer') && (
            <Select
              label={kind === 'payment' ? 'Card paid' : 'To'}
              value={choice.cardId}
              options={opt(
                kind === 'payment' ? cards : cashBank.filter((a) => a.id !== choice.accountId),
              )}
              onChange={(cardId) => set({ cardId })}
            />
          )}
          {(kind === 'expense' || kind === 'refund') && (
            <Select
              label="Category"
              value={choice.categoryId}
              options={opt(expenseCats)}
              onChange={(categoryId) => set({ categoryId })}
            />
          )}
        </div>
      )}
      {item.replaces.length > 0 && (
        <p className="text-[13px] text-muted">
          Logged before as the wrong kind: adding fixes that entry.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {item.parsed && (
          <button
            type="button"
            className={btn.primary}
            disabled={!ready}
            onClick={() => void add()}
          >
            {item.replaces.length > 0 ? 'Fix it' : 'Add'}
          </button>
        )}
        {item.match && (
          <button
            type="button"
            className={btn.secondary}
            onClick={() => void attempt(() => linkToExisting(item))}
          >
            Already logged
          </button>
        )}
        <button type="button" className={btn.ghost} onClick={() => void skip()}>
          Skip
        </button>
      </div>
    </article>
  )
}

/** money/settings: the inbox link, and which account each bank alert means. */
export function CaptureSettings() {
  const data = useMoneyData()
  const inbox = useCaptureInbox(data)
  const [link, setLink] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!data) return null
  const current = data.settings.captureUrl ?? ''
  const text = link ?? current
  const mapped = data.settings.captureAccounts ?? {}
  const seen = new Set<string>()
  for (const alert of inbox.alerts) {
    const parsed = parseAlert(alert.text, alert.sender)
    if (parsed) seen.add(accountKey(parsed))
  }
  const keys = [...new Set([...Object.keys(mapped), ...seen])].sort()
  const accountName = (id: string) =>
    [...data.accounts, ...data.archived].find((a) => a.id === id)?.name

  const save = async () => {
    setError(null)
    try {
      await setCaptureUrl(text)
      setLink(null)
      if (text.trim()) {
        const n = await refreshCapture(text.trim())
        showToast(`Connected · ${n} alert${n === 1 ? '' : 's'} collected`)
      } else showToast('Bank SMS capture is off')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That link did not work.')
    }
  }

  const describe = (key: string) => {
    const [bank, instrument, last4] = key.split('|')
    return `${bank === '?' ? 'A bank' : bank!.toUpperCase()} ${instrument === 'card' ? 'card' : 'account'}${last4 && last4 !== '?' ? ` ending ${last4}` : ''}`
  }

  return (
    <div className="flex flex-col gap-5 pb-4">
      <PageHeader title="Bank SMS" subtitle="Payments that file themselves" fallback="/money" />
      <p className={`${well} text-[15px] leading-snug`}>
        A Google Apps Script web app on your own Google account collects bank SMS and email alerts;
        Delta reads them from its link. It is free and nothing passes through anyone else.
      </p>
      <Field
        label="Inbox link"
        hint="The Web app URL ending in /exec, with ?token= and your token after it. Leave empty to turn capture off."
      >
        <input
          className={input}
          value={text}
          inputMode="url"
          autoComplete="off"
          placeholder="https://script.google.com/macros/s/…/exec?token=…"
          onChange={(e) => setLink(e.target.value)}
        />
      </Field>
      {text.trim() && captureLinkProblem(text) && link !== null && (
        <p className="text-[13px] text-muted">{captureLinkProblem(text)}</p>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <button type="button" className={btn.primary} onClick={() => void save()}>
        {current && !text.trim() ? 'Turn off' : 'Save and check'}
      </button>

      <section aria-label="Which account each alert means" className={`${card} !pb-1`}>
        <p className="eyebrow pb-1">Which account each alert means</p>
        {keys.length === 0 && (
          <p className="border-t border-line py-3 text-[13px] text-muted">
            Learned as you sort payments. You can set them here once alerts arrive.
          </p>
        )}
        {keys.map((key) => (
          <div key={key} className="flex flex-wrap items-end gap-2 border-t border-line py-2">
            <span className="min-w-[9rem] flex-1 pb-2.5 text-[15px] font-semibold">
              {describe(key)}
            </span>
            <Select
              label="Account"
              value={mapped[key] ?? ''}
              options={data.accounts.map((a) => ({ id: a.id!, name: a.name }))}
              onChange={(id) => void attempt(() => setCaptureAccount(key, id || null))}
            />
            {mapped[key] && !accountName(mapped[key]) && (
              <span className="text-[13px] text-warn">Account gone</span>
            )}
          </div>
        ))}
      </section>
    </div>
  )
}
