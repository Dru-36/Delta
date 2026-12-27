import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CheckIcon } from '../../components/icons'
import { showToast } from '../../components/toast'
import { btn, card, input } from '../../components/ui'
import {
  earlierPayments,
  findTag,
  hasTag,
  inTagDates,
  MAX_TAG_NAME,
  taggedEntries,
  tagProblem,
  tagSummary,
  untaggedCategories,
} from '../../life/features/finance/tags'
import { normalizeLabel } from '../../life/features/finance/labels'
import type { MoneyTag } from '../../life/features/finance/types'
import { useMoneyData, type MoneyData } from '../../life/services/moneyQueries'
import { createTag, deleteTag, setTag, updateTag } from '../../life/services/moneyTags'
import { formatWholeINR, todayISODate } from '../../life/shared/lib/money'
import { DisplayHead } from './DisplayHead'
import { attempt, Field, useBack } from './moneyUi'
import { dayMonth, signedINR } from './moneyView'
import { paymentCount, tagDates, tagPath, tagListPath } from './tagView'
import './sort.css'

/** money/tags/new. */
export function NewTag() {
  const data = useMoneyData()
  return data ? <TagForm data={data} tag={null} /> : null
}

/** money/tag/:tag and what hangs off it, once the tag is found. */
function useTag(): { data: MoneyData; tag: MoneyTag | undefined } | null {
  const { tag } = useParams()
  const data = useMoneyData()
  return data ? { data, tag: findTag(data.settings.moneyTags, tag ?? null) } : null
}

function Gone() {
  const back = useBack('/money/transactions')
  return <DisplayHead eyebrow="Tag" title="That tag is gone" onBack={back} />
}

/** money/tag/:tag/edit. */
export function EditTag() {
  const found = useTag()
  // The form stays while a rename moves the tag out from under the address.
  const [first, setFirst] = useState(found?.tag)
  if (!found) return null
  if (!first && found.tag) setFirst(found.tag)
  const tag = first ?? found.tag
  return tag ? <TagForm data={found.data} tag={tag} /> : <Gone />
}

function TagForm({ data, tag }: { data: MoneyData; tag: MoneyTag | null }) {
  const navigate = useNavigate()
  const leave = useBack('/money/transactions')
  // Editing takes the tag page's place, so a rename never leaves its old address behind.
  const back = () => (tag ? navigate(tagPath(tag.name), { replace: true }) : leave())
  const [name, setName] = useState(tag?.name ?? '')
  const [from, setFrom] = useState(tag?.from ?? '')
  const [to, setTo] = useState(tag?.to ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const clean = normalizeLabel(name)

  const found = useMemo(() => {
    if (!from && !to) return 'Without dates, you tap the tag on each payment.'
    if (!from || !to) return 'Add both days, or neither.'
    if (from > to) return 'The last day is before the first.'
    const untagged = untaggedCategories(data.categories)
    const range = { name: 'x', from, to, createdAt: '' }
    const n = data.transactions.filter((tx) => inTagDates(tx, range, untagged)).length
    if (n === 0) return 'Everyday payments on these days will get the tag by themselves.'
    return `${paymentCount(n)} on these days ${n === 1 ? 'gets' : 'get'} the tag by ${n === 1 ? 'itself' : 'themselves'}.`
  }, [data, from, to])

  const save = async () => {
    if (busy) return
    const next = { name, from: from || undefined, to: to || undefined }
    const problem = tagProblem(next, data.settings.moneyTags, data.categories, tag?.name)
    if (problem) return setError(problem)
    setBusy(true)
    setError(null)
    try {
      if (tag) {
        await updateTag(tag.name, next)
        showToast('Tag saved')
        navigate(tagPath(clean), { replace: true })
      } else {
        await createTag(next)
        navigate(`${tagPath(clean)}/earlier`, { replace: true })
      }
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : 'That did not save.')
    }
  }
  const remove = () =>
    attempt(async () => {
      const undo = await deleteTag(tag!.name)
      showToast('Tag deleted. The payments stay.', undo)
      navigate('/money/transactions', { replace: true })
    })

  return (
    <form
      className="flex flex-col gap-[22px] pb-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <DisplayHead
        eyebrow={tag ? 'Money · Edit tag' : 'Money · New tag'}
        title={tag ? tag.name : 'What’s it for?'}
        onBack={back}
      />
      <section className={`${card} flex flex-col gap-4`}>
        <Field label="Tag">
          <input
            className={input}
            value={name}
            maxLength={MAX_TAG_NAME}
            autoFocus={!tag}
            autoComplete="off"
            placeholder="Portugal"
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(132px,1fr))] gap-3">
          <Field label="First day">
            <input
              type="date"
              className={`${input} min-w-0`}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="Last day">
            <input
              type="date"
              className={`${input} min-w-0`}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
        </div>
        <p role="status" className="text-[13px] text-muted">
          {found} {from && to && from <= to && 'Bills, subscriptions and loans are left out.'}
        </p>
      </section>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <button type="submit" className={`${btn.primary} w-full`} disabled={!clean || busy}>
          {tag ? 'Save tag' : 'Make tag'}
        </button>
        {(from || to) && (
          <button
            type="button"
            className={`${btn.ghost} so-link`}
            onClick={() => {
              setFrom('')
              setTo('')
            }}
          >
            Use it without dates
          </button>
        )}
        {tag && (
          <button type="button" className={btn.danger} onClick={() => void remove()}>
            Delete tag
          </button>
        )}
      </div>
    </form>
  )
}

/** How many earlier payments show before "Show more". */
const PAGE = 20

/** money/tag/:tag/earlier: tick what was paid before the trip. */
export function EarlierPayments() {
  const found = useTag()
  const back = useBack('/money/transactions')
  const [shown, setShown] = useState(PAGE)
  const today = todayISODate()
  if (!found) return null
  const { data, tag } = found
  if (!tag) return <Gone />
  const untagged = untaggedCategories(data.categories)
  const names = new Map(data.categories.map((c) => [c.id, c.name]))
  const list = earlierPayments(data.transactions, tag, data.categories, today)
  const ticked = list.filter((tx) => hasTag(tx, tag, untagged)).length
  return (
    <div className="flex flex-col gap-[22px] pb-4">
      <DisplayHead
        eyebrow={`Tag · ${tag.name}`}
        title={tag.from ? 'Paid for any of it earlier?' : 'Which payments?'}
        sub={list.length > 0 ? 'Trips come first, then the newest.' : undefined}
        onBack={back}
      />
      {list.length === 0 ? (
        <p className="text-[15px] text-muted">
          {tag.from ? 'Nothing was logged before it.' : 'Nothing is logged yet.'}
        </p>
      ) : (
        <section aria-label="Payments" className={`${card} !py-0`}>
          {list.slice(0, shown).map((tx) => {
            const on = hasTag(tx, tag, untagged)
            const category = (tx.categoryId && names.get(tx.categoryId)) || 'No category'
            return (
              <button
                key={tx.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                className="press flex min-h-14 w-full items-center gap-3 border-t border-line py-2.5 text-left first:border-t-0"
                onClick={() => void attempt(() => setTag(tx.id!, tag.name, !on))}
              >
                <span className="so-tick" aria-hidden="true">
                  {on && <CheckIcon className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">
                    {tx.note || category}
                  </span>
                  <span className="block truncate text-[13px] text-muted">
                    {dayMonth(tx.date)} · {category}
                  </span>
                </span>
                <span className="tabular shrink-0 text-[15px] font-semibold">
                  {formatWholeINR(tx.amount)}
                </span>
              </button>
            )
          })}
        </section>
      )}
      <div className="flex flex-col gap-2">
        {list.length > shown && (
          <button
            type="button"
            className={`${btn.ghost} so-link`}
            onClick={() => setShown((s) => s + PAGE)}
          >
            Show more
          </button>
        )}
        <Link
          to={tagListPath(tag.name)}
          replace
          className={`${btn.primary} grid place-items-center`}
        >
          {ticked > 0 ? `Done · ${ticked} added` : 'Done'}
        </Link>
      </div>
    </div>
  )
}

/** money/tag/:tag: what it cost in all, by category, and away against booked. */
export function TagScreen() {
  const found = useTag()
  const back = useBack('/money/transactions')
  const today = todayISODate()
  if (!found) return null
  const { data, tag } = found
  if (!tag) return <Gone />
  const entries = taggedEntries(data.transactions, tag, data.categories)
  const sum = tagSummary(entries, tag, data.categories, today)
  const top = Math.max(1, ...sum.byCategory.map((c) => c.total))
  const dates = tagDates(tag)
  return (
    <div className="flex flex-col gap-[22px] pb-4">
      <DisplayHead
        eyebrow={dates ? `Tag · ${dates}` : 'Tag'}
        title={tag.name}
        onBack={back}
        trailing={
          <Link
            to={`${tagPath(tag.name)}/edit`}
            replace
            className={`${btn.ghost} so-link grid place-items-center`}
          >
            Edit
          </Link>
        }
      />
      <section aria-label="Cost in all" className={`${card} flex flex-col gap-1`}>
        <p className="text-[13px] text-muted">Cost in all</p>
        <p className="figure text-[44px] leading-none">{signedINR(sum.total)}</p>
        <p className="text-[13px] text-muted">{paymentCount(sum.count)}</p>
      </section>
      {sum.days && (
        <dl className={`${card} grid grid-cols-3 gap-3`}>
          {[
            ['While away', sum.days.away],
            ['Other days', sum.days.outside],
            ['A day away', sum.days.perDay],
          ].map(([label, paise]) => (
            <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
              <dt className="text-[13px] text-muted">{label}</dt>
              <dd className="figure text-[22px] leading-tight">{signedINR(paise as number)}</dd>
            </div>
          ))}
        </dl>
      )}
      {sum.byCategory.length > 0 && (
        <section aria-label="By category" className={`${card} flex flex-col gap-3.5`}>
          {sum.byCategory.map((c) => (
            <div key={c.name} className="flex flex-col gap-1.5">
              <p className="flex justify-between gap-3 text-[15px]">
                <span className="min-w-0 truncate">{c.name}</span>
                <span className="tabular shrink-0 font-semibold">{signedINR(c.total)}</span>
              </p>
              <span aria-hidden="true" className="block h-2 overflow-hidden rounded bg-surface-2">
                <span
                  className="block h-full rounded bg-accent"
                  style={{ width: `${Math.max(0, (c.total / top) * 100)}%` }}
                />
              </span>
            </div>
          ))}
        </section>
      )}
      <div className="flex flex-col gap-2">
        {sum.count > 0 && (
          <Link to={tagListPath(tag.name)} className={`${btn.primary} grid place-items-center`}>
            See the {paymentCount(sum.count)}
          </Link>
        )}
        <Link
          to={`${tagPath(tag.name)}/earlier`}
          className={`${btn.ghost} so-link grid place-items-center`}
        >
          {tag.from ? 'Add earlier payments' : 'Add payments'}
        </Link>
      </div>
    </div>
  )
}
