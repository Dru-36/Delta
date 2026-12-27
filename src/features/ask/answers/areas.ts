/**
 * Ask: Delta's own areas. Training (sessions, volume, PRs, gyms, the weekdays you skip), health
 * from Fitbit (sleep, steps, resting heart rate, HRV as stored in health_day), food against the
 * daily goals, body (weight trend, body fat), goals (pace) and the day plan. Only totals and
 * averages ever become facts; no row is sent.
 */
import type { HealthDay } from '../../../db/types'
import { parseISODate } from '../../../life/shared/lib/money'
import type { AskData } from '../askData'
import type { Answer, Fact, Intent, Period } from '../askTypes'
import { capPeriod, dayCount, datesText, eachDay, previousPeriod, shiftDate } from '../periods'
import { blank, count, fact, hoursMin, keyOf, mean, oneDecimal, row, round1 } from './common'

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const inPeriod = <T extends { date: string }>(rows: T[], p: Period) =>
  rows.filter((r) => r.date >= p.from && r.date <= p.to)

/** Dates with a finished workout (logged in Delta, or a Fitbit workout). */
export function trainedDates(data: AskData): Set<string> {
  return new Set([...data.sessions.map((s) => s.date), ...data.fitbitWorkouts.map((w) => w.date)])
}

export function training(
  intent: Extract<Intent, { kind: 'training' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const gym = intent.gym ? keyOf(intent.gym) : null
  const sessions = inPeriod(data.sessions, period).filter((s) => !gym || keyOf(s.gym ?? '') === gym)
  const prev = inPeriod(data.sessions, previousPeriod(period)).filter(
    (s) => !gym || keyOf(s.gym ?? '') === gym,
  )
  const fitbit = gym ? [] : inPeriod(data.fitbitWorkouts, period)
  const volume = sessions.reduce((s, x) => s + x.volume, 0)
  const prevVolume = prev.reduce((s, x) => s + x.volume, 0)
  const prs = sessions.reduce((s, x) => s + x.prs, 0)
  const sets = sessions.reduce((s, x) => s + x.sets, 0)
  const minutes = sessions.reduce((s, x) => s + x.minutes, 0)
  const days = new Set(sessions.map((s) => s.date)).size
  const weeks = Math.max(1, dayCount(period.from, period.to) / 7)
  const a = blank(
    'training',
    'training',
    `Training${intent.gym ? ` · ${intent.gym}` : ''} · ${period.label.toLowerCase()}`,
    '',
  )
  a.headline = sessions.length
    ? `${count(sessions.length, 'workout')}, ${Math.round(volume).toLocaleString('en-GB')} kg lifted, ${count(prs, 'PR')} · ${period.label}`
    : `No workouts logged${intent.gym ? ` at ${intent.gym}` : ''} · ${period.label}`
  a.rows = [
    row('Workouts', String(sessions.length)),
    row('Days trained', String(days)),
    row('A week', oneDecimal(sessions.length / weeks)),
    row('Volume', `${Math.round(volume).toLocaleString('en-GB')} kg`),
    row('Volume the period before', `${Math.round(prevVolume).toLocaleString('en-GB')} kg`),
    row('Working sets', String(sets)),
    row('Records broken', String(prs)),
    row('Time training', hoursMin(minutes)),
  ]
  if (fitbit.length) a.rows.push(row('Fitbit workouts', String(fitbit.length)))
  const byGym = new Map<string, number>()
  for (const s of sessions) byGym.set(s.gym ?? 'No gym', (byGym.get(s.gym ?? 'No gym') ?? 0) + 1)
  if (!gym && byGym.size > 1) {
    a.rows.push(row('By gym', '', { heading: true }))
    for (const [name, n] of [...byGym.entries()].sort((x, y) => y[1] - x[1]))
      a.rows.push(row(name, String(n), { indent: true }))
  }
  a.facts = [
    ...fact('Workouts', sessions.length),
    ...fact('Days trained', days),
    ...fact('Workouts a week', round1(sessions.length / weeks)),
    ...fact('Volume', Math.round(volume), 'kg'),
    ...fact('Volume the period before', Math.round(prevVolume), 'kg'),
    ...fact('Working sets', sets),
    ...fact('Records broken', prs),
    ...fact('Minutes training', minutes, 'min'),
    ...fact('Fitbit workouts', fitbit.length),
  ]
  a.source = `From ${count(sessions.length, 'logged workout')}${fitbit.length ? ` and ${count(fitbit.length, 'Fitbit workout')}` : ''} · ${datesText(period.from, period.to)}`
  a.notes.push('Records are counted per gym, warm-ups left out.')
  a.link = { to: '/workout/history', label: 'Open in History' }
  return a
}

export function trainingSkips(
  intent: Extract<Intent, { kind: 'training_skips' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const trained = trainedDates(data)
  const rest = new Set(data.restDays)
  const planned = new Set(data.routines.flatMap((r) => r.weekdays))
  const per = WEEKDAY.map(() => ({ days: 0, trained: 0, rest: 0 }))
  for (const date of eachDay(period.from, shiftDate(period.to, period.to === today ? -1 : 0))) {
    const wd = parseISODate(date).getDay()
    const slot = per[wd]!
    slot.days += 1
    if (trained.has(date)) slot.trained += 1
    else if (rest.has(date)) slot.rest += 1
  }
  const ranked = per
    .map((p, wd) => ({
      wd,
      ...p,
      skipped: p.days - p.trained - p.rest,
      rate: p.days ? p.trained / p.days : 0,
    }))
    .filter((p) => p.days > 0)
  const plannedRows = ranked.filter((p) => planned.size === 0 || planned.has(p.wd))
  const worst = [...plannedRows].sort((x, y) => x.rate - y.rate || y.skipped - x.skipped)[0]
  const a = blank(
    'training_skips',
    'training',
    `Training · skipped days · ${period.label.toLowerCase()}`,
    '',
  )
  a.headline = worst
    ? `You skip ${WEEKDAY[worst.wd]}s most: trained ${worst.trained} of ${worst.days}${planned.size ? ' (a planned day)' : ''}`
    : 'No days to look at yet'
  a.rows = ranked.map((p) =>
    row(
      `${WEEKDAY[p.wd]}${planned.has(p.wd) ? ' · planned' : ''}`,
      `${p.trained} of ${p.days}${p.rest ? ` · ${p.rest} rest` : ''}`,
    ),
  )
  a.facts = ranked.flatMap((p) => [
    ...fact(`${WEEKDAY[p.wd]}s trained`, p.trained),
    ...fact(`${WEEKDAY[p.wd]}s in period`, p.days),
  ])
  a.source = `From ${count(trained.size ? [...trained].filter((d) => d >= period.from && d <= period.to).length : 0, 'day')} trained · ${datesText(period.from, period.to)}`
  a.notes.push('Planned rest days are not counted as skipped. Today is left out until it is over.')
  if (planned.size) a.notes.push('Planned days come from your routines.')
  a.notes.push(PATTERN_SAMPLE(ranked[0]?.days ?? 0))
  a.link = { to: '/workout', label: 'Open in Train' }
  return a
}

const PATTERN_SAMPLE = (perDay: number) =>
  perDay < 4
    ? `Only about ${count(perDay, 'week')} to go on, so this is thin.`
    : 'A pattern, not proof.'

const num = (v: number | null | undefined): v is number => v != null && Number.isFinite(v)

function healthAverages(rows: HealthDay[]) {
  const pick = (f: (d: HealthDay) => number | null) => rows.map(f).filter(num)
  const asleep = pick((d) => d.sleep_minutes_asleep).filter((m) => m > 0)
  return {
    nights: asleep.length,
    asleep: mean(asleep),
    efficiency: mean(pick((d) => d.sleep_efficiency_pct)),
    deep: mean(pick((d) => d.sleep_deep_minutes)),
    rem: mean(pick((d) => d.sleep_rem_minutes)),
    stepsDays: pick((d) => d.steps).length,
    steps: mean(pick((d) => d.steps)),
    azm: mean(pick((d) => d.active_zone_minutes)),
    rhr: mean(pick((d) => d.resting_hr)),
    hrv: mean(pick((d) => d.hrv_ms)),
    breathing: mean(pick((d) => d.breathing_rate)),
    days: rows.length,
  }
}

export function health(
  intent: Extract<Intent, { kind: 'health' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const rows = inPeriod(data.health, period)
  const now = healthAverages(rows)
  const before = healthAverages(inPeriod(data.health, previousPeriod(period)))
  const m = intent.metric
  const a = blank(
    'health',
    'health',
    `Health · ${m === 'all' ? 'overview' : m} · ${period.label.toLowerCase()}`,
    '',
  )
  const facts: Fact[] = []
  const vs = (x: number | null, y: number | null, f: (v: number) => string) =>
    x == null ? '—' : `${f(x)}${y != null ? ` (before: ${f(y)})` : ''}`
  if (m === 'sleep' || m === 'all') {
    a.rows.push(
      row('Asleep a night', vs(now.asleep, before.asleep, hoursMin)),
      row(
        'Efficiency',
        vs(now.efficiency, before.efficiency, (v) => `${Math.round(v)}%`),
      ),
      row(
        'Deep a night',
        vs(now.deep, before.deep, (v) => `${Math.round(v)} min`),
      ),
      row(
        'REM a night',
        vs(now.rem, before.rem, (v) => `${Math.round(v)} min`),
      ),
    )
    facts.push(
      ...fact('Average minutes asleep', now.asleep, 'min'),
      ...fact('Average minutes asleep, the period before', before.asleep, 'min'),
      ...fact('Average sleep efficiency', now.efficiency, '%'),
      ...fact('Average deep sleep', now.deep, 'min'),
      ...fact('Average REM sleep', now.rem, 'min'),
      ...fact('Nights with sleep', now.nights),
    )
  }
  if (m === 'steps' || m === 'all') {
    const goalDays = rows.filter((d) => num(d.steps) && d.steps >= data.goalsDaily.steps).length
    a.rows.push(
      row(
        'Steps a day',
        vs(now.steps, before.steps, (v) => Math.round(v).toLocaleString('en-GB')),
      ),
      row(
        `Days at ${data.goalsDaily.steps.toLocaleString('en-GB')}+ steps`,
        `${goalDays} of ${now.stepsDays}`,
      ),
      row(
        'Active zone minutes a day',
        vs(now.azm, before.azm, (v) => String(Math.round(v))),
      ),
    )
    facts.push(
      ...fact('Average steps a day', now.steps),
      ...fact('Average steps a day, the period before', before.steps),
      ...fact('Steps goal', data.goalsDaily.steps),
      ...fact('Days at the steps goal', goalDays),
      ...fact('Days with steps', now.stepsDays),
      ...fact('Average active zone minutes', now.azm, 'min'),
    )
  }
  if (m === 'heart' || m === 'all') {
    a.rows.push(
      row(
        'Resting heart rate',
        vs(now.rhr, before.rhr, (v) => `${Math.round(v)} bpm`),
      ),
      row(
        'HRV',
        vs(now.hrv, before.hrv, (v) => `${Math.round(v)} ms`),
      ),
      row(
        'Breathing rate',
        vs(now.breathing, before.breathing, (v) => oneDecimal(v)),
      ),
    )
    facts.push(
      ...fact('Average resting heart rate', now.rhr, 'bpm'),
      ...fact('Average resting heart rate, the period before', before.rhr, 'bpm'),
      ...fact('Average HRV', now.hrv, 'ms'),
      ...fact('Average HRV, the period before', before.hrv, 'ms'),
      ...fact('Average breathing rate', now.breathing),
    )
  }
  if (m === 'sleep')
    a.headline =
      now.asleep == null
        ? 'No sleep recorded in this period'
        : `You slept ${hoursMin(now.asleep)} a night on average · ${period.label}`
  else if (m === 'steps')
    a.headline =
      now.steps == null
        ? 'No steps recorded in this period'
        : `${Math.round(now.steps).toLocaleString('en-GB')} steps a day on average · ${period.label}`
  else if (m === 'heart')
    a.headline =
      now.rhr == null && now.hrv == null
        ? 'No heart data in this period'
        : `Resting heart rate ${now.rhr == null ? '—' : Math.round(now.rhr)} bpm, HRV ${now.hrv == null ? '—' : Math.round(now.hrv)} ms on average · ${period.label}`
  else
    a.headline = now.days
      ? `${now.asleep == null ? 'No sleep' : `${hoursMin(now.asleep)} sleep`}, ${now.steps == null ? 'no steps' : `${Math.round(now.steps).toLocaleString('en-GB')} steps`} a day · ${period.label}`
      : 'No Fitbit data in this period'
  a.facts = facts
  a.source = `From ${count(now.days, 'day')} of Fitbit data · ${datesText(period.from, period.to)}`
  if (m === 'heart' || m === 'all')
    a.notes.push('Recovery is worked out from these on the Recovery screen; it is not stored.')
  a.notes.push('"Before" is the same number of days just before.')
  a.link = {
    to: m === 'sleep' ? '/health/sleep' : m === 'heart' ? '/health/recovery' : '/health/strain',
    label: 'Open in Health',
  }
  return a
}

/** Eaten per date: the Fitbit food log, else Delta's diary. */
export function eatenByDate(data: AskData): Map<string, { kcal: number; protein: number }> {
  const out = new Map<string, { kcal: number; protein: number }>()
  for (const d of data.diary) if (d.kcal > 0) out.set(d.date, { kcal: d.kcal, protein: d.protein })
  for (const h of data.health)
    if (num(h.calories_in) && h.calories_in > 0)
      out.set(h.date, { kcal: h.calories_in, protein: h.protein_g ?? 0 })
  return out
}

export function food(
  intent: Extract<Intent, { kind: 'food' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const eaten = [...eatenByDate(data).entries()].filter(
    ([d]) => d >= period.from && d <= period.to && (d < today || period.from === today),
  )
  const kcal = mean(eaten.map(([, v]) => v.kcal))
  const protein = mean(eaten.map(([, v]) => v.protein))
  const { kcal: kGoal, protein: pGoal } = data.goalsDaily
  const underKcal = kGoal ? eaten.filter(([, v]) => v.kcal <= kGoal).length : null
  const metProtein = pGoal ? eaten.filter(([, v]) => v.protein >= pGoal).length : null
  const a = blank('food', 'food', `Food · ${period.label.toLowerCase()}`, '')
  a.headline = eaten.length
    ? `${Math.round(kcal!).toLocaleString('en-GB')} kcal and ${Math.round(protein!)} g protein a day on average${kGoal ? ` (goal ${kGoal.toLocaleString('en-GB')} kcal)` : ''}`
    : 'No food logged in this period'
  a.rows = [
    row('Days logged', String(eaten.length)),
    row('Calories a day', kcal == null ? '—' : `${Math.round(kcal).toLocaleString('en-GB')} kcal`),
    row('Protein a day', protein == null ? '—' : `${Math.round(protein)} g`),
  ]
  if (kGoal)
    a.rows.push(
      row(
        `Days at or under ${kGoal.toLocaleString('en-GB')} kcal`,
        `${underKcal} of ${eaten.length}`,
      ),
    )
  if (pGoal)
    a.rows.push(row(`Days at ${pGoal} g protein or more`, `${metProtein} of ${eaten.length}`))
  a.facts = [
    ...fact('Days logged', eaten.length),
    ...fact('Average calories a day', kcal, 'kcal'),
    ...fact('Average protein a day', protein, 'g'),
    ...fact('Calorie goal', kGoal, 'kcal'),
    ...fact('Protein goal', pGoal, 'g'),
    ...fact('Days at or under the calorie goal', underKcal),
    ...fact('Days at the protein goal', metProtein),
  ]
  a.source = `From ${count(eaten.length, 'day')} of your food log · ${datesText(period.from, period.to)}`
  if (!kGoal && !pGoal) a.notes.push('No daily food goals set (Settings › Daily goals).')
  a.notes.push('Only days with food logged are counted; today is left out until it is over.')
  return a
}

export function body(
  intent: Extract<Intent, { kind: 'body' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const w = inPeriod(data.weighIns, period)
  const first = w[0]
  const last = w.at(-1)
  const change = first && last && first !== last ? last.kg - first.kg : null
  const perWeek =
    change != null && first && last
      ? change / Math.max(1, dayCount(first.date, last.date) / 7)
      : null
  const fat = inPeriod(data.health, period).filter(
    (d) => num(d.body_fat_pct) && d.body_fat_pct! > 0 && d.body_fat_pct! < 100,
  )
  const fatChange = fat.length > 1 ? fat.at(-1)!.body_fat_pct! - fat[0]!.body_fat_pct! : null
  const a = blank('body', 'body', `Body · ${period.label.toLowerCase()}`, '')
  a.headline = !last
    ? 'No weigh-ins in this period'
    : change == null
      ? `${oneDecimal(last.kg)} kg (one weigh-in) · ${period.label}`
      : `${change > 0 ? 'Up' : change < 0 ? 'Down' : 'Level at'} ${change === 0 ? `${oneDecimal(last.kg)} kg` : `${oneDecimal(Math.abs(change))} kg`} · ${oneDecimal(first!.kg)} → ${oneDecimal(last.kg)} kg · ${period.label}`
  a.rows = [row('Weigh-ins', String(w.length))]
  if (last) a.rows.push(row('Latest', `${oneDecimal(last.kg)} kg`))
  if (perWeek != null)
    a.rows.push(row('A week', `${perWeek > 0 ? '+' : ''}${oneDecimal(perWeek)} kg`))
  if (fat.length) a.rows.push(row('Body fat (latest)', `${oneDecimal(fat.at(-1)!.body_fat_pct!)}%`))
  if (fatChange != null)
    a.rows.push(
      row('Body fat change', `${fatChange > 0 ? '+' : ''}${oneDecimal(fatChange)} points`),
    )
  a.facts = [
    ...fact('Weigh-ins', w.length),
    ...fact('First weight', first?.kg, 'kg'),
    ...fact('Latest weight', last?.kg, 'kg'),
    ...fact('Change', change, 'kg'),
    ...fact('Change a week', perWeek, 'kg'),
    ...fact('Latest body fat', fat.at(-1)?.body_fat_pct, '%'),
    ...fact('Body fat change', fatChange, 'points'),
  ]
  a.source = `From ${count(w.length, 'weigh-in')}${fat.length ? ` and ${count(fat.length, 'scale reading')}` : ''} · ${datesText(period.from, period.to)}`
  a.notes.push(
    'Day-to-day weight swings with water and food; the trend matters more than any one day.',
  )
  a.link = { to: '/body/weight', label: 'Open Weight' }
  return a
}

const PACE_WORD = {
  ahead: 'ahead',
  on_pace: 'on pace',
  behind: 'behind',
  no_deadline: 'no deadline',
} as const

export function goals(intent: Extract<Intent, { kind: 'goals' }>, data: AskData): Answer {
  const active = data.goals.filter((g) => g.status === 'active')
  const list = intent.goal ? active.filter((g) => keyOf(g.name) === keyOf(intent.goal!)) : active
  const a = blank('goals', 'goals', 'Goals', '')
  const behind = list.filter((g) => g.pace === 'behind')
  a.headline = !list.length
    ? intent.goal
      ? 'I could not find that goal among the active ones'
      : 'No active goals'
    : list.length === 1
      ? `${list[0]!.name}: ${list[0]!.percent}%${list[0]!.expected != null ? ` (should be ${list[0]!.expected}% by now)` : ''}, ${PACE_WORD[list[0]!.pace]}`
      : behind.length
        ? `${count(behind.length, 'goal')} behind pace: ${behind.map((g) => g.name).join(', ')}`
        : `All ${list.length} goals on pace or ahead`
  a.rows = list.map((g) =>
    row(
      g.name,
      `${g.percent}%${g.expected != null ? ` of ${g.expected}% expected` : ''} · ${PACE_WORD[g.pace]}`,
    ),
  )
  // Percentages only: a goal's target and current amounts never leave the device.
  a.facts = list.flatMap((g) => [
    ...fact(`${g.name} percent done`, g.percent, '%'),
    ...fact(`${g.name} percent expected by now`, g.expected, '%'),
  ])
  a.source = `From ${count(list.length, 'active goal')}`
  a.notes.push('Pace is a straight line from the day a goal was made to its deadline.')
  a.link = { to: '/record', label: 'Open Goals' }
  return a
}

export function plan(
  intent: Extract<Intent, { kind: 'plan' }>,
  data: AskData,
  today: string,
): Answer {
  const period = capPeriod(intent.period, today)
  const blocks = inPeriod(data.blocks, period)
  const habitBlocks = blocks.filter((b) => b.habitId)
  const logs = new Set(
    data.habitLogs.filter((l) => l.completed).map((l) => `${l.habitId}|${l.date}`),
  )
  const habitDone = habitBlocks.filter((b) => logs.has(`${b.habitId}|${b.date}`)).length
  const other = blocks.filter((b) => !b.habitId)
  const otherDone = other.filter((b) => b.done).length
  const planned = inPeriod(data.days, period).filter((d) => d.planAt).length
  const nn = inPeriod(data.days, period).flatMap((d) => d.nonNegotiables ?? [])
  const nnDone = nn.filter((n) => n.done).length
  const done = habitDone + otherDone
  const a = blank('plan', 'plan', `Plan · ${period.label.toLowerCase()}`, '')
  a.headline = blocks.length
    ? `${done} of ${count(blocks.length, 'planned block')} done · ${period.label}`
    : 'No blocks planned in this period'
  a.rows = [
    row('Days planned', String(planned)),
    row('Habit blocks done', `${habitDone} of ${habitBlocks.length}`),
    row('Other blocks done', `${otherDone} of ${other.length}`),
    row('Non-negotiables done', `${nnDone} of ${nn.length}`),
  ]
  a.facts = [
    ...fact('Days planned', planned),
    ...fact('Blocks planned', blocks.length),
    ...fact('Blocks done', done),
    ...fact('Non-negotiables', nn.length),
    ...fact('Non-negotiables done', nnDone),
  ]
  a.source = `From ${count(blocks.length, 'block')} on ${count(planned, 'planned day')} · ${datesText(period.from, period.to)}`
  a.link = { to: '/', label: 'Open Today' }
  return a
}
