/**
 * Ask: the on-device parser. It reads a question into an intent with no network and no AI, from
 * plain words and the owner's own names. Anything it can't read returns null; with a key, Gemini
 * then reads the question (from names only), otherwise Ask says what it can answer.
 */
import { findCategory } from '../../life/features/finance/capture/sorter'
import { EVERYDAY_WORDS } from '../../life/features/finance/spendingMap'
import type { BucketReason, MissBucket } from '../../life/data/missBuckets'
import type { DayMetric, DaySplit, HealthMetric, Intent, Period } from './askTypes'
import type { AskNames } from './names'
import {
  lastDays,
  lastMonth,
  periodFromWords,
  previousPeriod,
  thisMonth,
  weekPeriod,
} from './periods'
import { wholeWord } from './privacy'

const has = (t: string, re: RegExp) => re.test(t)

/** Names the text contains as whole words, longest first, without overlaps. */
function mentioned(text: string, names: string[]): string[] {
  const out: string[] = []
  let rest = text.toLowerCase()
  for (const n of [...new Set(names)].sort((a, b) => b.length - a.length)) {
    if (wholeWord(rest, n)) {
      out.push(n)
      rest = rest.replace(n.toLowerCase(), ' ')
    }
  }
  return out
}

/** A habit the question names. "gym" or "workout" also match a habit with that word in it. */
function habitIn(t: string, names: AskNames): string | undefined {
  const exact = mentioned(t, names.habits)[0]
  if (exact) return exact
  for (const word of ['gym', 'workout', 'workouts', 'sleep', 'reading', 'meditation', 'walk']) {
    if (!wholeWord(t, word)) continue
    const stem = word.replace(/s$/, '')
    const hit = names.habits.find((h) => h.toLowerCase().includes(stem))
    if (hit) return hit
  }
  return undefined
}

const REASON_WORDS: [RegExp, BucketReason][] = [
  [/night out|nights out|party|partying/, 'night_out'],
  [/worked late|working late/, 'worked_late'],
  [/slept badly|bad sleep|bad nights?|poor sleep/, 'slept_badly'],
  [/overslept/, 'overslept'],
  [/\bsore\b/, 'sore'],
  [/stress/, 'stressed'],
  [/\btired\b|\blow energy\b/, 'tired_low'],
  [/forgot/, 'forgot'],
  [/travel/, 'away_home'],
  [/\bguests?\b/, 'guests'],
  [/errands?/, 'errands'],
  [/\bphone\b|distract/, 'phone'],
]
const BUCKET_WORDS: [RegExp, MissBucket][] = [
  [/\bwork\b|\bjob\b/, 'work'],
  [/\bsocial\b|friends/, 'social'],
  [/\bfamily\b|\bhome\b/, 'home'],
]

/** "₹50,000", "50k", "1 lakh", "Rs 30000". */
export function amountIn(text: string): number | undefined {
  const t = text.toLowerCase().replace(/,/g, '')
  const m = t.match(/(?:₹|rs\.?\s*|inr\s*)?(\d+(?:\.\d+)?)\s*(k|lakh|lakhs|l\b|cr|crore)?/)
  if (!m || !/(₹|rs|inr|\d\s*(k|lakh|l\b|cr)|\d{4,})/.test(t)) return undefined
  const n = Number(m[1])
  const mult =
    m[2] === 'k' ? 1000 : m[2]?.startsWith('l') ? 100_000 : m[2]?.startsWith('cr') ? 10_000_000 : 1
  const v = Math.round(n * mult)
  return v > 0 ? v : undefined
}

/** "by March" (the last day of the next such month), "by 2027-03-31". */
export function deadlineIn(text: string, today: string): string | undefined {
  const t = text.toLowerCase()
  const iso = t.match(/\bby (\d{4}-\d{2}-\d{2})\b/)
  if (iso) return iso[1]
  const months = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
  ]
  const m = t.match(
    /\b(?:by|before|in) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(\d{4}))?/,
  )
  if (!m) return undefined
  const idx = months.indexOf(m[1]!)
  const [ty, tm] = today.split('-').map(Number) as [number, number]
  const year = m[2] ? Number(m[2]) : idx + 1 > tm ? ty : ty + 1
  const last = new Date(year, idx + 1, 0).getDate()
  return `${year}-${String(idx + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}`
}

interface MoneyFilter {
  /** A thing or place with no category or label of its own: look for it in the entries' names. */
  search?: string
  categories?: string[]
  labels?: string[]
  alias?: string
}

/** Shops and services: a question about one means that one, not everything like it. */
const BRANDS = new Set([
  'swiggy',
  'zomato',
  'instamart',
  'blinkit',
  'zepto',
  'uber',
  'ola',
  'rapido',
  'netflix',
  'prime',
  'hotstar',
  'chatgpt',
])

/** Words that never name a thing bought. */
const NOT_A_THING =
  /^(my|me|the|this|that|it|on|in|at|for|to|a|an|i|so|far|all|everything|anything|things?|stuff|total|average|day|days|daily|week|month|year|weekly|monthly|money|today|yesterday|each|per|most|more|less|now|and|of|overall|usually|normally)$/

/** The thing or place a money question asks about ("what did biryani cost me this month"), if any. */
export function searchTermIn(t: string): string | null {
  const bare = ` ${t
    .replace(
      /\b(?:in|for|during|over|since)?\s*(?:the\s+)?(?:last|past|this|previous)\s+(?:\d+\s+)?(?:days?|weeks?|months?|year)\b/g,
      ' ',
    )
    .replace(
      /\b(?:in|for|during)\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{4})?\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()} `
  const m =
    bare.match(/\b(?:what|how much) (?:did|does|do|has|have|was|were) (.+?) costs?\b/) ??
    bare.match(/\b(?:spend|spent|spending|paid|pay|goes|went|go) (?:on|at|for|to) (.+?) $/)
  const term = (m?.[1] ?? '')
    .split(' ')
    .filter((w) => w && !NOT_A_THING.test(w))
    .join(' ')
  return term && term.split(' ').length <= 4 ? term : null
}

/** Category names first, then everyday words, then label names. */
export function moneyFilterIn(t: string, names: AskNames): MoneyFilter {
  const cats = mentioned(
    t,
    names.categories.map((c) => c.name),
  )
  if (cats.length) return { categories: cats }
  for (const word of Object.keys(EVERYDAY_WORDS).sort((a, b) => b.length - a.length)) {
    if (!wholeWord(t, word)) continue
    const target = EVERYDAY_WORDS[word]!
    const cat = findCategory(target.category, names.categories)
    if (!cat) continue
    const label = cat.labels.find((l) => l.toLowerCase() === target.label?.toLowerCase())
    // One shop, or a thing narrower than its category: the whole category would be too much.
    const merged = ['Fun', 'Shopping'].includes(cat.name) && word !== 'shopping'
    if (BRANDS.has(word) || (!label && (target.label || merged))) return { search: word }
    return { categories: [cat.name], ...(label ? { labels: [label] } : {}), alias: word }
  }
  const labels = mentioned(
    t,
    names.categories.flatMap((c) => c.labels),
  )
  return labels.length ? { labels } : {}
}

const TRAIN = /\b(train|trained|training|workouts?|work out|worked out|lift|lifting|sessions?)\b/
const SPEND = /\b(spend|spent|spending|cost|costs|money|₹|rupees|paid|pay)\b/

function metricOf(t: string, split: DaySplit): DayMetric | null {
  if (has(t, SPEND)) return 'spend'
  if (split !== 'slept_well' && has(t, /\bsleep|slept\b/)) return 'sleep'
  if (has(t, /\bsteps?\b|\bwalk/)) return 'steps'
  if (has(t, /\bcalories|kcal|eat|ate\b/)) return 'kcal'
  if (split !== 'won' && has(t, /\b(won|win|wins|winning|lose|lost)\b/)) return 'won'
  if (has(t, /\bmiss(ed|es)?\b/)) return 'misses'
  return null
}

function compareIn(t: string, names: AskNames, period: Period): Intent | null {
  const dayish = has(
    t,
    /\bdays?\b|\baffect|\bwhen i\b|\bafter i\b|\bnights? (when|after)\b|\bimpact|\bhelp/,
  )
  if (!dayish) return null
  let split: DaySplit | null = null
  let habit: string | undefined
  if (
    has(t, /\b(sleep|slept)\b/) &&
    has(
      t,
      /\baffect|\bimpact|\bwhen i sleep|\bafter (a )?good (night|sleep)|\bslept well|\bsleep well/,
    )
  )
    split = 'slept_well'
  else if (
    has(
      t,
      /\b(day|days) (when )?i (win|won|lose|lost)\b|\bwon days\b|\blost days\b|\bwin days\b|\ba day i win\b/,
    )
  )
    split = 'won'
  else if (has(t, /\bnights? out\b/)) split = 'night_out'
  else {
    const h = habitIn(t, names)
    if (h && has(t, /\bdays? (when )?i\b|\bwhen i\b/)) {
      split = 'habit'
      habit = h
    } else if (has(t, TRAIN) || has(t, /\bgym\b/)) split = 'trained'
  }
  if (!split) return null
  const metric = metricOf(t.replace(/\b(train|trained|training)\b/g, ''), split)
  if (!metric) return null
  if (split === 'slept_well' && metric === 'sleep') return null
  return { kind: 'compare_days', period, metric, split, ...(habit ? { habit } : {}) }
}

/** "How much did I spend on Portugal?": a question naming the owner's tags. */
function tagIn(t: string, names: AskNames, today: string): Intent | null {
  const tags = mentioned(t, names.tags ?? [])
  if (tags.length === 0 || has(t, /\bafford\b|\bsav(e|ing)\b/)) return null
  // Read the rest without the tag, so "Goa March" is not a month and "Portugal trip" not a category.
  let rest = t
  for (const tag of tags) rest = rest.replace(tag.toLowerCase(), ' ')
  rest = ` ${rest
    .replace(/\b(trips?|holidays?|vacations?|tags?|tagged|travel)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `
  const avoidable = has(rest, /\bavoid(ed|able)?\b|\bunnecessary\b|\bwasted?\b/)
  const { search, categories } = moneyFilterIn(rest, names)
  const asks =
    has(rest, SPEND) ||
    has(rest, /\bhow much\b|\bexpensive\b|\bbudget\b|\btotal\b|\bcompared?\b|\bvs\.?\b/) ||
    avoidable
  // The name alone, or with a category, is a money question unless it is also a habit or a goal.
  const bare =
    rest.trim().split(' ').filter(Boolean).length <= 3 &&
    !has(rest, /\b(why|when|miss(ed)?|sleep|slept|train(ed)?|steps|goal)\b/) &&
    mentioned(t, [...names.habits, ...names.goals]).length === 0
  if (!asks && !bare) return null
  const period = periodFromWords(rest, today)
  const term = search ?? (categories ? null : searchTermIn(rest))
  return {
    kind: 'money_tag',
    tags,
    ...(period ? { period } : {}),
    ...(categories ? { categories } : {}),
    ...(term ? { term } : {}),
    ...(avoidable ? { avoidable } : {}),
  }
}

/** The intent for a question, or null when the device can't read it. */
export function parseQuestion(question: string, names: AskNames, today: string): Intent | null {
  const t = ` ${question
    .toLowerCase()
    .replace(/[?!.]+/g, ' ')
    .replace(/\s+/g, ' ')} `
  const words = periodFromWords(t, today)
  const p = (fallback: Period) => words ?? fallback

  // A week or a month in one card.
  if (
    has(
      t,
      /\bhow (was|did|is) (my|the|this|last) (week|month)\b|\breview (my|the|this|last) (week|month)\b|\bhow did last (week|month) go\b|\bmy week\b.*\bgo\b|\bweek in review\b|\bsum up (my|the|this|last) (week|month)\b/,
    )
  ) {
    const month = has(t, /\bmonth\b/)
    return {
      kind: 'review',
      period:
        words ?? (month ? thisMonth(today) : weekPeriod(today, has(t, /\blast week\b/) ? -1 : 0)),
    }
  }

  const tagged = tagIn(t, names, today)
  if (tagged) return tagged

  // Nights out.
  if (
    has(t, /\bnights? out\b/) &&
    has(t, /\bcost|spend|spent|price|money\b/) &&
    !has(t, /\bdays? i\b/)
  )
    return { kind: 'nights_out', period: p(lastDays(90, today)) }

  // Why habits get missed.
  const habit = habitIn(t, names)
  if (has(t, /\bcomes? with\b|\bgoes? with\b/) && has(t, /\bnight out|party\b/))
    return {
      kind: 'miss_reasons',
      period: p(lastDays(90, today)),
      missReason: 'night_out',
      along: true,
    }
  if (has(t, /\bafter i miss|\bday after (i )?miss|\bbad nights? hurt|\bwhat happens .* after\b/)) {
    const h = has(t, /\bbad nights?\b/)
      ? names.habits.find((n) => /sleep|recover|circadian|bed/i.test(n))
      : habit
    if (h) return { kind: 'miss_after', habit: h, period: p(lastDays(60, today)) }
  }
  if (
    has(
      t,
      /\b(why|what).*\bmiss|\breasons? (for|i) miss|\bkeeps? (breaking|stopping)|\bwhat (stops|breaks|gets in the way)|\bstop(s|ped)? my habits|\bsuffers? most\b|\bhow often did .* stop\b/,
    )
  ) {
    const missReason = REASON_WORDS.find(([re]) => re.test(t))?.[1]
    const bucket = missReason ? undefined : BUCKET_WORDS.find(([re]) => re.test(t))?.[1]
    return {
      kind: 'miss_reasons',
      period: p(lastDays(90, today)),
      ...(habit && !has(t, /\bmy habits\b|\ball (my )?habits\b|\bwhich habit\b/) ? { habit } : {}),
      ...(missReason ? { missReason } : {}),
      ...(bucket ? { bucket } : {}),
    }
  }

  // Weekends against weekdays, in money.
  if (
    has(t, /\bweek ?ends?\b/) &&
    (has(t, SPEND) || has(t, /\bexpensive\b/)) &&
    !has(t, /\b(this|last) week ?end\b/)
  )
    return { kind: 'money_weekends', period: p(lastDays(90, today)) }

  // Comparisons between kinds of days (money × training, sleep × won days...).
  const cmp = compareIn(t, names, p(lastDays(90, today)))
  if (cmp) return cmp

  // Money.
  if (has(t, /\bafford\b/)) {
    const amount = amountIn(t)
    if (amount)
      return {
        kind: 'afford',
        amount,
        ...(deadlineIn(t, today) ? { by: deadlineIn(t, today) } : {}),
      }
  }
  if (
    has(t, /\bsave\b|\bsaving\b/) &&
    has(t, /\bhow much|\bby\b|\beach month|\ba month|\bper month|\bto have\b/)
  ) {
    const amount = amountIn(t)
    const by = deadlineIn(t, today)
    return { kind: 'savings_target', ...(amount ? { amount } : {}), ...(by ? { by } : {}) }
  }
  if (has(t, /\bowe\b|\bcards?\b|\bdebt\b|\bcredit\b/) && !has(t, /\bspend|spent\b/))
    return { kind: 'cards_debt' }
  if (
    has(
      t,
      /\b(biggest|largest|top|most expensive)\b.*\b(expenses?|spends?|spending|purchases?|entries)\b/,
    )
  ) {
    const n = t.match(/\btop (\d{1,2})\b/)
    return {
      kind: 'money_top',
      period: p(thisMonth(today)),
      limit: n ? Math.min(10, Number(n[1])) : 5,
    }
  }
  if (
    has(t, /\b(what|why)\b.*\bexpensive\b/) ||
    has(t, /\bwhere (did|does|do|has|is) (all )?(of )?(my|the) money (go|gone|going)\b/)
  )
    return { kind: 'money_top', period: p(thisMonth(today)), limit: 3, share: true }
  if (has(t, /\bavoid(ed|able)?\b|\bunnecessary\b|\bwasted?\b/))
    return { kind: 'money_total', period: p(thisMonth(today)), avoidable: true, flow: 'spent' }
  if (has(t, /\bgo(ne)? over\b|\bwent over\b|\bover (budget|plan)\b|\boverspen[dt]\b/)) {
    const { search: _search, ...f } = moneyFilterIn(t, names)
    return { kind: 'money_total', period: p(thisMonth(today)), ...f, explain: true, flow: 'spent' }
  }
  const { search, ...money } = moneyFilterIn(t, names)
  const moneyish = has(t, SPEND) || has(t, /\bhow much\b/)
  if (has(t, /\bearn|earned|income|salary\b/) && has(t, /\bhow much|what did i\b/))
    return { kind: 'money_total', period: p(thisMonth(today)), flow: 'received' }
  // A bare name with a period ("petrol last month?") is a money question too, unless the word also
  // names something else in Delta (the gym).
  const bare =
    Boolean(money.categories || money.labels) &&
    !['gym'].includes(money.alias ?? '') &&
    t.trim().split(' ').length <= 7
  if (
    (moneyish || bare) &&
    has(t, /\bcompared?\b|\bvs\.?\b|\bversus\b|\bup\b|\bdown\b|\bmore than last\b/) &&
    !has(t, /\bdays?\b/)
  ) {
    const first = words ?? thisMonth(today)
    const second =
      first.from.endsWith('-01') && first.label !== 'Today'
        ? lastMonth(first.from)
        : previousPeriod(first)
    return {
      kind: 'money_compare',
      periods: [first, second],
      ...(money.categories ? { categories: money.categories } : {}),
      ...(money.labels ? { labels: money.labels } : {}),
    }
  }
  const term = search ?? (money.categories || money.labels ? null : searchTermIn(t))
  if (term && (moneyish || t.trim().split(' ').length <= 7))
    return { kind: 'money_search', period: p(thisMonth(today)), term }
  if ((moneyish && (money.categories || money.labels || has(t, SPEND))) || (bare && !has(t, TRAIN)))
    return { kind: 'money_total', period: p(thisMonth(today)), ...money, flow: 'spent' }

  // Habits and days.
  if (has(t, /\bwhich habits?\b|\ball (my )?habits\b|\bmy habits\b/)) {
    const sort = has(t, /\bbest|most consistent|strongest|most done\b/) ? 'best' : 'missed'
    return { kind: 'habits_all', period: p(thisMonth(today)), sort }
  }
  if (has(t, /\bdays?\b/) && has(t, /\b(won|win|lose|lost|winning)\b/))
    return { kind: 'days', period: p(thisMonth(today)) }
  if (habit && !has(t, TRAIN)) return { kind: 'habit_one', habit, period: p(lastDays(30, today)) }

  // Goals.
  if (has(t, /\bgoals?\b|\bon track\b|\bon pace\b/)) {
    const goal = mentioned(t, names.goals)[0]
    return { kind: 'goals', ...(goal ? { goal } : {}) }
  }

  // Training.
  if (has(t, /\bskip|miss(ed)?\b/) && (has(t, TRAIN) || has(t, /\bgym\b/)))
    return { kind: 'training_skips', period: p(lastDays(56, today)) }
  if (
    has(t, TRAIN) ||
    has(t, /\bgym\b|\bvolume\b|\bprs?\b|\bpersonal (best|record)s?\b|\brecords\b/)
  ) {
    const gym = mentioned(t, names.gyms)[0]
    return { kind: 'training', period: p(thisMonth(today)), ...(gym ? { gym } : {}) }
  }

  // Health, food, body, plan.
  let metric: HealthMetric | null = null
  if (has(t, /\bsleep|slept\b/)) metric = 'sleep'
  else if (has(t, /\bsteps?\b|\bactive (zone )?minutes\b|\bwalk(ed|ing)?\b/)) metric = 'steps'
  else if (has(t, /\bresting (heart|hr)\b|\bheart rate\b|\bhrv\b|\brecovery\b|\brecovered\b/))
    metric = 'heart'
  else if (has(t, /\bhealth\b|\bfitbit\b/)) metric = 'all'
  if (metric) return { kind: 'health', period: p(lastDays(7, today)), metric }
  if (has(t, /\bcalories|kcal|protein|macros?|carbs|eat|eating|ate|food log|diet\b/))
    return { kind: 'food', period: p(lastDays(7, today)) }
  if (has(t, /\bweight|weigh|body fat|fat percent|kg\b|\blighter|heavier\b/))
    return { kind: 'body', period: p(lastDays(30, today)) }
  if (has(t, /\bplan(s|ned)?\b|\bblocks?\b|\bnon-negotiables?\b/))
    return { kind: 'plan', period: p(weekPeriod(today, 0)) }
  return null
}
