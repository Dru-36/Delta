import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { showToast } from '../../components/toast'
import { btn, card, input } from '../../components/ui'
import { apartCategories, pickerCategories } from '../../life/features/finance/capture/sorter'
import { UNNECESSARY } from '../../life/features/finance/labels'
import {
  findTag,
  hasTag,
  inTagDates,
  labelsWithTag,
  sortedTags,
  tagKey,
  untaggedCategories,
} from '../../life/features/finance/tags'
import { useMoneyData, type MoneyData } from '../../life/services/moneyQueries'
import { createTag } from '../../life/services/moneyTags'
import { createTransaction, quickEntry } from '../../life/services/moneyTransactions'
import { formatINR, todayISODate } from '../../life/shared/lib/money'
import { DisplayHead } from './DisplayHead'
import { useBack } from './moneyUi'
import { AvoidPill, CategoryChips } from './SortRow'
import { TagPill } from './TagPill'
import { readLine, type FullFormState } from './quickLine'

/** money/add: a payment in one line ("240 lunch cash"), with what Delta understood under it. */
export function QuickAdd() {
  const data = useMoneyData()
  return data ? <Line data={data} /> : null
}

function Line({ data }: { data: MoneyData }) {
  const navigate = useNavigate()
  const back = useBack('/money')
  const [line, setLine] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [avoidable, setAvoidable] = useState(false)
  /** Tags tapped here, on or off, over what the line and the dates say. */
  const [tapped, setTapped] = useState<ReadonlyMap<string, boolean>>(new Map())
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const options = useMemo(() => pickerCategories(data.categories), [data.categories])
  const apart = useMemo(() => apartCategories(data.categories), [data.categories])
  const read = useMemo(() => readLine(line, data, quickEntry), [line, data])

  const categoryId = picked ?? read.categoryId
  const category = data.categories.find((c) => c.id === categoryId)
  const account = data.accounts.find((a) => a.id === read.accountId)
  const untagged = useMemo(() => untaggedCategories(data.categories), [data.categories])
  const today = todayISODate()

  /** Today's payment as far as tags go, and the owner's tags that touch it. */
  const draft = {
    date: today,
    kind: 'expense' as const,
    categoryId: categoryId ?? null,
    labels: [] as string[],
  }
  const known = sortedTags(data.settings.moneyTags).filter(
    (t) =>
      read.tags.includes(t.name) || tapped.has(tagKey(t.name)) || inTagDates(draft, t, untagged),
  )
  let marks: string[] = []
  for (const t of known) {
    const wanted =
      tapped.get(tagKey(t.name)) ?? (read.tags.includes(t.name) || inTagDates(draft, t, untagged))
    marks = labelsWithTag({ ...draft, labels: marks }, t, wanted, untagged)
  }
  const fresh = read.fresh.filter((name) => tapped.get(tagKey(name)) !== false)
  const tap = (name: string, on: boolean) =>
    setTapped((prev) => new Map(prev).set(tagKey(name), on))
  const ready = read.amount !== null && read.amount > 0 && Boolean(account)

  const save = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      for (const name of fresh)
        if (!findTag(data.settings.moneyTags, name)) await createTag({ name })
      await createTransaction({
        date: today,
        amount: read.amount!,
        kind: 'expense',
        accountId: read.accountId!,
        categoryId: categoryId ?? null,
        note: read.note,
        labels: [...(avoidable ? [UNNECESSARY] : []), ...marks, ...fresh.map((name) => `#${name}`)],
      })
    } catch (err) {
      setBusy(false)
      return setError(err instanceof Error ? err.message : 'That did not save.')
    }
    showToast(`Logged ${formatINR(read.amount!)}`)
    navigate('/money')
  }
  const more: FullFormState = {
    line,
    avoidable,
    categoryId: categoryId ?? null,
    marks: [...marks, ...fresh.map((name) => `#${name}`)],
  }

  return (
    <div className="flex flex-col gap-[22px] pb-4">
      <DisplayHead eyebrow="Money · Add" title="What did you spend?" onBack={back} />
      <label className="flex flex-col gap-2">
        <span className="text-[15px] text-muted">One line: amount, what, how you paid</span>
        <input
          className={`${input} !min-h-14 !px-4 !text-[20px]`}
          value={line}
          autoFocus
          autoComplete="off"
          enterKeyHint="done"
          placeholder="240 lunch cash"
          onChange={(e) => setLine(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save()
          }}
        />
      </label>

      <section aria-label="What Delta understood" className={`${card} flex flex-col gap-3.5 !pb-3`}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-[18px] font-semibold">
            {read.note || category?.name || 'No note'}
          </p>
          <p className="figure shrink-0 text-[40px] leading-none">
            {read.amount ? formatINR(read.amount) : '₹–'}
          </p>
        </div>
        <p className="text-[15px] text-muted">
          Today{account ? ` · ${account.name}` : ' · Add an account first'}
        </p>
        <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
          <button
            type="button"
            aria-expanded={open}
            className="min-h-11 min-w-0 truncate text-left text-[15px] font-semibold so-link"
            onClick={() => setOpen((o) => !o)}
          >
            {category?.name ?? 'Pick a category'}
          </button>
          <AvoidPill on={avoidable} name="this payment" onChange={setAvoidable} />
        </div>
        {known.length + read.fresh.length > 0 && (
          <div role="group" aria-label="Tags" className="flex flex-wrap gap-2">
            {known.map((t) => (
              <TagPill
                key={tagKey(t.name)}
                tag={t.name}
                name="this payment"
                on={hasTag({ ...draft, labels: marks }, t, untagged)}
                onChange={(on) => tap(t.name, on)}
              />
            ))}
            {read.fresh.map((name) => (
              <TagPill
                key={tagKey(name)}
                tag={`New tag: ${name}`}
                name="this payment"
                on={fresh.includes(name)}
                onChange={(on) => tap(name, on)}
              />
            ))}
          </div>
        )}
        {open && (
          <CategoryChips
            options={options}
            apart={apart}
            value={categoryId ?? null}
            onPick={(id) => {
              setPicked(id)
              setOpen(false)
            }}
          />
        )}
      </section>

      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <button
          type="button"
          className={`${btn.primary} w-full`}
          disabled={!ready || busy}
          onClick={() => void save()}
        >
          Save
        </button>
        <Link
          to="/money/add/full"
          state={more}
          className="grid min-h-11 place-items-center text-[15px] font-semibold so-link"
        >
          Another day, money in or a transfer
        </Link>
      </div>
    </div>
  )
}
