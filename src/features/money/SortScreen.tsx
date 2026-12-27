import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { showToast } from '../../components/toast'
import { btn, card, well } from '../../components/ui'
import type { InboxItem } from '../../life/features/finance/capture/inbox'
import {
  apartCategories,
  pickerCategories,
  sortPayment,
} from '../../life/features/finance/capture/sorter'
import { isMarkedUnnecessary } from '../../life/features/finance/labels'
import type { Category, Transaction } from '../../life/features/finance/types'
import {
  addFromInbox,
  linkToExisting,
  markWaitingAvoidable,
  skipAlert,
  unskipAlert,
  waitingAvoidable,
} from '../../life/services/moneyCapture'
import { useCaptureInbox, useMoneyData, type MoneyData } from '../../life/services/moneyQueries'
import { setAvoidable, setEntryCategory } from '../../life/services/moneyTransactions'
import { todayISODate } from '../../life/shared/lib/money'
import { DisplayHead } from './DisplayHead'
import { InboxRow, Select } from './InboxScreen'
import { dayMonth } from './moneyView'
import { attempt, useBack } from './moneyUi'
import { SortRow } from './SortRow'
import { sortLists, sortSubLine, sortTitle } from './sortView'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const head = 'text-[13px] font-semibold text-muted pb-2.5'

interface Choices {
  options: Category[]
  apart: Category[]
  byId: Map<string, Category>
}

/** A payment the bank reported that Delta could not file by itself. */
function AskingRow({
  item,
  data,
  choices,
  today,
  onFiled,
}: {
  item: InboxItem
  data: MoneyData
  choices: Choices
  today: string
  onFiled: (id: string) => void
}) {
  const [avoidable, setAvoid] = useState(() => waitingAvoidable().has(item.alert.id))
  const [accountId, setAccountId] = useState(item.accountId ?? '')
  /** Picked before the account was: filed as soon as there is one. */
  const [waiting, setWaiting] = useState<string | null>(null)

  const file = (categoryId: string, account: string) =>
    attempt(async () => {
      const id = await addFromInbox(item, {
        accountId: account,
        categoryId,
        note: item.note,
        amount: item.parsed!.amount,
        kind: 'expense',
        date: item.date,
      })
      onFiled(id)
    })
  const skip = async () => {
    if (await attempt(() => skipAlert(item))) showToast('Skipped', () => unskipAlert(item))
  }
  const day = item.date === today ? null : dayMonth(item.date)
  const odd = item.match
    ? `Looks like one you logged${item.match.note ? `: ${item.match.note}` : ''}`
    : item.repeat
      ? 'Same amount as one minutes earlier'
      : waiting
        ? 'Now pick the account'
        : null

  return (
    <SortRow
      name={item.note || 'Bank payment'}
      amount={item.parsed!.amount}
      hint={[day, odd].filter(Boolean).join(' · ') || undefined}
      extra={
        <>
          {(item.match || item.repeat) && (
            <button
              type="button"
              className={`${btn.secondary} self-start`}
              onClick={() => void (item.match ? attempt(() => linkToExisting(item)) : skip())}
            >
              {item.match ? 'Already logged' : 'Skip this one'}
            </button>
          )}
          {!item.accountSure && (
            <Select
              label="Paid from"
              value={accountId}
              options={data.accounts.map((a) => ({ id: a.id!, name: a.name }))}
              onChange={(id) => {
                setAccountId(id)
                if (id && waiting) void file(waiting, id)
              }}
            />
          )}
        </>
      }
      category={null}
      likely={item.likely.flatMap((id) => choices.byId.get(id) ?? [])}
      options={choices.options}
      apart={choices.apart}
      avoidable={avoidable}
      onAvoidable={(on) => {
        setAvoid(on)
        markWaitingAvoidable(item.alert.id, on)
      }}
      onPick={(id) => (accountId ? void file(id, accountId) : setWaiting(id))}
      more={
        !item.repeat && (
          <button
            type="button"
            className={`${btn.ghost} so-link self-start !px-0`}
            onClick={() => void skip()}
          >
            Skip, it isn’t spending
          </button>
        )
      }
    />
  )
}

/** A logged payment, with or without a category. */
function EntryRow({
  tx,
  data,
  choices,
  today,
  remembered = false,
  onFiled,
}: {
  tx: Transaction
  data: MoneyData
  choices: Choices
  today: string
  remembered?: boolean
  onFiled?: (id: string) => void
}) {
  const id = tx.id!
  const category = tx.categoryId ? (choices.byId.get(tx.categoryId) ?? null) : null
  const likely = category
    ? []
    : sortPayment(tx.note, tx.amount, data.transactions, data.categories).likely.flatMap(
        (one) => choices.byId.get(one) ?? [],
      )
  return (
    <SortRow
      name={tx.note || category?.name || 'Payment'}
      amount={tx.amount}
      hint={!category && tx.date !== today ? dayMonth(tx.date) : undefined}
      category={category}
      remembered={remembered}
      likely={likely}
      options={choices.options}
      apart={choices.apart}
      avoidable={isMarkedUnnecessary(tx)}
      onAvoidable={(on) => void attempt(() => setAvoidable(id, on))}
      onPick={(categoryId) =>
        void attempt(async () => {
          await setEntryCategory(id, categoryId)
          onFiled?.(id)
        })
      }
      more={
        <Link
          to={`/money/transactions/${id}`}
          className="grid min-h-11 place-items-center self-start text-[15px] font-semibold so-link"
        >
          Edit the rest
        </Link>
      }
    />
  )
}

/**
 * money/inbox: payments to sort, then the day's payments Delta filed by itself, each with its
 * category to change and Avoidable to tap. The evening review opens it with ?review=<date>.
 */
export function SortScreen() {
  const [params] = useSearchParams()
  const asked = params.get('review')
  const review = asked && ISO.test(asked) ? asked : null
  const today = todayISODate()
  const date = review ?? today
  const data = useMoneyData()
  const inbox = useCaptureInbox(data)
  const back = useBack(review ? '/review' : '/money')
  const title = useRef<HTMLHeadingElement>(null)
  /** Filed on this screen by a pick: shown as remembered. */
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())

  const lists = useMemo(
    () => (data ? sortLists(inbox.items, data.transactions, date, today) : null),
    [data, inbox.items, date, today],
  )
  const choices = useMemo<Choices | null>(
    () =>
      data
        ? {
            options: pickerCategories(data.categories),
            apart: apartCategories(data.categories),
            byId: new Map(data.categories.map((c) => [c.id!, c])),
          }
        : null,
    [data],
  )
  if (!data || !lists || !choices) return null

  const onFiled = (id: string) => {
    setPicked((p) => new Set(p).add(id))
    // The row just left the list, so a keyboard or screen reader carries on from the count.
    title.current?.focus({ preventScroll: true })
  }
  const checking = inbox.enabled && inbox.status === 'loading' && inbox.fetchedAt === 0
  const nothing = lists.left === 0 && lists.payments === 0
  const rows = { choices, today, data }

  return (
    <div className="flex flex-col gap-[22px] pb-4">
      <DisplayHead
        eyebrow={review ? 'Evening review · Money' : 'Money · Sort'}
        title={checking && lists.left === 0 ? 'Checking your bank' : sortTitle(lists.left)}
        sub={sortSubLine(lists, date === today ? 'today' : `on ${dayMonth(date)}`)}
        titleRef={title}
        onBack={back}
        trailing={
          inbox.enabled && (
            <button
              type="button"
              className={`${btn.ghost} so-link`}
              disabled={inbox.status === 'loading'}
              onClick={inbox.refresh}
            >
              {inbox.status === 'loading' ? 'Checking…' : 'Check now'}
            </button>
          )
        }
      />

      {inbox.error && (
        <p role="alert" className={`${well} text-[13px] text-danger`}>
          {inbox.error}
        </p>
      )}
      {!inbox.enabled && (
        <section className={`${card} flex flex-col items-start gap-3`}>
          <p className="text-[15px] text-muted">
            Connect your own free Apps Script inbox and bank SMS file themselves here.
          </p>
          <Link to="/money/settings" className={`${btn.primary} grid place-items-center`}>
            Set it up
          </Link>
        </section>
      )}

      {lists.asking.length + lists.loose.length > 0 && (
        <section aria-label="Needs you">
          <h2 className={head}>Needs you</h2>
          <ul className="rv-list">
            {lists.asking.map((item) => (
              <AskingRow key={item.alert.id} item={item} onFiled={onFiled} {...rows} />
            ))}
            {lists.loose.map((tx) => (
              <EntryRow key={tx.id} tx={tx} onFiled={onFiled} {...rows} />
            ))}
          </ul>
        </section>
      )}

      {lists.other.length > 0 && (
        <section aria-label="Also from your bank" className="flex flex-col gap-2.5">
          <h2 className={`${head} !pb-0`}>Also from your bank</h2>
          {lists.other.map((item) => (
            <InboxRow key={item.alert.id} item={item} data={data} />
          ))}
        </section>
      )}

      {lists.filed.length > 0 && (
        <section aria-label="Filed for you">
          <h2 className={head}>Filed for you</h2>
          <ul className="rv-list">
            {lists.filed.map((tx) => (
              <EntryRow key={tx.id} tx={tx} remembered={picked.has(tx.id!)} {...rows} />
            ))}
          </ul>
        </section>
      )}

      {lists.added.length > 0 && (
        <section aria-label="Added by you">
          <h2 className={head}>Added by you</h2>
          <ul className="rv-list">
            {lists.added.map((tx) => (
              <EntryRow key={tx.id} tx={tx} remembered={picked.has(tx.id!)} {...rows} />
            ))}
          </ul>
        </section>
      )}

      <button
        type="button"
        className={`${btn.primary} w-full`}
        onClick={() => {
          if (!nothing) showToast('Saved')
          back()
        }}
      >
        {lists.left > 0 ? `Leave ${lists.left} for later` : nothing ? 'Done' : 'Looks right'}
      </button>
    </div>
  )
}
