import { describe, expect, it } from 'vitest'
import type { Answer, Intent } from './askTypes'
import { fixtureData, TODAY } from './askFixtures'
import { lastDays, lastMonth, thisMonth, weekPeriod } from './periods'
import { runIntent } from './run'

const data = fixtureData()
const run = (intent: Intent) => runIntent(intent, data, TODAY)
const factOf = (a: Answer, label: string) => a.facts.find((f) => f.label === label)?.value
const month = thisMonth(TODAY)

describe('every answer says where its numbers came from', () => {
  const intents: Intent[] = [
    { kind: 'money_total', period: month, categories: ['Food'] },
    { kind: 'money_compare', periods: [month, lastMonth(TODAY)], categories: ['Food'] },
    { kind: 'money_top', period: month, limit: 3 },
    { kind: 'money_top', period: month, limit: 3, share: true },
    { kind: 'money_search', period: month, term: 'secret' },
    { kind: 'money_weekends', period: month },
    { kind: 'cards_debt' },
    { kind: 'savings_target', amount: 50000, by: '2027-03-31' },
    { kind: 'habit_one', habit: 'Gym', period: month },
    { kind: 'habits_all', period: month, sort: 'missed' },
    { kind: 'days', period: month },
    { kind: 'miss_reasons', period: month },
    { kind: 'miss_after', habit: 'Gym', period: month },
    { kind: 'review', period: weekPeriod(TODAY) },
    { kind: 'nights_out', period: month },
    { kind: 'goals' },
    { kind: 'training', period: month },
    { kind: 'training_skips', period: lastDays(56, TODAY) },
    { kind: 'health', period: month, metric: 'all' },
    { kind: 'food', period: month },
    { kind: 'body', period: month },
    { kind: 'plan', period: month },
    { kind: 'compare_days', period: month, metric: 'spend', split: 'trained' },
  ]
  for (const intent of intents)
    it(intent.kind, () => {
      const a = run(intent)
      expect(a.kind).toBe(intent.kind)
      expect(a.source).toMatch(/^From /)
      expect(a.headline).not.toMatch(/NaN|undefined|null/)
      for (const f of a.facts) expect(Number.isFinite(f.value)).toBe(true)
    })
})

describe('money', () => {
  it('totals a category', () => {
    const a = run({ kind: 'money_total', period: month, categories: ['Food'] })
    expect(a.headline).toBe('Food: ₹5,400 · This month')
    expect(a.source).toBe('From 18 entries · 1–19 Dec')
  })
  it('counts avoidable spend, leaving money tracked apart out', () => {
    const a = run({ kind: 'money_total', period: month, avoidable: true })
    expect(factOf(a, 'Avoidable total')).toBe(3800)
    expect(a.notes.join(' ')).toMatch(/Loan EMI/)
    expect(factOf(a, 'All spending')).toBe(5400 + 3500 + 1500)
  })
  it('says how many payments were avoidable, and how many of those were small', () => {
    const extra = fixtureData()
    extra.transactions = extra.transactions.map((t) =>
      t.date === '2026-12-02' ? { ...t, amount: 5_000, labels: ['Unnecessary'] } : t,
    )
    const a = runIntent({ kind: 'money_total', period: month, avoidable: true }, extra, TODAY)
    const small = a.rows.find((r) => r.label === 'Under ₹200')
    expect(small?.value).toBe('1')
    expect(a.rows.find((r) => r.label === 'Payments')?.value).toMatch(/^\d+ of 21$/)
  })
  it('finds spending by a word in the place or note, and says when there is none', () => {
    const extra = fixtureData()
    const like = extra.transactions.find((t) => t.categoryId === 'c-food')!
    extra.transactions = [
      ...extra.transactions,
      { ...like, id: 'b1', date: '2026-12-03', amount: 30_000, note: 'Biryani house', labels: [] },
      { ...like, id: 'b2', date: '2026-12-04', amount: 20_000, note: 'Lunch biryani', labels: [] },
      { ...like, id: 'b3', date: '2026-11-04', amount: 90_000, note: 'Biryani house', labels: [] },
    ]
    const ask = (term: string) =>
      runIntent({ kind: 'money_search', period: month, term }, extra, TODAY)
    expect(ask('biryani').headline).toBe('Biryani: ₹500 · This month')
    expect(ask('biryani').rows.map((r) => [r.label, r.value, r.local])).toEqual([
      ['Biryani house', '₹300', true],
      ['Lunch biryani', '₹200', true],
    ])
    expect(JSON.stringify(ask('biryani').facts)).not.toMatch(/house|Lunch/)
    expect(ask('sushi').headline).toBe('No entry says “sushi” · This month')
  })
  it('compares a weekend day with a weekday, over the days that have entries', () => {
    const extra = fixtureData()
    const like = extra.transactions.find((t) => t.categoryId === 'c-food')!
    // 5 and 6 Dec 2026 are a weekend; the week before it is five weekdays.
    extra.transactions = [
      { ...like, id: 'w1', date: '2026-12-05', amount: 100_000 },
      { ...like, id: 'w2', date: '2026-12-06', amount: 60_000 },
      { ...like, id: 'w3', date: '2026-12-01', amount: 40_000 },
      { ...like, id: 'w4', date: '2026-12-04', amount: 40_000 },
      { ...like, id: 'w5', date: '2026-12-02', amount: 900_000, categoryId: 'c-emi' },
    ]
    const a = runIntent(
      { kind: 'money_weekends', period: { from: '2026-09-20', to: '2026-12-06', label: 'x' } },
      extra,
      TODAY,
    )
    expect(a.headline).toBe('Weekends cost you ₹800 a day, weekdays ₹200')
    expect(factOf(a, 'Weekdays')).toBe(4)
  })
  it('what made it expensive: the top few and their share', () => {
    const a = run({ kind: 'money_top', period: month, limit: 3, share: true })
    expect(a.headline).toBe('₹5,000 went on just 3 payments · This month')
    expect(a.notes[0]).toBe('That is 48% of the ₹10,400 spent.')
  })
  it('a payment with no label still counts under one its name says', () => {
    const extra = fixtureData()
    const fuel = extra.transactions.find((t) => t.categoryId === 'c-tr')!
    extra.transactions.push({ ...fuel, id: 'f2', amount: 50_000, note: 'HPCL pump', labels: [] })
    const a = runIntent(
      {
        kind: 'money_total',
        period: month,
        categories: ['Transport'],
        labels: ['Fuel'],
        alias: 'petrol',
      },
      extra,
      TODAY,
    )
    expect(a.headline).toBe('Petrol: ₹2,000 · This month')
  })
  it('explains going over plan', () => {
    const a = run({ kind: 'money_total', period: month, categories: ['Food'], explain: true })
    expect(a.headline).toMatch(/₹2,400 over plan/)
    expect(factOf(a, 'Over plan by')).toBe(2400)
  })
  it('resolves a label inside a category', () => {
    const a = run({
      kind: 'money_total',
      period: month,
      categories: ['Transport'],
      labels: ['Fuel'],
      alias: 'petrol',
    })
    expect(a.headline).toBe('Petrol: ₹1,500 · This month')
  })
  it('compares two periods', () => {
    const a = run({
      kind: 'money_compare',
      periods: [month, lastMonth(TODAY)],
      categories: ['Food'],
    })
    expect(a.headline).toMatch(/up ₹1,400 \(35%\)/)
  })
  it('keeps notes and card names out of the facts', () => {
    const top = run({ kind: 'money_top', period: month, limit: 3 })
    expect(top.rows.every((r) => r.local)).toBe(true)
    expect(JSON.stringify(top.facts)).not.toMatch(/Hopyard|Burgerhouse/)
    const cards = run({ kind: 'cards_debt' })
    expect(cards.headline).toBe('You owe ₹12,000 on 1 card')
    expect(cards.facts).toEqual([])
  })
  it('works out a monthly saving', () => {
    const a = run({ kind: 'savings_target', amount: 50000, by: '2027-03-31' })
    expect(factOf(a, 'Months left')).toBe(3)
    expect(factOf(a, 'Needed a month')).toBe(16667)
  })
  it('costs nights out against other days', () => {
    const a = run({ kind: 'nights_out', period: month })
    expect(factOf(a, 'Nights out')).toBe(2)
    expect(a.notes).toContain('A pattern, not proof.')
    expect(a.notes).toContain('Few days, so this is thin.')
  })
})

describe('habits and days', () => {
  it('one habit', () => {
    const a = run({ kind: 'habit_one', habit: 'Gym', period: month })
    expect(factOf(a, 'Days due')).toBe(19)
    expect(factOf(a, 'Days done')).toBe(9)
  })
  it('days won and lost', () => {
    const a = run({ kind: 'days', period: month })
    expect(a.headline).toBe('Won 9, lost 9 · This month')
  })
  it('why a habit was missed, by main reason with the also reasons', () => {
    const a = run({ kind: 'miss_reasons', period: month, habit: 'Gym' })
    expect(a.headline).toMatch(
      /^You missed Gym on 9 of 19 days: 9 because you worked late \(slept badly also played a part every time\)/,
    )
    expect(a.notes).toContain('A pattern, not proof.')
    expect(a.days?.[0]?.note).toBeDefined()
    expect(JSON.stringify(a.rows) + JSON.stringify(a.facts) + a.headline).not.toMatch(/boss yelled/)
  })
  it('counts misses with no reason said apart', () => {
    const extra = fixtureData()
    extra.days = extra.days.map((d) =>
      d.date === '2026-12-02'
        ? {
            ...d,
            misses: [
              ...d.misses,
              { kind: 'habit' as const, refId: 'h-zen', reason: 'unsaid' as const },
            ],
          }
        : d,
    )
    const a = runIntent({ kind: 'miss_reasons', period: month }, extra, TODAY)
    expect(factOf(a, 'Misses with no reason said')).toBe(1)
    expect(a.rows?.some((r) => r.label === 'Not said' && r.value === '1')).toBe(true)
    expect(a.headline).toMatch(/1 with no reason said counted apart/)
  })
  it('what comes with a night out', () => {
    const a = run({ kind: 'miss_reasons', period: month, missReason: 'night_out', along: true })
    expect(a.headline).toMatch(/Night out or party was the only reason/)
  })
  it('the day after a missed habit', () => {
    const a = run({ kind: 'miss_after', habit: 'Gym', period: month })
    expect(a.notes).toContain('A pattern, not proof.')
  })
})

describe('Delta areas', () => {
  it('training', () => {
    const a = run({ kind: 'training', period: month })
    expect(a.headline).toBe('9 workouts, 45,000 kg lifted, 2 PRs · This month')
  })
  it('training skips by weekday', () => {
    const a = run({ kind: 'training_skips', period: lastDays(21, TODAY) })
    expect(a.headline).toMatch(/^You skip \w+days most/)
  })
  it('health', () => {
    const sleep = run({ kind: 'health', period: weekPeriod(TODAY), metric: 'sleep' })
    expect(sleep.headline).toMatch(/a night on average/)
    const steps = run({ kind: 'health', period: month, metric: 'steps' })
    expect(factOf(steps, 'Days at the steps goal')).toBe(9)
  })
  it('food against goals', () => {
    const a = run({ kind: 'food', period: month })
    expect(factOf(a, 'Days logged')).toBe(18)
    expect(factOf(a, 'Days at the protein goal')).toBe(0)
  })
  it('body', () => {
    const a = run({ kind: 'body', period: month })
    expect(a.headline).toMatch(/^Down 1.0 kg/)
  })
  it('goals send percentages only', () => {
    const a = run({ kind: 'goals' })
    expect(a.headline).toBe('Emergency fund: 40% (should be 50% by now), behind')
    expect(a.facts.map((f) => f.unit)).toEqual(['%', '%'])
  })
  it('plan', () => {
    const a = run({ kind: 'plan', period: month })
    // Gym was missed on the 17th, so that habit block isn't done.
    expect(a.headline).toBe('2 of 3 planned blocks done · This month')
  })
})

describe('across areas', () => {
  it('spend on days trained against not', () => {
    const a = run({ kind: 'compare_days', period: month, metric: 'spend', split: 'trained' })
    expect(factOf(a, 'Days you trained: days')).toBe(9)
    expect(a.notes).toContain('A pattern, not proof.')
  })
  it('sleep against won days', () => {
    const a = run({ kind: 'compare_days', period: month, metric: 'won', split: 'slept_well' })
    // 7 h 30 nights fall on odd dates, which are the lost days.
    expect(factOf(a, 'After 7 h sleep or more: days won')).toBe(0)
    expect(factOf(a, 'After less than 7 h: days won')).toBe(100)
  })
  it('reviews a week across every area', () => {
    const a = run({ kind: 'review', period: weekPeriod(TODAY) })
    expect(a.headline).toMatch(/^Won 3, lost 2 · ₹1,500 spent · 3 workouts · This week/)
    expect(a.rows.filter((r) => r.heading).map((r) => r.label)).toEqual([
      'Habits and days',
      'Money',
      'Training',
      'Health and food',
    ])
  })
})

describe('tags', () => {
  const trip = fixtureData()
  const like = trip.transactions.find((t) => t.categoryId === 'c-food')!
  const pay = (id: string, date: string, amount: number, over: object = {}) => ({
    ...like,
    id,
    date,
    amount,
    labels: [],
    note: 'Noodle place',
    ...over,
  })
  trip.settings = {
    moneyTags: [
      { name: 'Portugal', from: '2026-12-05', to: '2026-12-08', createdAt: '' },
      { name: 'Wedding', createdAt: '' },
    ],
  }
  trip.transactions = [
    pay('early', '2026-10-01', 200_000, { categoryId: null, labels: ['#Portugal'] }),
    pay('a', '2026-12-05', 30_000),
    pay('b', '2026-12-08', 50_000, { labels: ['Unnecessary'], note: 'Rooftop' }),
    pay('off', '2026-12-08', 70_000, { labels: ['-#Portugal'] }),
    pay('gift', '2026-12-10', 10_000, { labels: ['#Wedding'] }),
  ]
  const ask = (over: object = {}) =>
    runIntent({ kind: 'money_tag', tags: ['Portugal'], ...over } as Intent, trip, TODAY)

  it('adds up everything the tag carries, whenever it was paid', () => {
    const a = ask()
    expect(a.headline).toBe('Portugal: ₹2,800')
    expect(a.source).toMatch(/^From 3 entries/)
    expect(a.rows.map((r) => [r.label, r.value])).toEqual([
      ['No category', '₹2,000'],
      ['Food', '₹800'],
      ['A day away', '₹200'],
    ])
    expect(a.link?.to).toBe('/money/tag/portugal')
  })
  it('narrows by period, category, word and Avoidable', () => {
    expect(ask({ period: month }).headline).toBe('Portugal: ₹800 · This month')
    expect(ask({ categories: ['Food'] }).headline).toBe('Portugal (Food): ₹800')
    expect(ask({ term: 'noodles' }).headline).toBe('Portugal (noodles): ₹2,300')
    expect(ask({ avoidable: true }).headline).toBe('Portugal (avoidable): ₹500')
    expect(ask({ avoidable: true }).rows[0]).toMatchObject({ value: '1 of 3' })
  })
  it('sets two tags side by side, and says when one is gone', () => {
    expect(ask({ tags: ['Portugal', 'Wedding'] }).headline).toBe('Portugal: ₹2,800 · Wedding: ₹100')
    expect(ask({ tags: ['Oslo'] }).headline).toBe('That tag is gone.')
  })
  it('keeps the tag’s name and the notes out of the facts', () => {
    const text = JSON.stringify([ask().facts, ask({ tags: ['Portugal', 'Wedding'] }).facts])
    expect(text).not.toMatch(/Portugal|Wedding|Noodle|Rooftop/)
  })
})
