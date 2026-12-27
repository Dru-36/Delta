import { describe, expect, it } from 'vitest'
import { fixtureData, TODAY } from './askFixtures'
import { namesFromData } from './names'
import { amountIn, deadlineIn, parseQuestion } from './parse'
import { periodFromWords, weekPeriod } from './periods'

const names = namesFromData(fixtureData(), true)
const parse = (q: string) => parseQuestion(q, names, TODAY)

describe('periods from words', () => {
  it('reads this and last month, weeks, month names and last N days', () => {
    expect(periodFromWords('last month', TODAY)).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(periodFromWords('this month', TODAY)).toMatchObject({ from: '2026-12-01', to: TODAY })
    expect(periodFromWords('this week', TODAY)).toMatchObject({ from: '2026-12-14', to: TODAY })
    expect(periodFromWords('last week', TODAY)).toMatchObject({
      from: '2026-12-07',
      to: '2026-12-13',
    })
    expect(periodFromWords('in november', TODAY)).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
    })
    expect(periodFromWords('last 10 days', TODAY)).toMatchObject({ from: '2026-12-10', to: TODAY })
    expect(periodFromWords('what may happen', TODAY)).toBeNull()
  })
  it('caps the current week at today', () => {
    expect(weekPeriod(TODAY).to).toBe(TODAY)
  })
})

describe('amounts and deadlines', () => {
  it('reads rupees, k and lakh', () => {
    expect(amountIn('save ₹50,000 by March')).toBe(50000)
    expect(amountIn('a 30k laptop')).toBe(30000)
    expect(amountIn('1 lakh')).toBe(100000)
  })
  it('reads the next such month end', () => {
    expect(deadlineIn('by March', TODAY)).toBe('2027-03-31')
  })
})

describe('parseQuestion: Arc question types', () => {
  it('week and month reviews', () => {
    expect(parse('How was my week?')).toMatchObject({
      kind: 'review',
      period: { from: '2026-12-14' },
    })
    expect(parse('Review my month')).toMatchObject({
      kind: 'review',
      period: { from: '2026-12-01' },
    })
    expect(parse('How did last week go?')).toMatchObject({
      kind: 'review',
      period: { from: '2026-12-07' },
    })
  })
  it('avoidable spend and why over', () => {
    expect(parse('How much could I have avoided this month?')).toMatchObject({
      kind: 'money_total',
      avoidable: true,
    })
    expect(parse('Why did I go over on Food this month?')).toMatchObject({
      kind: 'money_total',
      categories: ['Food'],
      explain: true,
    })
  })
  it('nights out', () => {
    expect(parse('What do nights out cost me?')).toMatchObject({ kind: 'nights_out' })
  })
  it('why I missed a habit, by habit, by reason and what comes with it', () => {
    expect(parse('Why did I miss Gym this month?')).toMatchObject({
      kind: 'miss_reasons',
      habit: 'Gym',
    })
    expect(parse("What's my biggest reason for missing habits?")).toMatchObject({
      kind: 'miss_reasons',
    })
    expect(parse('How often did work stop my habits?')).toMatchObject({
      kind: 'miss_reasons',
      bucket: 'work',
    })
    expect(parse('What usually comes with a night out?')).toMatchObject({
      kind: 'miss_reasons',
      missReason: 'night_out',
      along: true,
    })
    expect(parse('What happens to my habits after I miss Gym?')).toMatchObject({
      kind: 'miss_after',
      habit: 'Gym',
    })
  })
  it('a private habit is still read on the device', () => {
    expect(parse('What keeps breaking Quiet Time?')).toMatchObject({ kind: 'miss_reasons', habit: 'Quiet Time' })
    expect(parse('How consistent have I been with Quiet Time?')).toMatchObject({
      kind: 'habit_one',
      habit: 'Quiet Time',
    })
  })
  it('money totals by category, everyday word and label', () => {
    expect(parse('How much did I spend on food last month?')).toMatchObject({
      kind: 'money_total',
      categories: ['Food'],
      period: { from: '2026-11-01' },
    })
    expect(parse('petrol this month?')).toMatchObject({
      kind: 'money_total',
      categories: ['Transport'],
      labels: ['Fuel'],
      alias: 'petrol',
    })
    expect(parse('How much on alcohol?')).toMatchObject({
      kind: 'money_total',
      categories: ['Alcohol'],
    })
  })
  it('a thing or place without a category of its own is searched for by name', () => {
    expect(parse('What did biryani cost me this month?')).toMatchObject({
      kind: 'money_search',
      term: 'biryani',
      period: { from: '2026-12-01' },
    })
    expect(parse('How much did I spend on birthday cake last month?')).toMatchObject({
      kind: 'money_search',
      term: 'birthday cake',
      period: { from: '2026-11-01' },
    })
    expect(parse('How much did I spend at blue door in the last 10 days?')).toMatchObject({
      kind: 'money_search',
      term: 'blue door',
      period: { from: '2026-12-10' },
    })
    // One shop, not every delivery.
    expect(parse('How much on swiggy this month?')).toMatchObject({
      kind: 'money_search',
      term: 'swiggy',
    })
  })
  it('a question about all spending is never a search', () => {
    for (const q of [
      'How much did I spend this month?',
      'How much did I spend in November?',
      'What did this month cost me?',
      'How much do I spend on average?',
      'How much money did I spend in the last 10 days?',
    ])
      expect(parse(q)).toMatchObject({ kind: 'money_total' })
  })
  it('weekends, what made it expensive, avoidable', () => {
    expect(parse('Do weekends cost me more?')).toMatchObject({ kind: 'money_weekends' })
    expect(parse('How much do I spend on weekends vs weekdays?')).toMatchObject({
      kind: 'money_weekends',
    })
    expect(parse('What made this month expensive?')).toMatchObject({
      kind: 'money_top',
      limit: 3,
      share: true,
    })
    expect(parse('How much was avoidable this month?')).toMatchObject({
      kind: 'money_total',
      avoidable: true,
    })
  })
  it('reads older category words once the categories have their new names', () => {
    const merged = {
      ...names,
      categories: [
        { name: 'Health & self-care', labels: [] },
        { name: 'Shopping', labels: [] },
        { name: 'Groceries', labels: [] },
      ],
    }
    const now = (q: string) => parseQuestion(q, merged, TODAY)
    expect(now('groceries last month?')).toMatchObject({ categories: ['Groceries'] })
    expect(now('How much on shopping?')).toMatchObject({ categories: ['Shopping'] })
    // Clothes are now one part of Shopping, so the whole category would be too much.
    expect(now('How much on clothes?')).toMatchObject({ kind: 'money_search', term: 'clothes' })
  })
  it('comparisons, biggest entries, cards, savings', () => {
    expect(parse('Is Food up compared with last month?')).toMatchObject({
      kind: 'money_compare',
      categories: ['Food'],
    })
    expect(parse('What were my biggest expenses this month?')).toMatchObject({
      kind: 'money_top',
      limit: 5,
    })
    expect(parse('How much do I owe on my cards?')).toEqual({ kind: 'cards_debt' })
    expect(parse('How much should I save each month to have ₹50,000 by March?')).toMatchObject({
      kind: 'savings_target',
      amount: 50000,
      by: '2027-03-31',
    })
    expect(parse('Can I afford a ₹30,000 laptop by February?')).toMatchObject({
      kind: 'afford',
      amount: 30000,
    })
  })
  it('habits, days and goals', () => {
    expect(parse('Which habit did I miss most this month?')).toMatchObject({
      kind: 'habits_all',
      sort: 'missed',
    })
    expect(parse('How many days did I win in November?')).toMatchObject({
      kind: 'days',
      period: { from: '2026-11-01' },
    })
    expect(parse('How are my goals going?')).toEqual({ kind: 'goals' })
    expect(parse('Am I on track for Emergency fund?')).toEqual({
      kind: 'goals',
      goal: 'Emergency fund',
    })
  })
})

describe('parseQuestion: Delta areas and cross-area', () => {
  it('training', () => {
    expect(parse('How did training go this month?')).toMatchObject({ kind: 'training' })
    expect(parse('How many PRs at Cult Riverside?')).toMatchObject({
      kind: 'training',
      gym: 'Cult Riverside',
    })
    expect(parse('Which days do I skip training?')).toMatchObject({ kind: 'training_skips' })
  })
  it('health, food, body, plan', () => {
    expect(parse('How did I sleep this week?')).toMatchObject({ kind: 'health', metric: 'sleep' })
    expect(parse('How many steps last week?')).toMatchObject({ kind: 'health', metric: 'steps' })
    expect(parse("How's my resting heart rate?")).toMatchObject({ kind: 'health', metric: 'heart' })
    expect(parse('Am I hitting my protein this week?')).toMatchObject({ kind: 'food' })
    expect(parse('How is my weight trending?')).toMatchObject({ kind: 'body' })
    expect(parse('Did I stick to my plan this week?')).toMatchObject({ kind: 'plan' })
  })
  it('compares kinds of days', () => {
    expect(parse("Do I spend more on days I don't train?")).toMatchObject({
      kind: 'compare_days',
      metric: 'spend',
      split: 'trained',
    })
    expect(parse('How does sleep affect my won days?')).toMatchObject({
      kind: 'compare_days',
      metric: 'won',
      split: 'slept_well',
    })
    expect(parse('Do I spend less on days I go to the gym?')).toMatchObject({
      kind: 'compare_days',
      metric: 'spend',
      split: 'habit',
      habit: 'Gym',
    })
    expect(parse('How much do I spend on a day I win compared with a day I lose?')).toMatchObject({
      kind: 'compare_days',
      metric: 'spend',
      split: 'won',
    })
  })
  it('returns null for what it cannot read', () => {
    expect(parse('Should I buy a new phone?')).toBeNull()
    expect(parse('Tell me a joke')).toBeNull()
  })
})

describe('parseQuestion: tags', () => {
  const tagged = { ...names, tags: ['Portugal', 'Sri Lanka', 'Goa March'] }
  const ask = (q: string) => parseQuestion(q, tagged, TODAY)

  it('counts the whole tag unless a period is named', () => {
    for (const q of [
      'How much did I spend on Portugal?',
      'What did Portugal cost me',
      'portugal trip',
      'How much was my Portugal vacation?',
      'What did I spend on Goa March?',
    ]) {
      const intent = ask(q)
      expect(intent, q).toMatchObject({ kind: 'money_tag' })
      expect(intent, q).not.toHaveProperty('period')
      expect(intent, q).not.toHaveProperty('categories')
      expect(intent, q).not.toHaveProperty('term')
    }
    expect(ask('Portugal this month')).toMatchObject({
      kind: 'money_tag',
      period: { from: '2026-12-01' },
    })
  })
  it('narrows to a category or what was avoidable, and compares two', () => {
    expect(ask('How much did I spend on food in Portugal?')).toMatchObject({
      tags: ['Portugal'],
      categories: ['Food'],
    })
    expect(ask('How much of Portugal was avoidable?')).toMatchObject({ avoidable: true })
    expect(ask('Did Portugal cost more than Sri Lanka?')).toMatchObject({
      tags: expect.arrayContaining(['Portugal', 'Sri Lanka']),
    })
  })
  it('leaves other questions alone', () => {
    expect(ask('Can I afford Portugal for ₹80,000?')).toMatchObject({ kind: 'afford' })
    expect(parse('How much did I spend on Portugal?')).toMatchObject({ kind: 'money_search' })
  })
})
