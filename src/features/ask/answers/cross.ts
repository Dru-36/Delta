/**
 * Ask: across areas. A day comparison (split the days one way, average one measure on each side,
 * with sample sizes and "a pattern, not proof") and the week or month review that covers habits,
 * money, training, health and food in one card.
 */
import { REASON_LABEL, bucketBreakdown } from '../../../life/data/missBuckets'
import { isMarkedUnnecessary } from '../../../life/features/finance/labels'
import { planForMonth, spendDelta } from '../../../life/features/finance/ledger'
import type { AskData } from '../askData'
import type { Answer, DayMetric, DaySplit, Fact, Intent, Period } from '../askTypes'
import { capPeriod, datesText, eachDay, shiftDate } from '../periods'
import { eatenByDate, inPeriod, trainedDates } from './areas'
import {
  blank,
  count,
  fact,
  hoursMin,
  isApart,
  mean,
  oneDecimal,
  PATTERN,
  row,
  rupees,
  THIN,
  toRupees,
  WEAK_DAYS,
} from './common'
import { dayVerdicts, findHabit, habitDays, habitDoneDates, habitDueDates } from './habits'
import { nightOutDates, spendByDate, spendEntries } from './money'

/** Seven hours asleep or more counts as a good night. */
export const GOOD_SLEEP_MIN = 7 * 60

const METRIC_LABEL: Record<DayMetric, string> = {
  spend: 'Spend a day',
  sleep: 'Sleep that night',
  steps: 'Steps a day',
  kcal: 'Calories eaten a day',
  won: 'Days won',
  misses: 'Habits missed a day',
}

function splitNames(split: DaySplit, habit?: string): [string, string] {
  switch (split) {
    case 'trained':
      return ['Days you trained', "Days you didn't"]
    case 'habit':
      return [`Days you did ${habit}`, `Days you didn't`]
    case 'won':
      return ['Won days', 'Lost days']
    case 'slept_well':
      return ['After 7 h sleep or more', 'After less than 7 h']
    case 'night_out':
      return ['Nights out', 'Other days']
  }
}

function formatMetric(metric: DayMetric, v: number): string {
  switch (metric) {
    case 'spend':
      return rupees(v)
    case 'sleep':
      return hoursMin(v)
    case 'steps':
      return Math.round(v).toLocaleString('en-GB')
    case 'kcal':
      return `${Math.round(v).toLocaleString('en-GB')} kcal`
    case 'won':
      return `${Math.round(v * 100)}%`
    case 'misses':
      return oneDecimal(v)
  }
}

/** The measure on one date, or null when that date has none. */
function metricOn(metric: DayMetric, data: AskData, period: Period) {
  const spend = metric === 'spend' ? spendByDate(data, period) : null
  const asleep = new Map(data.health.map((h) => [h.date, h.sleep_minutes_asleep]))
  const steps = new Map(data.health.map((h) => [h.date, h.steps]))
  const eaten = metric === 'kcal' ? eatenByDate(data) : null
  const dayRows = new Map(data.days.map((d) => [d.date, d]))
  return (date: string): number | null => {
    switch (metric) {
      case 'spend':
        return spend!.get(date) ?? 0
      case 'sleep': {
        // The night that follows the day ends on the next morning.
        const m = asleep.get(shiftDate(date, 1))
        return m != null && m > 0 ? m : null
      }
      case 'steps':
        return steps.get(date) ?? null
      case 'kcal':
        return eaten!.get(date)?.kcal ?? null
      case 'won': {
        const v = dayRows.get(date)?.verdict
        return v === 'won' ? 1 : v === 'lost' ? 0 : null
      }
      case 'misses': {
        const d = dayRows.get(date)
        if (!d || d.paused || d.unscored || !(d.reviewAt || d.verdict)) return null
        return (d.misses ?? []).filter((m) => m.kind === 'habit').length
      }
    }
  }
}

/** Which side of the split a date falls on: true, false, or null when it doesn't count. */
function sideOf(split: DaySplit, data: AskData, period: Period, habitName?: string) {
  const trained = trainedDates(data)
  const rest = new Set(data.restDays)
  const habit = findHabit(data, habitName)
  const done = habit ? habitDoneDates(data, habit) : null
  const due = habit ? habitDueDates(data, habit, period) : null
  const verdict = new Map(data.days.map((d) => [d.date, d.verdict]))
  const asleep = new Map(data.health.map((h) => [h.date, h.sleep_minutes_asleep]))
  const outs = split === 'night_out' ? nightOutDates(data, period) : null
  return (date: string): boolean | null => {
    switch (split) {
      case 'trained':
        if (trained.has(date)) return true
        return rest.has(date) ? null : false
      case 'habit':
        if (!habit) return null
        if (done!.has(date)) return true
        return due!.has(date) ? false : null
      case 'won': {
        const v = verdict.get(date)
        return v === 'won' ? true : v === 'lost' ? false : null
      }
      case 'slept_well': {
        const m = asleep.get(date)
        return m != null && m > 0 ? m >= GOOD_SLEEP_MIN : null
      }
      case 'night_out':
        return outs!.has(date)
    }
  }
}

export function compareDays(
  intent: Extract<Intent, { kind: 'compare_days' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  if (intent.split === 'habit' && !findHabit(data, intent.habit))
    return blank('unknown', 'unknown', 'Ask', 'I could not find that habit.')
  const habitName = findHabit(data, intent.habit)?.name
  // Today isn't over, so it is left out.
  const dates = eachDay(period.from, period.to).filter((d) => d < today)
  const measure = metricOn(intent.metric, data, period)
  const side = sideOf(intent.split, data, period, habitName)
  const yes: number[] = []
  const no: number[] = []
  for (const d of dates) {
    const s = side(d)
    const v = measure(d)
    if (s == null || v == null) continue
    ;(s ? yes : no).push(v)
  }
  const [yesName, noName] = splitNames(intent.split, habitName)
  const avgYes = mean(yes)
  const avgNo = mean(no)
  const label = METRIC_LABEL[intent.metric]
  const a = blank(
    'compare_days',
    'cross',
    `${label} · ${yesName.toLowerCase()} vs not · ${period.label.toLowerCase()}`,
    '',
  )
  if (avgYes == null || avgNo == null) {
    a.headline = `Not enough days on both sides to compare (${yes.length} vs ${no.length})`
  } else {
    const diff = avgYes - avgNo
    const rel = avgNo !== 0 ? Math.abs(diff / avgNo) : Math.abs(diff) > 0 ? 1 : 0
    const word = rel < 0.05 ? 'about the same' : diff > 0 ? 'higher' : 'lower'
    a.headline =
      word === 'about the same'
        ? `${label}: about the same either way (${formatMetric(intent.metric, avgYes)} vs ${formatMetric(intent.metric, avgNo)})`
        : `${label} is ${word} on ${yesName.toLowerCase()}: ${formatMetric(intent.metric, avgYes)} vs ${formatMetric(intent.metric, avgNo)}`
  }
  a.rows = [
    row(
      yesName,
      avgYes == null
        ? 'no days'
        : `${formatMetric(intent.metric, avgYes)} · ${count(yes.length, 'day')}`,
    ),
    row(
      noName,
      avgNo == null
        ? 'no days'
        : `${formatMetric(intent.metric, avgNo)} · ${count(no.length, 'day')}`,
    ),
  ]
  const unit = {
    spend: '₹',
    sleep: 'min',
    steps: 'steps',
    kcal: 'kcal',
    won: 'share',
    misses: 'misses',
  }[intent.metric]
  const toFact = (v: number | null) =>
    v == null
      ? null
      : intent.metric === 'spend'
        ? toRupees(v)
        : intent.metric === 'won'
          ? Math.round(v * 100)
          : v
  a.facts = [
    ...fact(`${yesName}: days`, yes.length),
    ...fact(`${noName}: days`, no.length),
    ...fact(
      `${yesName}: ${label.toLowerCase()}`,
      toFact(avgYes),
      intent.metric === 'won' ? '%' : unit,
    ),
    ...fact(
      `${noName}: ${label.toLowerCase()}`,
      toFact(avgNo),
      intent.metric === 'won' ? '%' : unit,
    ),
  ]
  a.source = `From ${count(yes.length + no.length, 'day')} · ${datesText(period.from, period.to)}`
  a.notes.push(`${count(yes.length, 'day')} against ${count(no.length, 'day')}.`)
  if (intent.split === 'trained') a.notes.push('Planned rest days are left out.')
  if (intent.metric === 'spend')
    a.notes.push('Day-to-day spending only: Loan EMI, Investments and Money lent left out.')
  if (yes.length < WEAK_DAYS || no.length < WEAK_DAYS) a.notes.push(THIN)
  a.notes.push(PATTERN)
  return a
}

export function review(
  intent: Extract<Intent, { kind: 'review' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const v = dayVerdicts(data, period)
  const misses = inPeriod(data.days, period)
    .flatMap((d) => d.misses ?? [])
    .filter((m) => m.kind === 'habit')
  const bd = bucketBreakdown(misses)
  const top = bd.topReasons[0]
  const mostMissed = data.habits
    .filter((h) => h.id && !h.archivedAt)
    .map((h) => {
      const c = habitDays(data, new Set([h.id!]), period)
      return { name: h.name, missed: c.due - c.done, due: c.due }
    })
    .filter((r) => r.missed > 0)
    .sort((x, y) => y.missed - x.missed || x.name.localeCompare(y.name))
    .slice(0, 3)

  const cats = new Map(data.categories.filter((c) => c.id).map((c) => [c.id!, c]))
  const spend = spendEntries(data, period.from, period.to, (_t, c) => !isApart(c))
  const spent = spend.reduce((s, tx) => s + spendDelta(tx), 0)
  const byCat = new Map<string, number>()
  for (const tx of spend) {
    const name = (tx.categoryId && cats.get(tx.categoryId)?.name) || 'No category'
    byCat.set(name, (byCat.get(name) ?? 0) + spendDelta(tx))
  }
  const topCats = [...byCat.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3)
  const avoidable = spend.filter(isMarkedUnnecessary).reduce((s, tx) => s + spendDelta(tx), 0)
  const [year, month] = period.to.split('-').map(Number) as [number, number]
  const monthFrom = `${period.to.slice(0, 7)}-01`
  const over = data.categories
    .filter((c) => c.id && c.kind !== 'income' && !isApart(c))
    .map((c) => {
      const plan = planForMonth(c, year, month - 1, data.budgetRows)
      const s = spendEntries(data, monthFrom, period.to, (tx) => tx.categoryId === c.id).reduce(
        (t, tx) => t + spendDelta(tx),
        0,
      )
      return { name: c.name, by: plan > 0 ? s - plan : 0 }
    })
    .filter((o) => o.by > 0)
    .sort((x, y) => y.by - x.by)
    .slice(0, 3)

  const sessions = inPeriod(data.sessions, period)
  const volume = sessions.reduce((s, x) => s + x.volume, 0)
  const prs = sessions.reduce((s, x) => s + x.prs, 0)
  const hd = inPeriod(data.health, period)
  const sleep = mean(
    hd.map((h) => h.sleep_minutes_asleep).filter((m): m is number => m != null && m > 0),
  )
  const steps = mean(hd.map((h) => h.steps).filter((s): s is number => s != null))
  const eaten = [...eatenByDate(data).entries()].filter(
    ([d]) => d >= period.from && d <= period.to && d < today,
  )
  const kcal = mean(eaten.map(([, e]) => e.kcal))
  const protein = mean(eaten.map(([, e]) => e.protein))

  const a = blank('review', 'review', `Review · ${period.label.toLowerCase()}`, '')
  a.headline = `Won ${v.won}, lost ${v.lost} · ${rupees(spent)} spent · ${count(sessions.length, 'workout')} · ${period.label}`
  a.rows = [
    row('Habits and days', '', { heading: true }),
    row('Won · lost · open', `${v.won} · ${v.lost} · ${v.open}`, { indent: true }),
    ...(top
      ? [row('Top miss reason', `${REASON_LABEL[top.reason]} (${top.count})`, { indent: true })]
      : []),
    ...mostMissed.map((m) => row(`Missed: ${m.name}`, `${m.missed} of ${m.due}`, { indent: true })),
    row('Money', '', { heading: true }),
    row('Spent', rupees(spent), { indent: true }),
    ...topCats.map(([name, total]) => row(name, rupees(total), { indent: true })),
    row('Avoidable', rupees(avoidable), { indent: true }),
    ...over.map((o) => row(`Over plan: ${o.name}`, rupees(o.by), { indent: true })),
    row('Training', '', { heading: true }),
    row('Workouts', String(sessions.length), { indent: true }),
    row('Volume', `${Math.round(volume).toLocaleString('en-GB')} kg`, { indent: true }),
    row('Records broken', String(prs), { indent: true }),
    row('Health and food', '', { heading: true }),
    row('Sleep a night', sleep == null ? '—' : hoursMin(sleep), { indent: true }),
    row('Steps a day', steps == null ? '—' : Math.round(steps).toLocaleString('en-GB'), {
      indent: true,
    }),
    row('Calories a day', kcal == null ? '—' : `${Math.round(kcal).toLocaleString('en-GB')} kcal`, {
      indent: true,
    }),
    row('Protein a day', protein == null ? '—' : `${Math.round(protein)} g`, { indent: true }),
  ]
  const facts: Fact[] = [
    ...fact('Days won', v.won),
    ...fact('Days lost', v.lost),
    ...fact('Habit misses', misses.length),
    ...(top ? fact(`Top miss reason: ${REASON_LABEL[top.reason]}`, top.count) : []),
    ...mostMissed.flatMap((m) => fact(`Missed ${m.name} (of ${m.due} due)`, m.missed)),
    ...fact('Spent', toRupees(spent), '₹'),
    ...topCats.flatMap(([name, total]) => fact(`Category ${name}`, toRupees(total), '₹')),
    ...fact('Avoidable', toRupees(avoidable), '₹'),
    ...over.flatMap((o) => fact(`Over plan: ${o.name}`, toRupees(o.by), '₹')),
    ...fact('Workouts', sessions.length),
    ...fact('Volume', Math.round(volume), 'kg'),
    ...fact('Records broken', prs),
    ...fact('Average minutes asleep', sleep, 'min'),
    ...fact('Average steps', steps),
    ...fact('Average calories eaten', kcal, 'kcal'),
    ...fact('Average protein', protein, 'g'),
  ]
  a.facts = facts
  a.source = `From ${count(spend.length, 'entry', 'entries')}, ${count(misses.length, 'miss', 'misses')}, ${count(sessions.length, 'workout')} and ${count(hd.length, 'day')} of Fitbit data · ${datesText(period.from, period.to)}`
  a.notes.push('Spent leaves out Loan EMI, Investments and Money lent.')
  if (over.length) a.notes.push(`Over plan is for the month to ${datesText(monthFrom, period.to)}.`)
  if (bd.unsaid)
    a.notes.push(`${count(bd.unsaid, 'miss', 'misses')} with no reason said, counted apart.`)
  if (bd.older) a.notes.push(`${count(bd.older, 'older miss', 'older misses')} counted apart.`)
  return a
}
