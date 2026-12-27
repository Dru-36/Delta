import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState } from '../../components/EmptyState'
import { IconTile } from '../../components/Icon'
import { PlusIcon } from '../../components/icons'
import { Stepper } from '../../components/PageHeader'
import { showToast } from '../../components/toast'
import { btn, card } from '../../components/ui'
import {
  canTag,
  findTag,
  hasTag,
  inTagDates,
  sortedTags,
  taggedEntries,
  tagKey,
  tagSummary,
  untaggedCategories,
} from '../../life/features/finance/tags'
import type { MoneyTag, Transaction } from '../../life/features/finance/types'
import { useMoneyData, type MoneyData } from '../../life/services/moneyQueries'
import { setTag } from '../../life/services/moneyTags'
import { setAvoidable } from '../../life/services/moneyTransactions'
import { formatShortDate } from '../../life/shared/lib/dates'
import { monthLabel, todayISODate } from '../../life/shared/lib/money'
import { useCopy } from '../../themes/look'
import { MoneyTabs } from './MoneyTabs'
import { attempt } from './moneyUi'
import { AvoidPill } from './SortRow'
import { TagPill } from './TagPill'
import { entriesByDate, signedINR } from './moneyView'
import { paymentCount, tagPath } from './tagView'

const tone = { out: 'text-fg', in: 'text-[var(--pr)]', move: 'text-muted' } as const

/** Tags offered as filters before "All tags". */
const TAGS_SHOWN = 4

/** money/transactions: a month's entries by day, newest first; ?tag= shows everything with one tag. */
export function TransactionsScreen() {
  const empty = useCopy().empty.entries
  const data = useMoneyData()
  const today = todayISODate()
  const [params] = useSearchParams()
  const [y0, m0] = today.split('-').map(Number) as [number, number]
  const [shift, setShift] = useState(0)
  const at = new Date(y0, m0 - 1 + shift, 1)
  const prefix = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`
  if (!data) return null
  const tag = findTag(data.settings.moneyTags, params.get('tag'))
  const tagged = tag ? taggedEntries(data.transactions, tag, data.categories) : []
  const groups = tag
    ? entriesByDate({ ...data, transactions: tagged }, '', today)
    : entriesByDate(data, prefix, today)
  return (
    <div className="flex flex-col gap-[14px]">
      <MoneyTabs
        active="entries"
        title="Entries"
        trailing={
          groups.length > 0 ? (
            <Link to="/money/add" aria-label="Add entry" className={btn.icon}>
              <PlusIcon />
            </Link>
          ) : undefined
        }
      />
      {data.transactions.length > 0 && <TagFilter data={data} tag={tag} />}
      {tag ? (
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="figure text-[40px] leading-none">
              {signedINR(tagSummary(tagged, tag, data.categories, today).total)}
            </p>
            <p className="pt-1 text-[13px] text-muted">
              {tag.name} · {paymentCount(tagged.length)}
            </p>
          </div>
          <Link
            to={tagPath(tag.name)}
            className="grid min-h-11 shrink-0 place-items-center text-[15px] font-semibold so-link"
          >
            By category
          </Link>
        </div>
      ) : (
        <div className="flex justify-center">
          <Stepper
            label={monthLabel(at.getFullYear(), at.getMonth())}
            onPrev={() => setShift((s) => s - 1)}
            onNext={() => setShift((s) => s + 1)}
            canNext={shift < 0}
            prevLabel="Previous month"
            nextLabel="Next month"
            groupLabel="Month"
          />
        </div>
      )}
      {groups.length === 0 &&
        (tag ? (
          <section className={`${card} flex flex-col items-start gap-3`}>
            <p className="text-[15px] text-muted">
              {tag.from && tag.from > today
                ? 'Payments get this tag by themselves once the first day comes.'
                : 'Nothing has this tag yet.'}
            </p>
            <Link
              to={`${tagPath(tag.name)}/earlier`}
              className={`${btn.secondary} grid place-items-center`}
            >
              Add payments
            </Link>
          </section>
        ) : (
          <EmptyState
            art="receipt"
            title={empty.title}
            line={empty.line}
            action={{ label: empty.action, to: '/money/add' }}
          />
        ))}
      <Entries groups={groups} data={data} tag={tag} today={today} />
    </div>
  )
}

/** Everything | the newest tags | New tag. */
function TagFilter({ data, tag }: { data: MoneyData; tag: MoneyTag | undefined }) {
  const [open, setOpen] = useState(false)
  const all = sortedTags(data.settings.moneyTags)
  const first = all.slice(0, TAGS_SHOWN)
  const shown = open || all.length <= TAGS_SHOWN + 1 ? all : first
  // The one being looked at is always there.
  const tags = tag && !shown.includes(tag) ? [...shown, tag] : shown
  const chip = (on: boolean) =>
    `rv-chip so-chip grid min-w-0 max-w-full place-items-center ${on ? 'is-on' : ''}`
  return (
    <nav aria-label="Filter by tag" className="flex flex-wrap gap-2">
      {all.length > 0 && (
        <Link
          to="/money/transactions"
          replace
          className={chip(!tag)}
          aria-current={tag ? undefined : 'true'}
        >
          Everything
        </Link>
      )}
      {tags.map((t) => (
        <Link
          key={tagKey(t.name)}
          to={`?tag=${encodeURIComponent(tagKey(t.name))}`}
          replace
          className={chip(t === tag)}
          aria-current={t === tag ? 'true' : undefined}
        >
          <span className="max-w-full truncate">{t.name}</span>
        </Link>
      ))}
      {tags.length < all.length && (
        <button type="button" className="rv-chip so-chip" onClick={() => setOpen(true)}>
          All tags
        </button>
      )}
      <Link to="/money/tags/new" className="rv-chip so-chip so-apart grid place-items-center">
        New tag
      </Link>
    </nav>
  )
}

function Entries({
  groups,
  data,
  tag,
  today,
}: {
  groups: ReturnType<typeof entriesByDate>
  data: MoneyData
  tag: MoneyTag | undefined
  today: string
}) {
  const byId = new Map(data.transactions.map((tx) => [tx.id, tx]))
  const untagged = untaggedCategories(data.categories)
  const tags = sortedTags(data.settings.moneyTags)
  /** The tag being looked at; otherwise those it has, or would have by its date. */
  const tagsOn = (tx: Transaction | undefined): MoneyTag[] => {
    if (!tx || !canTag(tx)) return []
    if (tag) return [tag]
    return tags.filter((t) => hasTag(tx, t, untagged) || inTagDates(tx, t, untagged))
  }
  const flip = async (id: string, t: MoneyTag, on: boolean) => {
    if (!(await attempt(() => setTag(id, t.name, on)))) return
    // Off while filtering: the row leaves the list, so offer it back.
    if (!on && tag) showToast(`Taken off ${t.name}`, () => setTag(id, t.name, true))
  }
  const withYear = tag !== undefined
  return groups.map((g) => {
    const day = g.date === today ? 'Today' : formatShortDate(g.date)
    const year =
      withYear && g.date.slice(0, 4) !== today.slice(0, 4) ? ` ${g.date.slice(0, 4)}` : ''
    return (
      <section key={g.date} aria-label={formatShortDate(g.date)} className={`${card} !py-0`}>
        <p className="eyebrow py-2.5">
          {day}
          {year}
        </p>
        {g.rows.map((t) => {
          const on = tagsOn(byId.get(t.id))
          const avoid = t.avoidable !== null && (
            <AvoidPill
              small
              on={t.avoidable}
              name={t.what}
              onChange={(next) => void attempt(() => setAvoidable(t.id, next))}
            />
          )
          return (
            <div key={t.id} className="border-t border-line">
              <div className="flex items-center gap-3">
                <Link
                  to={`/money/transactions/${t.id}`}
                  className="press flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2"
                >
                  <IconTile name={t.icon} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{t.what}</span>
                    <span className="block truncate text-[13px] text-muted">{t.sub}</span>
                  </span>
                </Link>
                <span className="flex shrink-0 flex-col items-end gap-1.5 py-2.5">
                  <span className={`tabular text-[15px] font-semibold ${tone[t.tone]}`}>
                    {t.amount}
                  </span>
                  {on.length === 0 && avoid}
                </span>
              </div>
              {on.length > 0 && (
                <div className="flex flex-wrap justify-end gap-2 pb-3">
                  {on.map((one) => (
                    <TagPill
                      key={tagKey(one.name)}
                      small
                      tag={one.name}
                      name={t.what}
                      on={hasTag(byId.get(t.id)!, one, untagged)}
                      onChange={(next) => void flip(t.id, one, next)}
                    />
                  ))}
                  {avoid}
                </div>
              )}
            </div>
          )
        })}
      </section>
    )
  })
}
