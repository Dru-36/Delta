/**
 * Ask: exactly what may be sent to Google, and the checks on what comes back.
 *
 * Reading a question (only when the device couldn't): the question, today's date and the owner's
 * NAMES (categories and labels, income categories, habits that aren't private, goals, gyms) plus
 * the fixed miss vocabulary. No amounts, no entries, no notes.
 *
 * Thinking it through (only when the owner presses the button): the question, today's date, the
 * answer's tag and its facts: totals, averages and counts the device computed, counted without
 * private habits. Never rows, notes, merchants, account or card names, balances, or the key.
 */
import { MISS_BUCKETS, REASON_LABEL, isBucket, isBucketReason } from '../../life/data/missBuckets'
import type { Answer, DayMetric, DaySplit, Fact, HealthMetric, Intent, Period } from './askTypes'
import { INTENT_KINDS } from './askTypes'
import type { AskNames } from './names'
import { capPeriod, isRealDate } from './periods'

export interface Payload {
  system: string
  user: string
  schema: object
}

const PERIOD_SCHEMA = {
  type: 'object',
  properties: {
    from: { type: 'string', description: 'First day, YYYY-MM-DD' },
    to: { type: 'string', description: 'Last day, YYYY-MM-DD' },
    label: { type: 'string', description: 'Short label, e.g. Last month' },
  },
  required: ['from', 'to', 'label'],
}

const DAY_METRICS: DayMetric[] = ['spend', 'sleep', 'steps', 'kcal', 'won', 'misses']
const DAY_SPLITS: DaySplit[] = ['trained', 'habit', 'won', 'slept_well', 'night_out']
const HEALTH_METRICS: HealthMetric[] = ['sleep', 'steps', 'heart', 'all']

/** Gemini's responseSchema (OpenAPI subset): one flat object with a kind and optional fields. */
export const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: INTENT_KINDS },
    period: { ...PERIOD_SCHEMA, nullable: true },
    periods: {
      type: 'array',
      items: PERIOD_SCHEMA,
      nullable: true,
      description: 'money_compare: two periods',
    },
    categories: { type: 'array', items: { type: 'string' }, nullable: true },
    labels: { type: 'array', items: { type: 'string' }, nullable: true },
    avoidable: { type: 'boolean', nullable: true },
    explain: { type: 'boolean', nullable: true },
    flow: { type: 'string', enum: ['spent', 'received'], nullable: true },
    limit: { type: 'integer', nullable: true },
    amount: {
      type: 'number',
      nullable: true,
      description: 'Rupees, only when the question states one',
    },
    by: { type: 'string', nullable: true, description: 'YYYY-MM-DD deadline, only when stated' },
    term: { type: 'string', nullable: true, description: 'money_search only' },
    habit: { type: 'string', nullable: true },
    goal: { type: 'string', nullable: true },
    gym: { type: 'string', nullable: true },
    sort: { type: 'string', enum: ['missed', 'best'], nullable: true },
    bucket: { type: 'string', enum: MISS_BUCKETS.map((b) => b.id), nullable: true },
    missReason: { type: 'string', enum: Object.keys(REASON_LABEL), nullable: true },
    along: { type: 'boolean', nullable: true },
    metric: {
      type: 'string',
      enum: [...new Set([...DAY_METRICS, ...HEALTH_METRICS])],
      nullable: true,
    },
    split: { type: 'string', enum: DAY_SPLITS, nullable: true },
    reason: { type: 'string', nullable: true },
  },
  required: ['kind'],
}

const PLAN_SYSTEM = `You turn one question about a person's life data into a JSON "plan". You never answer it and you never see any amounts: the person's own device computes the answer from the plan.

Return ONLY one JSON object matching the schema.

Kinds:
- money_total: spent (or received) in a period. categories, labels (names from the list), avoidable (only spend marked avoidable), explain (true for "why did I go over on X"), flow.
- money_compare: the same filters over periods [the period asked about, the one to compare with].
- money_top: biggest expenses in a period; limit 1-10.
- money_search: spend at one shop, place or thing that is in none of the lists ("biryani"); term is that word from the question, period.
- money_weekends: spend a day on weekends against weekdays, period.
- cards_debt: what is owed on cards.
- savings_target: how much to save; amount and by only if stated. afford: can I afford an amount by a date.
- habit_one: one habit (habit) over a period. habits_all: all habits ranked, sort missed or best.
- days: won and lost days in a period.
- miss_reasons: why habits get missed; habit (optional), bucket or missReason (ids below), along (what comes with a reason).
- miss_after: what happens to other habits the day after a habit is missed.
- review: a week or month in one card ("How was my week?").
- nights_out: what nights out cost (spend that day, misses the next day).
- goals: goal progress and pace; goal optional.
- training: workouts, volume, PRs; gym optional. training_skips: which weekdays training gets skipped.
- health: Fitbit data; metric sleep, steps, heart (resting heart rate, HRV, recovery) or all.
- food: calories and protein against goals. body: weight trend and body fat. plan: planned blocks done.
- compare_days: average a metric (spend, sleep, steps, kcal, won, misses) on one kind of day against the rest; split trained, habit (with habit), won, slept_well (7 h or more), night_out. "Do I spend more on days I don't train" = metric spend, split trained. "How does sleep affect my won days" = metric won, split slept_well.
- unknown: anything else, advice, forecasts or anything outside this data; reason in one sentence.

Rules: use only names from the person's lists, spelled exactly. Dates are YYYY-MM-DD; resolve relative words against today; never plan a period ending after today (a savings deadline may be in the future). When unsure, return unknown.`

/** What reading a question sends: the question, today's date and names. */
export function buildPlanPayload(question: string, today: string, names: AskNames): Payload {
  const vocab = MISS_BUCKETS.map((b) => ({ id: b.id, label: b.label, reasons: b.reasons }))
  const user = `Today is ${today}.

The person's names:
${JSON.stringify(names)}

Miss buckets and reason ids:
${JSON.stringify(vocab)}

Question: ${question.trim()}
Plan:`
  return { system: PLAN_SYSTEM, user, schema: PLAN_SCHEMA }
}

const lower = (s: string) => s.trim().toLowerCase()
const pick = (list: string[], name: unknown): string | undefined =>
  typeof name === 'string' ? list.find((n) => lower(n) === lower(name)) : undefined
const pickAll = (list: string[], names: unknown): string[] | undefined => {
  if (!Array.isArray(names)) return undefined
  const out = names.map((n) => pick(list, n)).filter((n): n is string => Boolean(n))
  return out.length ? out : undefined
}

function cleanPeriod(raw: unknown, today: string): Period | null {
  if (!raw || typeof raw !== 'object') return null
  const { from, to, label } = raw as Record<string, unknown>
  if (!isRealDate(from) || !isRealDate(to) || from > to || from > today) return null
  return capPeriod(
    {
      from,
      to,
      label:
        typeof label === 'string' && label.trim() ? label.trim().slice(0, 40) : `${from} to ${to}`,
    },
    today,
  )
}

const UNREADABLE_REASON = "I couldn't work that out from your data."
const UNREADABLE: Intent = { kind: 'unknown', reason: UNREADABLE_REASON }

/** What Gemini returned, checked: only known kinds, the person's own names and real dates. */
export function cleanIntent(raw: unknown, names: AskNames, today: string): Intent {
  if (!raw || typeof raw !== 'object') return UNREADABLE
  const r = raw as Record<string, unknown>
  const kind = r.kind
  const period = cleanPeriod(r.period, today)
  const cats = pickAll(
    names.categories.map((c) => c.name),
    r.categories,
  )
  const labels = pickAll(
    names.categories.flatMap((c) => c.labels),
    r.labels,
  )
  const habit = pick(names.habits, r.habit)
  const money = { ...(cats ? { categories: cats } : {}), ...(labels ? { labels } : {}) }
  const need = (p: Period | null): p is Period => p != null
  switch (kind) {
    case 'money_total':
      if (!need(period)) return UNREADABLE
      return {
        kind,
        period,
        ...money,
        ...(r.avoidable === true ? { avoidable: true } : {}),
        ...(r.explain === true ? { explain: true } : {}),
        flow: r.flow === 'received' ? 'received' : 'spent',
      }
    case 'money_compare': {
      const ps = Array.isArray(r.periods) ? r.periods.map((x) => cleanPeriod(x, today)) : []
      if (ps.length !== 2 || !ps[0] || !ps[1]) return UNREADABLE
      return { kind, periods: [ps[0], ps[1]], ...money }
    }
    case 'money_top':
      if (!need(period)) return UNREADABLE
      return { kind, period, limit: Math.min(10, Math.max(1, Math.round(Number(r.limit) || 5))) }
    case 'money_search': {
      const term = typeof r.term === 'string' ? r.term.trim().toLowerCase().slice(0, 40) : ''
      return period && term ? { kind, period, term } : UNREADABLE
    }
    case 'money_weekends':
      return period ? { kind, period } : UNREADABLE
    case 'cards_debt':
      return { kind }
    case 'savings_target':
    case 'afford': {
      const amount = typeof r.amount === 'number' && r.amount > 0 ? Math.round(r.amount) : undefined
      const by = isRealDate(r.by) && r.by > today ? r.by : undefined
      if (kind === 'afford') return amount ? { kind, amount, ...(by ? { by } : {}) } : UNREADABLE
      return { kind, ...(amount ? { amount } : {}), ...(by ? { by } : {}) }
    }
    case 'habit_one':
    case 'miss_after':
      return habit && period ? { kind, habit, period } : UNREADABLE
    case 'habits_all':
      return period ? { kind, period, sort: r.sort === 'best' ? 'best' : 'missed' } : UNREADABLE
    case 'days':
    case 'review':
    case 'nights_out':
    case 'training_skips':
    case 'food':
    case 'body':
    case 'plan':
      return period ? { kind, period } : UNREADABLE
    case 'miss_reasons':
      if (!period) return UNREADABLE
      return {
        kind,
        period,
        ...(habit ? { habit } : {}),
        ...(isBucket(r.bucket) ? { bucket: r.bucket } : {}),
        ...(isBucketReason(r.missReason) ? { missReason: r.missReason } : {}),
        ...(r.along === true ? { along: true } : {}),
      }
    case 'goals': {
      const goal = pick(names.goals, r.goal)
      return { kind, ...(goal ? { goal } : {}) }
    }
    case 'training': {
      if (!period) return UNREADABLE
      const gym = pick(names.gyms, r.gym)
      return { kind, period, ...(gym ? { gym } : {}) }
    }
    case 'health':
      if (!period) return UNREADABLE
      return {
        kind,
        period,
        metric: HEALTH_METRICS.includes(r.metric as HealthMetric)
          ? (r.metric as HealthMetric)
          : 'all',
      }
    case 'compare_days': {
      const metric = DAY_METRICS.find((m) => m === r.metric)
      const split = DAY_SPLITS.find((x) => x === r.split)
      if (!period || !metric || !split || (split === 'habit' && !habit)) return UNREADABLE
      return { kind, period, metric, split, ...(split === 'habit' ? { habit } : {}) }
    }
    case 'unknown':
      return {
        kind,
        reason:
          typeof r.reason === 'string' && r.reason.trim()
            ? r.reason.trim().slice(0, 200)
            : UNREADABLE_REASON,
      }
    default:
      return UNREADABLE
  }
}

export const REASON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'At most three short sentences in plain words' },
    followUps: {
      type: 'array',
      items: { type: 'string' },
      nullable: true,
      description: 'Up to three short questions',
    },
    outOfScope: { type: 'boolean', nullable: true },
  },
  required: ['summary'],
}

const REASON_SYSTEM = `You help a person understand figures their own app computed from their data. You get the question, the topic and a list of facts (labels with numbers). Explain what the facts say in at most three short, plain sentences, then suggest up to three short follow-up questions they could ask the app.

Rules:
- Use only the facts given. Never invent a number; only repeat numbers that are in the facts.
- Say "a pattern, not proof" when comparing groups of days, and mention when a side has few days.
- No medical, investment, tax, loan or legal advice: for those set outOfScope true and say so in one sentence.
Return ONLY JSON matching the schema.`

/** The facts sent for one answer, as plain lines. */
export function factLines(facts: Fact[]): string[] {
  return facts.map((f) => `${f.label}: ${f.value}${f.unit ? ` ${f.unit}` : ''}`)
}

/** What "Think it through" sends: the question, today's date, the topic and the facts. */
export function buildReasonPayload(
  question: string,
  today: string,
  answer: Pick<Answer, 'tag' | 'facts'>,
): Payload {
  const user = `Today is ${today}.
Question: ${question.trim()}
Topic: ${answer.tag}
Facts:
${factLines(answer.facts)
  .map((l) => `- ${l}`)
  .join('\n')}`
  return { system: REASON_SYSTEM, user, schema: REASON_SCHEMA }
}

export interface Reasoning {
  summary: string
  followUps: string[]
  outOfScope: boolean
  /** Sentences removed because they stated a number the device didn't compute. */
  dropped: number
}

/** Numbers a sentence may state: the facts (within 1%), small counts, years and dates. */
function allowedNumber(n: number, facts: Fact[]): boolean {
  if (Number.isInteger(n) && n >= 0 && n <= 12) return true
  if (n >= 1900 && n <= 2100) return true
  return facts.some((f) => {
    const v = Math.abs(f.value)
    return Math.abs(Math.abs(n) - v) <= Math.max(1, v * 0.01)
  })
}

/** Gemini's words, checked: any sentence that states a number not in the facts is removed. */
export function cleanReasoning(raw: unknown, facts: Fact[]): Reasoning | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.summary !== 'string') return null
  const sentences = r.summary
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
  let dropped = 0
  const kept = sentences.filter((s) => {
    const nums = (s.replace(/(\d),(?=\d)/g, '$1').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
    const ok = nums.every((n) => allowedNumber(n, facts))
    if (!ok) dropped += 1
    return ok
  })
  if (!kept.length) return null
  const followUps = Array.isArray(r.followUps)
    ? r.followUps
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .map((q) => q.trim().slice(0, 120))
        .slice(0, 3)
    : []
  return {
    summary: kept.slice(0, 4).join(' '),
    followUps,
    outOfScope: r.outOfScope === true,
    dropped,
  }
}

/** The plain line under a reasoned answer: what was shared. */
export function sharedLine(answer: Pick<Answer, 'facts'>, leftOutPrivate: boolean): string {
  return `Shared with Gemini for this answer: your question, today's date and ${answer.facts.length} ${answer.facts.length === 1 ? 'total' : 'totals'} (${answer.facts
    .slice(0, 4)
    .map((f) => f.label.toLowerCase())
    .join(
      ', ',
    )}${answer.facts.length > 4 ? ', …' : ''})${leftOutPrivate ? ' · private habit left out' : ''}.`
}
