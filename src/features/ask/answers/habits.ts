/**
 * Ask: habits and days. One habit, all habits ranked, days won and lost, why habits get missed
 * (each miss counted once under its main reason, the "also" reasons beside it, set-aside days
 * apart, older misses apart) and what happens the day after a habit is missed. Ported from Arc.
 * Notes on misses appear only in `days`, which the screen shows locally; never in rows or facts.
 */
import { PAUSE_KINDS, type DayRecord, type PauseKind } from '../../../life/data/dayRules'
import {
  BUCKET_LABEL,
  REASON_LABEL,
  UNSAID_LABEL,
  REASON_PHRASE,
  bucketBreakdown,
  missPicks,
  picksLabel,
  type ReasonCount,
  type ReasonPick,
} from '../../../life/data/missBuckets'
import { missLabel } from '../../../life/data/missReasons'
import { bestWonRun, wonRun } from '../../../life/data/dayRules'
import {
  habitStartDate,
  indexLogsByDate,
  isDueOnDate,
  isLogComplete,
} from '../../../life/features/habits/habitMetrics'
import type { Habit, HabitLog } from '../../../life/features/habits/types'
import { parseISODate } from '../../../life/shared/lib/money'
import type { AskData } from '../askData'
import type { Answer, Intent, Period, Row, ShownDay } from '../askTypes'
import { capPeriod, datesText, eachDay, shiftDate } from '../periods'
import {
  blank,
  count,
  fact,
  keyOf,
  oneDecimal,
  PATTERN,
  plural,
  row,
  THIN,
  WEAK_DAYS,
} from './common'

/** At least this many counted misses before a weekday split or "a pattern, not proof". */
export const MISS_MIN_EXACT = 5

export const SET_ASIDE_FOR: Record<PauseKind, string> = {
  rest: 'rest',
  sick: 'being sick',
  travel: 'a vacation',
  injury: 'an injury',
  occasion: 'a festival or event',
}

const lc = (s: string) => s.toLowerCase()

export const logDone = (habit: Habit, log: HabitLog | undefined): boolean =>
  Boolean(log) && (log!.completed || isLogComplete(habit, log!.value, log!.completed))

export function findHabit(data: AskData, name: string | undefined): Habit | undefined {
  return name ? data.habits.find((h) => keyOf(h.name) === keyOf(name)) : undefined
}

/** Due, done and set-aside days of the given habits over the period. Set-aside days are never due. */
export function habitDays(data: AskData, ids: Set<string>, period: Period) {
  let due = 0
  let done = 0
  const aside = new Map<PauseKind, number>()
  for (const habit of data.habits) {
    if (!habit.id || !ids.has(habit.id)) continue
    const byDate = indexLogsByDate(data.habitLogs.filter((l) => l.habitId === habit.id))
    const start = habitStartDate(habit)
    for (const day of eachDay(period.from, period.to)) {
      const log = byDate.get(day)
      if (isDueOnDate(habit, day, byDate)) {
        due += 1
        if (logDone(habit, log)) done += 1
      } else if (
        log?.excused &&
        day >= start &&
        !(habit.archivedAt && day >= habit.archivedAt.slice(0, 10))
      ) {
        const open = new Map(byDate).set(day, { ...log, excused: undefined })
        if (isDueOnDate(habit, day, open)) aside.set(log.excused, (aside.get(log.excused) ?? 0) + 1)
      }
    }
  }
  return { due, done, aside }
}

/** Dates a habit was done. */
export function habitDoneDates(data: AskData, habit: Habit): Set<string> {
  return new Set(
    data.habitLogs.filter((l) => l.habitId === habit.id && logDone(habit, l)).map((l) => l.date),
  )
}

/** Dates a habit was due. */
export function habitDueDates(data: AskData, habit: Habit, period: Period): Set<string> {
  const byDate = indexLogsByDate(data.habitLogs.filter((l) => l.habitId === habit.id))
  return new Set(eachDay(period.from, period.to).filter((d) => isDueOnDate(habit, d, byDate)))
}

const activeHabits = (data: AskData) => data.habits.filter((h) => h.id && !h.archivedAt)

export function habitOne(
  intent: Extract<Intent, { kind: 'habit_one' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const habit = findHabit(data, intent.habit)
  if (!habit) return blank('unknown', 'unknown', 'Habits', 'I could not find that habit.')
  const { due, done, aside } = habitDays(data, new Set([habit.id!]), period)
  const pct = due ? Math.round((done / due) * 100) : null
  const a = blank(
    'habit_one',
    'habits',
    `Habits · ${habit.name} · ${period.label.toLowerCase()}`,
    '',
  )
  a.headline = due
    ? `${habit.name}: done ${done} of ${count(due, 'day')} due (${pct}%) · ${period.label}`
    : `${habit.name} wasn't due in this period`
  a.rows = [
    row('Days due', String(due)),
    row('Done', String(done)),
    row('Not done', String(due - done)),
  ]
  const asideTotal = [...aside.values()].reduce((s, n) => s + n, 0)
  if (asideTotal) a.rows.push(row('Set aside', String(asideTotal)))
  a.facts = [
    ...fact('Days due', due),
    ...fact('Days done', done),
    ...fact('Done percent', pct, '%'),
    ...fact('Days set aside', asideTotal),
  ]
  a.source = `From ${count(data.habitLogs.filter((l) => l.habitId === habit.id && l.date >= period.from && l.date <= period.to).length, 'log')} · ${datesText(period.from, period.to)}`
  a.link = { to: '/habits', label: 'Open in Habits' }
  return a
}

export function habitsAll(
  intent: Extract<Intent, { kind: 'habits_all' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const ranked = activeHabits(data)
    .map((h) => {
      const { due, done } = habitDays(data, new Set([h.id!]), period)
      return { name: h.name, due, done, missed: due - done, pct: due ? done / due : 0 }
    })
    .filter((r) => r.due > 0)
    .sort((x, y) =>
      intent.sort === 'missed'
        ? y.missed - x.missed || x.pct - y.pct
        : y.pct - x.pct || x.missed - y.missed,
    )
  const a = blank('habits_all', 'habits', `Habits · all · ${period.label.toLowerCase()}`, '')
  const top = ranked[0]
  a.headline = !top
    ? 'No habits were due in this period'
    : intent.sort === 'missed'
      ? `Most missed: ${top.name}, ${top.missed} of ${count(top.due, 'day')} due`
      : `Most consistent: ${top.name}, ${top.done} of ${count(top.due, 'day')} (${Math.round(top.pct * 100)}%)`
  a.rows = ranked.map((r) => row(r.name, `${r.done} of ${r.due} · ${Math.round(r.pct * 100)}%`))
  a.facts = ranked.flatMap((r) => [
    ...fact(`${r.name} days due`, r.due),
    ...fact(`${r.name} days done`, r.done),
  ])
  a.source = `From ${count(ranked.length, 'habit')} · ${datesText(period.from, period.to)}`
  a.link = { to: '/habits', label: 'Open in Habits' }
  return a
}

/** Won, lost and open days in a period (paused and unscored days stepped over). */
export function dayVerdicts(data: AskData, period: Period) {
  const byDate = new Map(data.days.map((d) => [d.date, d]))
  let won = 0
  let lost = 0
  let open = 0
  let paused = 0
  for (const date of eachDay(period.from, period.to)) {
    const d = byDate.get(date)
    if (d?.paused || d?.unscored) {
      paused += 1
      continue
    }
    if (d?.verdict === 'won') won += 1
    else if (d?.verdict === 'lost') lost += 1
    else open += 1
  }
  return { won, lost, open, paused }
}

export function daysAnswer(
  intent: Extract<Intent, { kind: 'days' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const v = dayVerdicts(data, period)
  const run = wonRun(data.days, today)
  const best = bestWonRun(data.days, today)
  const a = blank('days', 'days', `Days · ${period.label.toLowerCase()}`, '')
  a.headline = `Won ${v.won}, lost ${v.lost} · ${period.label}`
  a.rows = [
    row('Won', String(v.won)),
    row('Lost', String(v.lost)),
    row('Not scored yet', String(v.open)),
    row('Set aside or nothing due', String(v.paused)),
    row('Current winning run', count(run, 'day')),
    row('Best run', count(best, 'day')),
  ]
  a.facts = [
    ...fact('Days won', v.won),
    ...fact('Days lost', v.lost),
    ...fact('Days not scored', v.open),
    ...fact('Current winning run', run),
    ...fact('Best winning run', best),
  ]
  a.source = `From ${count(v.won + v.lost + v.open + v.paused, 'day')} · ${datesText(period.from, period.to)}`
  a.link = { to: '/record', label: 'Open in Record' }
  return a
}

/** "both times", "every time", "2 of 3 times". */
function timesText(n: number, of: number): string {
  if (n === of) return of === 1 ? 'that time' : of === 2 ? 'both times' : 'every time'
  return `${n} of ${of} times`
}

interface Found {
  date: string
  name: string
  miss: DayRecord['misses'][number]
  picks: ReasonPick[]
}

export function missReasons(
  intent: Extract<Intent, { kind: 'miss_reasons' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const habit = findHabit(data, intent.habit)
  if (intent.habit && !habit)
    return blank('unknown', 'unknown', 'Habits', 'I could not find that habit.')
  const habitName = new Map(data.habits.map((h) => [h.id, h.name]))
  const all: Found[] = []
  for (const day of data.days) {
    if (day.date < period.from || day.date > period.to) continue
    for (const miss of day.misses ?? []) {
      if (miss.kind !== 'habit' || (habit && miss.refId !== habit.id)) continue
      all.push({
        date: day.date,
        name: habitName.get(miss.refId) ?? 'A habit',
        miss,
        picks: missPicks(miss),
      })
    }
  }
  const ids = new Set(habit ? [habit.id!] : data.habits.filter((h) => h.id).map((h) => h.id!))
  const counts = habitDays(data, ids, period)
  const asideAll = PAUSE_KINDS.filter((k) => counts.aside.has(k)).map((kind) => ({
    kind,
    count: counts.aside.get(kind)!,
  }))

  const filtered = Boolean(intent.missReason || intent.bucket)
  const matches = (p: ReasonPick) =>
    intent.missReason
      ? p.reason === intent.missReason
      : intent.bucket
        ? p.bucket === intent.bucket
        : false
  const rows = filtered ? all.filter((r) => r.picks.some(matches)) : all
  const filterName = intent.missReason
    ? REASON_LABEL[intent.missReason]
    : intent.bucket
      ? BUCKET_LABEL[intent.bucket]
      : ''
  const subject = habit ? habit.name : 'All habits'
  const a = blank(
    'miss_reasons',
    'habits',
    `${subject} · misses${filterName ? ` · ${lc(filterName)}${intent.along ? ' · what comes with it' : ''}` : ''} · ${period.label.toLowerCase()}`,
    '',
  )
  a.link = { to: '/habits', label: 'Open in Habits' }
  const bd = bucketBreakdown(rows.map((r) => r.miss))
  const out: Row[] = []
  const facts = [
    ...fact('Days due', counts.due),
    ...fact('Days done', counts.done),
    ...fact('Misses', rows.length),
    ...fact('Misses with a reason', bd.counted),
    ...fact('Misses with no reason said', bd.unsaid),
    ...fact('Older misses', bd.older),
  ]

  const counted = rows.filter((r) => r.picks.length > 0)
  const weekend = counted.filter((r) => [0, 6].includes(parseISODate(r.date).getDay())).length
  if (counted.length)
    a.notes.push(
      `${count(counted.length, 'miss', 'misses')} counted once, under the main reason${bd.unsaid ? `; ${bd.unsaid} not said counted apart` : ''}${bd.older ? `; ${bd.older} older counted apart` : ''}.`,
    )
  if (counted.length >= MISS_MIN_EXACT) {
    a.notes.push(`Weekdays: ${counted.length - weekend} of ${counted.length}.`)
    a.notes.push(PATTERN)
  }
  a.days = rows
    .map<ShownDay>((r) => ({
      date: r.date,
      name: r.name,
      label: r.picks.length ? picksLabel(r.picks) : missLabel(r.miss),
      ...(r.miss.note?.trim() ? { note: r.miss.note.trim() } : {}),
    }))
    .sort((x, y) => y.date.localeCompare(x.date) || x.name.localeCompare(y.name))
    .slice(0, 60)
  a.source = `From ${count(all.length, 'miss', 'misses')} in your evening reviews · ${datesText(period.from, period.to)}`

  if (intent.along && filtered) {
    const others = new Map<string, number>()
    for (const r of rows)
      for (const p of r.picks)
        if (!matches(p))
          others.set(REASON_LABEL[p.reason], (others.get(REASON_LABEL[p.reason]) ?? 0) + 1)
    const ranked = [...others.entries()].sort((x, y) => y[1] - x[1])
    for (const [label, n] of ranked) {
      out.push(row(label, `${n} of ${bd.counted}`))
      facts.push(...fact(`Also: ${label}`, n))
    }
    a.headline =
      bd.counted === 0
        ? `No misses with ${lc(filterName)} as a reason in this period`
        : ranked.length === 0
          ? `${filterName} was the only reason on all ${count(bd.counted, 'miss', 'misses')} that had it`
          : `With ${lc(filterName)} (${count(bd.counted, 'miss', 'misses')}), most often ${ranked
              .slice(0, 3)
              .map(([l, n]) => `${lc(l)} (${n})`)
              .join(', ')}`
    a.rows = out
    a.facts = facts
    return a
  }

  const byHabit = new Map<string, number>()
  if (!habit) for (const r of rows) byHabit.set(r.name, (byHabit.get(r.name) ?? 0) + 1)
  const rankedHabits = [...byHabit.entries()].sort(
    (x, y) => y[1] - x[1] || x[0].localeCompare(y[0]),
  )

  if (counts.due > 0)
    out.push(
      row('Days due', String(counts.due)),
      row('Done', String(counts.done)),
      row('Missed', String(rows.length)),
    )
  for (const b of bd.buckets) {
    out.push(row(BUCKET_LABEL[b.bucket], String(b.count)))
    facts.push(...fact(`Main reason bucket: ${BUCKET_LABEL[b.bucket]}`, b.count))
    for (const r of b.reasons) {
      out.push(row(REASON_LABEL[r.reason], String(r.count), { indent: true }))
      facts.push(...fact(`Main reason: ${REASON_LABEL[r.reason]}`, r.count))
      for (const al of r.also)
        out.push(
          row(`also ${lc(REASON_LABEL[al.reason])}`, `${al.count} of ${r.count}`, { indent: true }),
        )
    }
  }
  if (bd.unsaid > 0) out.push(row(UNSAID_LABEL, String(bd.unsaid)))
  if (bd.older > 0) out.push(row('Older, no reason from the list', String(bd.older)))
  if (rankedHabits.length > 1 || (filtered && rankedHabits.length)) {
    out.push(row('By habit', '', { heading: true }))
    for (const [name, n] of rankedHabits.slice(0, 6)) {
      out.push(row(name, String(n), { indent: true }))
      facts.push(...fact(`Misses of ${name}`, n))
    }
  }
  const asideShown = filtered ? [] : asideAll
  if (asideShown.length) {
    out.push(row('Set aside', '', { heading: true }))
    for (const k of asideShown) {
      out.push(row(SET_ASIDE_FOR[k.kind], String(k.count), { indent: true }))
      facts.push(...fact(`Set aside for ${SET_ASIDE_FOR[k.kind]}`, k.count))
    }
  }

  const unit = habit ? 'day' : 'habit-day'
  const asideTotal = asideShown.reduce((s, k) => s + k.count, 0)
  const asideText = asideTotal
    ? ` ${asideTotal} more ${plural(asideTotal, unit)} ${plural(asideTotal, 'was', 'were')} set aside${asideShown.length === 1 ? ` for ${SET_ASIDE_FOR[asideShown[0]!.kind]}` : ''}.`
    : ''
  if (rows.length === 0) {
    a.headline = filtered
      ? `No misses involved ${lc(filterName)} in this period`
      : 'No misses recorded in this period'
  } else if (filtered) {
    const asMain = rows.filter((r) => r.picks[0] && matches(r.picks[0])).length
    const asAlso = counted.length - asMain
    let text = `${filterName} was involved in ${rows.length} of ${habit ? `your ${count(all.length, 'miss', 'misses')} of ${habit.name}` : `the ${count(all.length, 'miss', 'misses')}`}`
    if (asMain && asAlso)
      text += `: ${asMain} as the main reason, ${asAlso} as one that also played a part`
    else if (asMain) text += `: it was the main reason ${asMain === 1 ? 'once' : 'every time'}`
    else if (asAlso) text += ': it also played a part, never as the main reason'
    if (rankedHabits[0] && !habit) text += `, most on ${rankedHabits[0][0]} (${rankedHabits[0][1]})`
    a.headline = text
  } else {
    const n = rows.length
    const of = counts.due >= n ? `of ${counts.due} ` : ''
    const unitWord = plural(counts.due >= n ? counts.due : n, unit)
    const who = habit
      ? `You missed ${habit.name} on ${n} ${of}${unitWord}`
      : `You missed ${n} ${of}${unitWord}`
    const top = bd.topReasons.slice(0, 4)
    const item = (r: ReasonCount) => {
      const al = r.also[0]
      return `${r.count} because ${REASON_PHRASE[r.reason]}${al ? ` (${lc(REASON_LABEL[al.reason])} also played a part ${timesText(al.count, r.count)})` : ''}`
    }
    let reasons: string
    if (top.length) {
      const rest = bd.counted - top.reduce((s, r) => s + r.count, 0)
      reasons = `: ${top.map(item).join(', ')}${rest > 0 ? `, ${rest} for other reasons` : ''}`
      const apart = [
        bd.unsaid ? `${bd.unsaid} with no reason said` : '',
        bd.older ? count(bd.older, 'older miss', 'older misses') : '',
      ].filter(Boolean)
      if (apart.length) reasons += `, and ${apart.join(' and ')} counted apart`
    } else
      reasons = bd.unsaid
        ? `, ${bd.unsaid === n ? 'none' : 'none of them'} with a reason said`
        : ', none yet with a reason from the list'
    a.headline = `${who}${reasons}.${asideText}`
  }
  a.rows = out
  a.facts = facts
  return a
}

export function missAfter(
  intent: Extract<Intent, { kind: 'miss_after' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const habit = findHabit(data, intent.habit)
  if (!habit) return blank('unknown', 'unknown', 'Habits', 'I could not find that habit.')
  const counted = data.days.filter(
    (d) =>
      d.date >= period.from &&
      d.date <= period.to &&
      !d.paused &&
      !d.unscored &&
      Boolean(d.reviewAt || d.verdict),
  )
  const missedOn = data.days
    .filter((d) => (d.misses ?? []).some((m) => m.kind === 'habit' && m.refId === habit.id))
    .map((d) => d.date)
  const after = new Set(missedOn.map((d) => shiftDate(d, 1)))
  const othersOn = (d: DayRecord) =>
    (d.misses ?? []).filter((m) => m.kind === 'habit' && m.refId !== habit.id)
  const afterRows = counted.filter((d) => after.has(d.date))
  const otherRows = counted.filter((d) => !after.has(d.date))
  const avgAfter = afterRows.length ? afterRows.flatMap(othersOn).length / afterRows.length : null
  const avgOther = otherRows.length ? otherRows.flatMap(othersOn).length / otherRows.length : null
  const bd = bucketBreakdown(afterRows.flatMap(othersOn))
  const top = bd.topReasons[0]
  const f = (v: number | null) =>
    v == null ? 'no days' : `${oneDecimal(v)} ${oneDecimal(v) === '1.0' ? 'miss' : 'misses'}`
  const a = blank(
    'miss_after',
    'habits',
    `Habits × ${habit.name} · ${period.label.toLowerCase()}`,
    '',
  )
  a.rows = [row(`Day after ${habit.name} missed`, f(avgAfter)), row('Other days', f(avgOther))]
  if (top)
    a.rows.push(
      row(
        'Most common main reason then',
        `${REASON_LABEL[top.reason]} (${top.count} of ${bd.counted})`,
      ),
    )
  a.headline =
    afterRows.length === 0
      ? `No missed ${habit.name} days to compare in this period`
      : avgAfter == null || avgOther == null
        ? 'Not enough reviewed days to compare'
        : avgAfter > avgOther * 1.2 && avgAfter - avgOther >= 0.3
          ? `Misses go up after a missed ${habit.name}`
          : avgAfter < avgOther * 0.8 && avgOther - avgAfter >= 0.3
            ? `Misses go down after a missed ${habit.name}`
            : `No clear change after a missed ${habit.name}`
  a.facts = [
    ...fact('Days after a miss', afterRows.length),
    ...fact('Other days', otherRows.length),
    ...fact('Other habits missed per day, after a miss', avgAfter),
    ...fact('Other habits missed per day, other days', avgOther),
  ]
  a.source = `From ${count(counted.length, 'reviewed day')} · ${datesText(period.from, period.to)}`
  a.notes.push(
    `${count(afterRows.length, 'day')} after a miss vs ${count(otherRows.length, 'other day')}. Other habits only.`,
  )
  if (afterRows.length < WEAK_DAYS || otherRows.length < WEAK_DAYS) a.notes.push(THIN)
  a.notes.push(PATTERN)
  a.link = { to: '/habits', label: 'Open in Habits' }
  return a
}

export { activeHabits }
