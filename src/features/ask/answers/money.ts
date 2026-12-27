/**
 * Ask: money answers. Totals by category or label (with everyday words resolved by the parser),
 * avoidable spend, why a category went over plan, comparisons, biggest entries, cards, saving
 * towards an amount, and what nights out cost. Spent = expenses minus money back, balance fixes
 * left out (the ledger's spendDelta); money tracked apart is never in a spent figure unless named.
 */
import { formatShortDate } from '../../../life/shared/lib/dates'
import {
  entryLabel,
  isMarkedUnnecessary,
  isUnnecessary,
  merchantKey,
} from '../../../life/features/finance/labels'
import {
  countsOnDailyLine,
  isEarnings,
  planForMonth,
  spendDelta,
} from '../../../life/features/finance/ledger'
import {
  findTag,
  inTagDates,
  taggedEntries,
  tagSummary,
  untaggedCategories,
} from '../../../life/features/finance/tags'
import { nightOutDates as nightOutDatesOf } from '../../../life/features/finance/nightOut'
import type { Category, Transaction } from '../../../life/features/finance/types'
import { parseISODate } from '../../../life/shared/lib/money'
import type { AskData } from '../askData'
import type { Answer, Fact, Intent, Period, Row } from '../askTypes'
import { capPeriod, datesText, eachDay, lastMonth, shiftDate, thisMonth } from '../periods'
import {
  blank,
  count,
  fact,
  fromLine,
  isApart,
  keyOf,
  mean,
  oneDecimal,
  PATTERN,
  plural,
  row,
  rupees,
  THIN,
  toRupees,
  WEAK_DAYS,
} from './common'

type MoneyTotal = Extract<Intent, { kind: 'money_total' }>

const catMap = (data: AskData) =>
  new Map(data.categories.filter((c) => c.id != null).map((c) => [c.id as string, c]))

/** Ids of the named categories (case-insensitive). */
function categoryIds(data: AskData, names: string[] | undefined): Set<string> {
  const wanted = new Set((names ?? []).map(keyOf))
  return new Set(
    data.categories.filter((c) => c.id && wanted.has(keyOf(c.name))).map((c) => c.id as string),
  )
}

/** Day-to-day spend entries in a period: apart categories out unless asked for. */
export function spendEntries(
  data: AskData,
  from: string,
  to: string,
  keep: (tx: Transaction, cat: Category | undefined) => boolean = () => true,
): Transaction[] {
  const cats = catMap(data)
  return data.transactions.filter((tx) => {
    if (tx.date < from || tx.date > to || spendDelta(tx) === 0) return false
    const cat = tx.categoryId ? cats.get(tx.categoryId) : undefined
    return keep(tx, cat)
  })
}

/** Words that mean a label on entries that carry none: labels are optional when logging. */
const LABEL_WORDS: Record<string, string> = {
  fuel: 'petrol fuel diesel hpcl bpcl iocl',
  'cabs & autos': 'cab cabs auto autos taxi uber ola rapido',
  delivery: 'delivery swiggy zomato',
  restaurants: 'restaurant restaurants',
  'cafés & snacks': 'cafe coffee tea chai snack snacks',
  electricity: 'electricity',
  rent: 'rent',
  gym: 'gym',
  grooming: 'salon haircut',
  medicine: 'pharmacy medicals medicine medicines',
  movies: 'movie movies cinema bookmyshow pvr inox',
}

const wordsIn = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** An entry has one of these labels, or no label at all and a name that says it. */
function hasLabel(tx: Transaction, labels: string[], alias: string | undefined): boolean {
  const own = entryLabel(tx)
  if (own) return labels.includes(keyOf(own))
  const said = new Set(labels.flatMap((l) => [l, ...(LABEL_WORDS[l] ?? '').split(' ')]))
  if (alias) said.add(alias)
  return wordsIn(tx.note).some((w) => said.has(w))
}

const sum = (txs: Transaction[]) => txs.reduce((s, tx) => s + spendDelta(tx), 0)

interface NameTotal {
  name: string
  total: number
  count: number
}
function group(txs: Transaction[], nameOf: (tx: Transaction) => string): NameTotal[] {
  const map = new Map<string, NameTotal>()
  for (const tx of txs) {
    const name = nameOf(tx)
    const slot = map.get(name) ?? { name, total: 0, count: 0 }
    slot.total += spendDelta(tx)
    slot.count += 1
    map.set(name, slot)
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
}

/** Spend per day for every date in the period (zero-filled), day-to-day spending only. */
export function spendByDate(data: AskData, period: Period): Map<string, number> {
  const out = new Map(eachDay(period.from, period.to).map((d) => [d, 0]))
  for (const tx of spendEntries(data, period.from, period.to, (_tx, c) => !isApart(c)))
    out.set(tx.date, (out.get(tx.date) ?? 0) + spendDelta(tx))
  return out
}

/** A category's plan for the month a single-month period sits in, or null. */
function overPlan(data: AskData, catId: string, period: Period) {
  if (period.from.slice(0, 7) !== period.to.slice(0, 7)) return null
  const cat = catMap(data).get(catId)
  if (!cat) return null
  const d = parseISODate(period.from)
  const plan = planForMonth(cat, d.getFullYear(), d.getMonth(), data.budgetRows)
  if (!(plan > 0)) return null
  const monthFrom = `${period.from.slice(0, 7)}-01`
  const spent = sum(spendEntries(data, monthFrom, period.to, (tx) => tx.categoryId === catId))
  return { plan, spent, over: spent - plan }
}

export function moneyTotal(intent: MoneyTotal, data: AskData, today: string): Answer {
  const period = capPeriod(intent.period, today)
  const cats = catMap(data)
  const ids = categoryIds(data, intent.categories)
  const labels = (intent.labels ?? []).filter((l) => !isUnnecessary(l)).map(keyOf)
  const avoidable = Boolean(intent.avoidable || intent.labels?.some(isUnnecessary))
  const named = ids.size > 0 || labels.length > 0

  if (intent.flow === 'received') {
    const txs = data.transactions.filter(
      (tx) =>
        tx.date >= period.from &&
        tx.date <= period.to &&
        isEarnings(tx, cats) &&
        (ids.size === 0 || (tx.categoryId != null && ids.has(tx.categoryId))),
    )
    const total = txs.reduce((s, tx) => s + tx.amount, 0)
    const a = blank('money_total', 'money', `Money · earned · ${period.label.toLowerCase()}`, '')
    a.headline = `You earned ${rupees(total)} · ${period.label}`
    a.rows = group(
      txs,
      (tx) => (tx.categoryId && cats.get(tx.categoryId)?.name) || 'No category',
    ).map((g) => row(g.name, rupees(-g.total)))
    a.source = fromLine(txs.length, 'entry', period.from, period.to, 'entries')
    a.facts = fact('Earned', toRupees(total), '₹')
    a.link = { to: '/money', label: 'Open in Money' }
    return a
  }

  const txs = spendEntries(data, period.from, period.to, (tx, cat) => {
    // Categories and labels together mean "this label inside these categories" (Transport › Fuel).
    if (ids.size && !(tx.categoryId != null && ids.has(tx.categoryId))) return false
    if (labels.length && !hasLabel(tx, labels, intent.alias)) return false
    if (!named && isApart(cat)) return false
    if (avoidable && !isMarkedUnnecessary(tx)) return false
    return true
  })
  const total = sum(txs)
  const what = intent.alias
    ? `${intent.alias[0]!.toUpperCase()}${intent.alias.slice(1)}`
    : avoidable && !named
      ? 'Avoidable spend'
      : named
        ? [
            ...(intent.categories ?? []),
            ...(intent.labels ?? []).filter((l) => !isUnnecessary(l)),
          ].join(' + ')
        : 'Spending'
  const a = blank('money_total', 'money', `Money · ${period.label.toLowerCase()}`, '')
  a.headline = `${what}${avoidable && named ? ' (avoidable)' : ''}: ${rupees(total)} · ${period.label}`
  a.link = { to: '/money', label: 'Open in Money' }
  const byCat = group(
    txs,
    (tx) => (tx.categoryId && cats.get(tx.categoryId)?.name) || 'No category',
  )
  const byLabel = group(txs, (tx) => entryLabel(tx) ?? 'No label')
  const rows: Row[] = []
  const facts: Fact[] = [
    ...fact(avoidable && !named ? 'Avoidable total' : 'Total spent', toRupees(total), '₹'),
    ...fact('Entries', txs.length),
  ]

  if (intent.explain && ids.size === 1) {
    const op = overPlan(data, [...ids][0]!, period)
    if (op) {
      a.headline =
        op.over > 0
          ? `${what} is ${rupees(op.over)} over plan this month (${rupees(op.spent)} of ${rupees(op.plan)})`
          : `${what} is within plan: ${rupees(op.spent)} of ${rupees(op.plan)}, ${rupees(-op.over)} left`
      rows.push(row('Plan', rupees(op.plan)), row('Spent', rupees(op.spent)))
      if (op.over > 0) rows.push(row('Over by', rupees(op.over)))
      facts.push(
        ...fact('Plan', toRupees(op.plan), '₹'),
        ...fact('Over plan by', toRupees(Math.max(0, op.over)), '₹'),
      )
    } else a.notes.push('No plan for this category in this month, so there is no over-plan figure.')
    a.tag = `Money · why over · ${period.label.toLowerCase()}`
  }
  if (avoidable) a.tag = `Money · avoidable · ${period.label.toLowerCase()}`
  if (avoidable && !named) {
    const paid = (list: Transaction[]) => list.filter((tx) => tx.kind === 'expense')
    const everyPayment = paid(spendEntries(data, period.from, period.to, (_t, c) => !isApart(c)))
    const small = paid(txs).filter((tx) => tx.amount < SMALL).length
    rows.push(row('Payments', `${paid(txs).length} of ${everyPayment.length}`))
    if (small > 0) rows.push(row(`Under ${rupees(SMALL)}`, String(small)))
    facts.push(
      ...fact('Avoidable payments', paid(txs).length),
      ...fact('All payments', everyPayment.length),
      ...fact(`Avoidable payments under ${rupees(SMALL)}`, small),
    )
  }
  if (byCat.length > 1) {
    rows.push(row('By category', '', { heading: true }))
    for (const g of byCat.slice(0, 8)) {
      rows.push(row(g.name, rupees(g.total), { indent: true }))
      facts.push(...fact(`Category ${g.name}`, toRupees(g.total), '₹'))
    }
  }
  if (
    byLabel.length > 1 ||
    (byLabel.length === 1 && byLabel[0]!.name !== 'No label' && (intent.explain || avoidable))
  ) {
    rows.push(row('By label', '', { heading: true }))
    for (const g of byLabel.slice(0, 8)) {
      rows.push(
        row(g.name, `${rupees(g.total)} · ${count(g.count, 'entry', 'entries')}`, { indent: true }),
      )
      facts.push(...fact(`Label ${g.name}`, toRupees(g.total), '₹'))
    }
  }
  if (avoidable && !named) {
    const all = sum(spendEntries(data, period.from, period.to, (_t, c) => !isApart(c)))
    rows.push(row('All spending', rupees(all)))
    facts.push(...fact('All spending', toRupees(all), '₹'))
  }
  a.rows = rows
  a.facts = facts
  a.source = fromLine(txs.length, 'entry', period.from, period.to, 'entries')
  if (!named) a.notes.push('Loan EMI, Investments and Money lent are tracked apart and left out.')
  return a
}

/** A payment under this is a small one (paise). */
const SMALL = 200_00

/** The entries whose place, note or label has every word asked about. */
function matcher(term: string): (tx: Transaction) => boolean {
  // "burgers" finds "Burger place": a word matches the start of a word in the name.
  const wanted = wordsIn(term).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w))
  return (tx) => {
    const said = wordsIn(`${tx.note} ${entryLabel(tx) ?? ''}`)
    return wanted.length > 0 && wanted.every((w) => said.some((s) => s.startsWith(w)))
  }
}

/** What everything with a tag cost, by category; two or more tags side by side. */
export function moneyTag(
  intent: Extract<Intent, { kind: 'money_tag' }>,
  data: AskData,
  today: string,
): Answer {
  const tags = intent.tags.flatMap((name) => findTag(data.settings?.moneyTags, name) ?? [])
  const a = blank('money_tag', 'money', 'Money · tag', '')
  if (tags.length === 0) {
    a.headline = 'That tag is gone.'
    return a
  }
  const period = intent.period ? capPeriod(intent.period, today) : null
  const ids = categoryIds(data, intent.categories)
  const matches = intent.term ? matcher(intent.term) : () => true
  const all = tags.map((tag) => ({
    tag,
    txs: taggedEntries(data.transactions, tag, data.categories).filter(
      (tx) => !period || (tx.date >= period.from && tx.date <= period.to),
    ),
  }))
  const keep = (tx: Transaction) =>
    (ids.size === 0 || (tx.categoryId != null && ids.has(tx.categoryId))) &&
    matches(tx) &&
    (!intent.avoidable || isMarkedUnnecessary(tx))
  const kept = all.map(({ tag, txs }) => ({ tag, all: txs, txs: txs.filter(keep) }))
  const narrowed = ids.size > 0 || Boolean(intent.term)
  const about = [
    narrowed ? (intent.categories?.join(' + ') ?? intent.term) : null,
    intent.avoidable ? 'avoidable' : null,
  ].filter(Boolean)
  const when = period ? ` · ${period.label}` : ''
  const every = kept.flatMap((k) => k.txs)
  const dates = every.map((tx) => tx.date).sort()

  if (kept.length > 1) {
    a.headline = `${kept.map((k) => `${k.tag.name}: ${rupees(sum(k.txs))}`).join(' · ')}${when}`
    if (about.length) a.rows.push(row('Counting', about.join(', ')))
    kept.forEach((k, i) => {
      a.rows.push(
        row(k.tag.name, `${rupees(sum(k.txs))} · ${count(k.txs.length, 'entry', 'entries')}`),
      )
      a.facts.push(...fact(`Tag ${i + 1} total`, toRupees(sum(k.txs)), '₹'))
    })
  } else {
    const { tag, txs, all: whole } = kept[0]!
    const s = tagSummary(txs, tag, data.categories, today)
    a.headline = `${tag.name}${about.length ? ` (${about.join(', ')})` : ''}: ${rupees(s.total)}${when}`
    a.facts.push(...fact('Total spent', toRupees(s.total), '₹'), ...fact('Entries', s.count))
    if (intent.avoidable) a.rows.push(row('Payments', `${txs.length} of ${whole.length}`))
    if (s.byCategory.length > 1)
      for (const c of s.byCategory) {
        a.rows.push(row(c.name, rupees(c.total)))
        a.facts.push(...fact(`Category ${c.name}`, toRupees(c.total), '₹'))
      }
    if (s.days && !period && !about.length && s.count > 0) {
      a.rows.push(row('A day away', rupees(s.days.perDay)))
      a.facts.push(...fact('Spent per day on the tag’s dates', toRupees(s.days.perDay), '₹'))
    }
    const untagged = untaggedCategories(data.categories)
    if (!about.length && whole.some((tx) => inTagDates(tx, tag, untagged)))
      a.notes.push('House bills, subscriptions and loans in those dates are left out.')
    a.link = { to: `/money/tag/${encodeURIComponent(keyOf(tag.name))}`, label: 'Open the tag' }
  }
  if (every.length === 0) a.notes.push('Nothing with this tag matches yet.')
  a.source =
    every.length > 0
      ? fromLine(every.length, 'entry', dates[0]!, dates[dates.length - 1]!, 'entries')
      : 'From 0 entries'
  return a
}

/** Spend whose place, note or label has the word asked about. */
export function moneySearch(
  intent: Extract<Intent, { kind: 'money_search' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const txs = spendEntries(data, period.from, period.to, matcher(intent.term))
  const what = `${intent.term[0]!.toUpperCase()}${intent.term.slice(1)}`
  const a = blank('money_search', 'money', `Money · search · ${period.label.toLowerCase()}`, '')
  a.link = { to: '/money/transactions', label: 'Open entries' }
  a.source = fromLine(txs.length, 'entry', period.from, period.to, 'entries')
  if (txs.length === 0) {
    a.headline = `No entry says “${intent.term}” · ${period.label}`
    a.notes.push('Ask looks at the place name and the note on each entry.')
    return a
  }
  a.headline = `${what}: ${rupees(sum(txs))} · ${period.label}`
  // Place names are the owner's own text: shown here, never in the facts.
  const places = new Map<string, { name: string; txs: Transaction[] }>()
  for (const tx of [...txs].sort((x, y) => y.date.localeCompare(x.date))) {
    const place = merchantKey(tx.note) || keyOf(tx.note)
    const slot = places.get(place) ?? { name: tx.note.trim() || 'No note', txs: [] }
    slot.txs.push(tx)
    places.set(place, slot)
  }
  a.rows = [...places.values()]
    .sort((x, y) => sum(y.txs) - sum(x.txs))
    .slice(0, 6)
    .map((g) =>
      row(
        g.name,
        `${rupees(sum(g.txs))}${g.txs.length > 1 ? ` · ${count(g.txs.length, 'entry', 'entries')}` : ''}`,
        { local: true },
      ),
    )
  a.notes.push('Found from the place name or your note.')
  a.facts = [...fact('Total spent', toRupees(sum(txs)), '₹'), ...fact('Entries', txs.length)]
  return a
}

/** Day-to-day spending a day on Saturdays and Sundays against the other days. */
export function moneyWeekends(
  intent: Extract<Intent, { kind: 'money_weekends' }>,
  data: AskData,
  today: string,
): Answer {
  const asked = capPeriod(intent.period, today)
  const first = data.transactions.reduce((d, tx) => (tx.date < d ? tx.date : d), today)
  // Days before the first entry are unknown, not free.
  const period = first > asked.from ? { ...asked, from: first } : asked
  const cats = catMap(data)
  const byDate = new Map(eachDay(period.from, period.to).map((d) => [d, 0]))
  const txs = spendEntries(
    data,
    period.from,
    period.to,
    (tx, c) => !isApart(c) && countsOnDailyLine(tx, cats),
  )
  for (const tx of txs) byDate.set(tx.date, (byDate.get(tx.date) ?? 0) + spendDelta(tx))
  const isWeekend = (d: string) => [0, 6].includes(parseISODate(d).getDay())
  const ends = [...byDate].filter(([d]) => isWeekend(d)).map(([, v]) => v)
  const week = [...byDate].filter(([d]) => !isWeekend(d)).map(([, v]) => v)
  const end = mean(ends)
  const mid = mean(week)
  const a = blank('money_weekends', 'money', `Money · weekends · ${asked.label.toLowerCase()}`, '')
  a.link = { to: '/money', label: 'Open in Money' }
  a.source = fromLine(txs.length, 'entry', period.from, period.to, 'entries')
  if (end == null || mid == null || txs.length === 0) {
    a.headline = 'Not enough days yet to compare weekends with weekdays'
    return a
  }
  a.headline = `Weekends cost you ${rupees(end)} a day, weekdays ${rupees(mid)}`
  a.rows = [
    row('A weekend day', rupees(end)),
    row('A weekday', rupees(mid)),
    row('Weekend days', String(ends.length)),
    row('Weekdays', String(week.length)),
  ]
  a.facts = [
    ...fact('Spend a day on weekends', toRupees(end), '₹'),
    ...fact('Spend a day on weekdays', toRupees(mid), '₹'),
    ...fact('Weekend days', ends.length),
    ...fact('Weekdays', week.length),
  ]
  a.notes.push('Bills, subscriptions, loans and investments are left out.')
  if (ends.length < WEAK_DAYS || week.length < WEAK_DAYS) a.notes.push(THIN)
  return a
}

export function moneyCompare(
  intent: Extract<Intent, { kind: 'money_compare' }>,
  data: AskData,
  today: string,
): Answer {
  const totals = intent.periods.map((p) => {
    const period = capPeriod(p, today)
    const one = moneyTotal(
      { kind: 'money_total', period, categories: intent.categories, labels: intent.labels },
      data,
      today,
    )
    const total = one.facts.find((f) => f.label === 'Total spent')?.value ?? 0
    return { period, total, entries: one.facts.find((f) => f.label === 'Entries')?.value ?? 0 }
  }) as [
    { period: Period; total: number; entries: number },
    { period: Period; total: number; entries: number },
  ]
  const [a1, b1] = totals
  const what = [...(intent.categories ?? []), ...(intent.labels ?? [])].join(' + ') || 'Spending'
  const diff = a1.total - b1.total
  const pct = b1.total > 0 ? Math.round((diff / b1.total) * 100) : null
  const a = blank('money_compare', 'money', `Money · compare`, '')
  a.headline =
    diff === 0
      ? `${what}: the same in both periods`
      : `${what} is ${diff > 0 ? 'up' : 'down'} ₹${Math.abs(diff).toLocaleString('en-IN')}${pct != null ? ` (${Math.abs(pct)}%)` : ''} · ${a1.period.label} vs ${b1.period.label}`
  a.rows = [
    row(
      `${a1.period.label} (${datesText(a1.period.from, a1.period.to)})`,
      `₹${a1.total.toLocaleString('en-IN')}`,
    ),
    row(
      `${b1.period.label} (${datesText(b1.period.from, b1.period.to)})`,
      `₹${b1.total.toLocaleString('en-IN')}`,
    ),
  ]
  a.facts = [...fact(a1.period.label, a1.total, '₹'), ...fact(b1.period.label, b1.total, '₹')]
  a.source = `From ${count(a1.entries + b1.entries, 'entry', 'entries')} · ${datesText(a1.period.from, a1.period.to)} and ${datesText(b1.period.from, b1.period.to)}`
  if (a1.period.to === today) a.notes.push(`${a1.period.label} isn't over yet.`)
  a.link = { to: '/money', label: 'Open in Money' }
  return a
}

export function moneyTop(
  intent: Extract<Intent, { kind: 'money_top' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const cats = catMap(data)
  const txs = spendEntries(
    data,
    period.from,
    period.to,
    (tx, c) => tx.kind === 'expense' && !isApart(c),
  )
  const top = [...txs]
    .sort((x, y) => y.amount - x.amount)
    .slice(0, Math.min(10, Math.max(1, intent.limit)))
  const a = blank('money_top', 'money', `Money · biggest · ${period.label.toLowerCase()}`, '')
  a.headline = top.length
    ? `Your biggest ${plural(top.length, 'expense')} ${period.label.toLowerCase()}: ${rupees(top[0]!.amount)} the largest`
    : `No expenses ${period.label.toLowerCase()}`
  const all = sum(spendEntries(data, period.from, period.to, (_t, c) => !isApart(c)))
  const topTotal = top.reduce((s, tx) => s + tx.amount, 0)
  if (intent.share && top.length > 0) {
    const pct = all > 0 ? Math.min(100, Math.round((topTotal / all) * 100)) : null
    a.headline = `${rupees(topTotal)} went on just ${count(top.length, 'payment')} · ${period.label}`
    if (pct != null) a.notes.push(`That is ${pct}% of the ${rupees(all)} spent.`)
  }
  // The note is the owner's own text: shown here, never in the facts.
  a.rows = top.map((tx) =>
    row(
      `${formatShortDate(tx.date)} · ${tx.note.trim() || ((tx.categoryId && cats.get(tx.categoryId)?.name) ?? 'Expense')}`,
      rupees(tx.amount),
      { local: true },
    ),
  )
  a.facts = top.map((tx, i) => ({
    label: `Expense ${i + 1} (${(tx.categoryId && cats.get(tx.categoryId)?.name) || 'No category'})`,
    value: toRupees(tx.amount),
    unit: '₹',
  }))
  if (intent.share)
    a.facts.push(
      ...fact('Those together', toRupees(topTotal), '₹'),
      ...fact('All spending', toRupees(all), '₹'),
    )
  a.source = fromLine(txs.length, 'expense', period.from, period.to)
  a.link = { to: '/money', label: 'Open in Money' }
  return a
}

export function cardsDebt(data: AskData): Answer {
  const cards = data.accounts.filter((acc) => acc.type === 'credit_card' && !acc.archivedAt)
  const owed = cards.reduce((s, c) => s + Math.max(0, c.balance), 0)
  const a = blank('cards_debt', 'money', 'Money · cards', '')
  a.headline = cards.length
    ? `You owe ${rupees(owed)} on ${count(cards.length, 'card')}`
    : 'No cards set up'
  // Card names and balances are the owner's: shown here only.
  a.rows = cards.map((c) =>
    row(
      `${c.name}${c.dueDayOfMonth ? ` · due on the ${c.dueDayOfMonth}${['th', 'st', 'nd', 'rd'][c.dueDayOfMonth % 10 > 3 || [11, 12, 13].includes(c.dueDayOfMonth) ? 0 : c.dueDayOfMonth % 10]}` : ''}`,
      `${rupees(Math.max(0, c.balance))}${c.creditLimit ? ` of ${rupees(c.creditLimit)}` : ''}`,
      { local: true },
    ),
  )
  // Nothing about cards is sent: balances are never shared.
  a.facts = []
  a.source = `From ${count(cards.length, 'card')} and every entry on them`
  a.link = { to: '/money', label: 'Open in Money' }
  return a
}

/** Average earned, spent and saved a month over the last three complete months. */
export function monthlyAverages(data: AskData, today: string) {
  const cats = catMap(data)
  const months: { earned: number; spent: number }[] = []
  let ref = lastMonth(today)
  for (let i = 0; i < 3; i += 1) {
    const { from, to } = ref
    const earned = data.transactions
      .filter((tx) => tx.date >= from && tx.date <= to && isEarnings(tx, cats))
      .reduce((s, tx) => s + tx.amount, 0)
    const spent = sum(spendEntries(data, from, to, (_t, c) => !isApart(c)))
    if (earned || spent) months.push({ earned, spent })
    ref = lastMonth(from)
  }
  const earned = mean(months.map((m) => m.earned)) ?? 0
  const spent = mean(months.map((m) => m.spent)) ?? 0
  return { months: months.length, earned, spent, saved: earned - spent }
}

function monthsUntil(today: string, by: string): number {
  const t = parseISODate(today)
  const b = parseISODate(by)
  return Math.max(1, (b.getFullYear() - t.getFullYear()) * 12 + b.getMonth() - t.getMonth())
}

export function savingsTarget(
  intent: Extract<Intent, { kind: 'savings_target' } | { kind: 'afford' }>,
  data: AskData,
  today: string,
): Answer {
  const avg = monthlyAverages(data, today)
  const a = blank(
    intent.kind,
    'money',
    intent.kind === 'afford' ? 'Money · afford' : 'Money · savings target',
    '',
  )
  a.link = { to: '/money', label: 'Open in Money' }
  a.source = `From your last ${count(avg.months, 'complete month')} of entries`
  a.notes.push(
    'Saved = earned minus spent; Loan EMI, Investments and Money lent left out of spent.',
  )
  const amount = intent.amount
  if (!amount) {
    a.headline = 'How much do you want to save? Ask again with an amount, like "₹50,000 by March".'
    a.facts = []
    return a
  }
  const months = intent.by ? monthsUntil(today, intent.by) : 12
  const need = Math.ceil(amount / months)
  const savedRupees = toRupees(avg.saved)
  a.rows = [
    row('Target', `₹${amount.toLocaleString('en-IN')}`),
    row('Months left', String(months)),
    row('Needed a month', `₹${need.toLocaleString('en-IN')}`),
    row('You save a month (average)', `₹${savedRupees.toLocaleString('en-IN')}`),
    row('You earn a month (average)', rupees(avg.earned)),
    row('You spend a month (average)', rupees(avg.spent)),
  ]
  const gap = need - savedRupees
  if (intent.kind === 'afford')
    a.headline =
      gap <= 0
        ? `At your average you'd have ₹${amount.toLocaleString('en-IN')} in ${count(months, 'month')}`
        : `At your average you'd be ₹${(gap * months).toLocaleString('en-IN')} short in ${count(months, 'month')}`
  else
    a.headline =
      gap <= 0
        ? `Save ₹${need.toLocaleString('en-IN')} a month; you already average ₹${savedRupees.toLocaleString('en-IN')}`
        : `Save ₹${need.toLocaleString('en-IN')} a month: ₹${gap.toLocaleString('en-IN')} more than your average`
  if (!intent.by) a.notes.push('No date given, so this spreads it over 12 months.')
  if (avg.months < 3)
    a.notes.push(`Only ${count(avg.months, 'month')} of history, so the average is thin.`)
  a.facts = [
    ...fact('Target', amount, '₹'),
    ...fact('Months left', months),
    ...fact('Needed a month', need, '₹'),
    ...fact('Average saved a month', savedRupees, '₹'),
    ...fact('Average earned a month', toRupees(avg.earned), '₹'),
    ...fact('Average spent a month', toRupees(avg.spent), '₹'),
  ]
  return a
}

/** Dates in the period with night-out spend (see life/features/finance/nightOut). */
export function nightOutDates(data: AskData, period: Period): Set<string> {
  return nightOutDatesOf(data.transactions, data.categories, period.from, period.to)
}

export function nightsOut(
  intent: Extract<Intent, { kind: 'nights_out' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const spend = spendByDate(data, period)
  const outs = nightOutDates(data, period)
  const byDate = new Map(data.days.map((d) => [d.date, d]))
  const habitName = new Map(data.habits.map((h) => [h.id, h.name]))
  const out: { spend: number; misses: number; date: string }[] = []
  const other: { spend: number; misses: number }[] = []
  for (const date of eachDay(period.from, period.to)) {
    const nextDate = shiftDate(date, 1)
    const next = byDate.get(nextDate)
    if (
      !next ||
      nextDate > today ||
      next.paused ||
      next.unscored ||
      !(next.reviewAt || next.verdict)
    )
      continue
    const misses = (next.misses ?? []).filter((m) => m.kind === 'habit').length
    const entry = { spend: spend.get(date) ?? 0, misses, date }
    if (outs.has(date)) out.push(entry)
    else other.push(entry)
  }
  const avgSpendOut = mean(out.map((d) => d.spend))
  const avgSpendOther = mean(other.map((d) => d.spend))
  const missOut = mean(out.map((d) => d.misses))
  const missOther = mean(other.map((d) => d.misses))
  const after = new Map<string, number>()
  for (const d of out)
    for (const m of byDate.get(shiftDate(d.date, 1))?.misses ?? [])
      if (m.kind === 'habit') {
        const name = habitName.get(m.refId)
        if (name) after.set(name, (after.get(name) ?? 0) + 1)
      }
  const mostMissed = [...after.entries()]
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .slice(0, 3)
  const a = blank(
    'nights_out',
    'cross',
    `Money × habits · nights out · ${period.label.toLowerCase()}`,
    '',
  )
  a.headline =
    out.length === 0
      ? 'No nights out to compare in this period'
      : other.length === 0
        ? `${count(out.length, 'night out', 'nights out')}, no other days to compare with`
        : `Nights out: ${rupees(avgSpendOut ?? 0)} a day vs ${rupees(avgSpendOther ?? 0)} · next-day misses ${oneDecimal(missOut ?? 0)} vs ${oneDecimal(missOther ?? 0)}`
  const f = (v: number | null) =>
    v == null ? 'no days' : `${oneDecimal(v)} ${oneDecimal(v) === '1.0' ? 'miss' : 'misses'}`
  a.rows = [
    row('Nights out', String(out.length)),
    row('Other days', String(other.length)),
    row('Average spend on a night out', avgSpendOut == null ? 'no days' : rupees(avgSpendOut)),
    row('Average spend on other days', avgSpendOther == null ? 'no days' : rupees(avgSpendOther)),
    row('Misses the day after a night out', f(missOut)),
    row('Misses the day after other days', f(missOther)),
  ]
  if (mostMissed.length) {
    a.rows.push(row('Most missed the day after', '', { heading: true }))
    for (const [habit, n] of mostMissed) a.rows.push(row(habit, String(n), { indent: true }))
  }
  a.facts = [
    ...fact('Nights out', out.length),
    ...fact('Other days', other.length),
    ...fact(
      'Average spend on a night out',
      avgSpendOut == null ? null : toRupees(avgSpendOut),
      '₹',
    ),
    ...fact(
      'Average spend on other days',
      avgSpendOther == null ? null : toRupees(avgSpendOther),
      '₹',
    ),
    ...fact('Habit misses the day after a night out', missOut),
    ...fact('Habit misses the day after other days', missOther),
    ...mostMissed.flatMap(([habit, n]) => fact(`Missed the day after: ${habit}`, n)),
  ]
  a.source = `From days with spend in Alcohol or Entertainment against all other days · ${datesText(period.from, period.to)} · ${count(out.length + other.length, 'day')}`
  a.notes.push(
    `${count(out.length, 'night out', 'nights out')} vs ${count(other.length, 'other day')}. Misses are habits missed the day after.`,
  )
  if (out.length < WEAK_DAYS || other.length < WEAK_DAYS) a.notes.push(THIN)
  a.notes.push(PATTERN)
  return a
}

export { thisMonth }
