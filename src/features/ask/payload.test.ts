import { describe, expect, it } from 'vitest'
import { askQuestion, NEEDS_KEY, thinkItThrough, type Generate } from './ask'
import type { Intent } from './askTypes'
import { fixtureData, SECRETS, TODAY } from './askFixtures'
import { namesFromData } from './names'
import {
  buildPlanPayload,
  buildReasonPayload,
  cleanIntent,
  cleanReasoning,
  type Payload,
} from './payload'
import { thisMonth, weekPeriod } from './periods'
import { leaksPrivate, privateNames, withoutPrivate } from './privacy'
import { runIntent } from './run'

const data = fixtureData()
const month = thisMonth(TODAY)

/** Everything that must never be in a payload. */
const FORBIDDEN = [
  SECRETS.foodNote,
  SECRETS.barNote,
  SECRETS.fuelNote,
  SECRETS.logNote,
  SECRETS.missNote,
  SECRETS.card,
  SECRETS.bank,
  SECRETS.key,
  'Burgerhouse',
  'Hopyard',
  'Rohan',
  'Priya',
]
function expectClean(payload: Payload) {
  const text = JSON.stringify(payload)
  for (const s of FORBIDDEN) expect(text).not.toContain(s)
  expect(leaksPrivate(payload, privateNames(data))).toBe(false)
}

/** A fake Gemini that records every payload and answers from a script. */
function fake(answers: unknown[]): { generate: Generate; sent: Payload[] } {
  const sent: Payload[] = []
  return {
    sent,
    generate: async (p) => {
      sent.push(p)
      return answers.shift()
    },
  }
}

describe('reading a question sends names only', () => {
  it('has no amounts, notes, accounts or private habits', () => {
    const p = buildPlanPayload('What should I cut?', TODAY, namesFromData(data))
    expectClean(p)
    expect(p.user).toContain('"Gym"')
    expect(p.user).not.toMatch(/\b(30000|5400|200000)\b/)
  })
  it('never has the money tags, as names or as labels', () => {
    const trip = fixtureData()
    trip.settings = { moneyTags: [{ name: 'Portugal', createdAt: '' }] }
    trip.transactions = trip.transactions.map((t) => ({ ...t, labels: ['#Portugal'] }))
    expect(namesFromData(trip, true).tags).toEqual(['Portugal'])
    const p = buildPlanPayload('What should I cut?', TODAY, namesFromData(trip))
    expect(JSON.stringify(p)).not.toContain('Portugal')
  })
  it('private habits are only in the device-side names', () => {
    expect(namesFromData(data).habits).toEqual(['Gym', 'Read'])
    expect(namesFromData(data, true).habits).toContain('Quiet Time')
  })
})

describe('thinking it through sends totals only', () => {
  const intents: Intent[] = [
    { kind: 'money_total', period: month, avoidable: true },
    { kind: 'money_total', period: month, categories: ['Food'], explain: true },
    { kind: 'money_top', period: month, limit: 10 },
    { kind: 'money_top', period: month, limit: 3, share: true },
    { kind: 'money_search', period: month, term: 'secret' },
    { kind: 'money_weekends', period: month },
    { kind: 'cards_debt' },
    { kind: 'habits_all', period: month, sort: 'missed' },
    { kind: 'miss_reasons', period: month },
    { kind: 'nights_out', period: month },
    { kind: 'review', period: weekPeriod(TODAY) },
    { kind: 'review', period: month },
    { kind: 'training', period: month },
    { kind: 'health', period: month, metric: 'all' },
    { kind: 'food', period: month },
    { kind: 'body', period: month },
    { kind: 'goals' },
    { kind: 'compare_days', period: month, metric: 'spend', split: 'trained' },
    { kind: 'compare_days', period: month, metric: 'won', split: 'slept_well' },
  ]
  for (const intent of intents)
    it(`${intent.kind}${'metric' in intent ? ` ${intent.metric}` : ''}: no notes, merchants, accounts, key or private habit`, () => {
      const answer = runIntent(intent, withoutPrivate(data), TODAY)
      expectClean(buildReasonPayload('How was it?', TODAY, answer))
    })

  it('a goal linked to an account sends percentages, not amounts', () => {
    const p = buildReasonPayload('goals?', TODAY, runIntent({ kind: 'goals' }, data, TODAY))
    expect(p.user).toContain('Emergency fund percent done: 40 %')
    expect(p.user).not.toMatch(/₹/)
  })
})

describe('askQuestion', () => {
  it('answers on the device without a key and says when a question needs one', async () => {
    const r = await askQuestion('How much did I spend on food this month?', data, TODAY)
    expect(r.via).toBe('device')
    expect(r.answer.headline).toBe('Food: ₹5,400 · This month')
    expect(r.canReason).toBe(false)
    const hard = await askQuestion('Should I buy a new phone?', data, TODAY)
    expect(hard.answer.headline).toBe(NEEDS_KEY)
  })

  it('never calls Gemini for a question the device can read', async () => {
    const g = fake([])
    const r = await askQuestion('How was my week?', data, TODAY, g.generate)
    expect(g.sent).toHaveLength(0)
    expect(r.canReason).toBe(true)
  })

  it('sends names only when Gemini reads the question, and checks what comes back', async () => {
    const g = fake([
      {
        kind: 'money_total',
        categories: ['Food', 'Made up'],
        period: { from: '2026-12-01', to: '2027-01-31', label: 'This month' },
      },
    ])
    const r = await askQuestion('Quanto ho speso per il cibo?', data, TODAY, g.generate)
    expect(g.sent).toHaveLength(1)
    expectClean(g.sent[0]!)
    expect(r.via).toBe('gemini')
    expect(r.intent).toMatchObject({
      kind: 'money_total',
      categories: ['Food'],
      period: { to: TODAY },
    })
  })

  it('a private habit is answered on the device only, with no Gemini call at all', async () => {
    const g = fake([])
    const r = await askQuestion('What keeps breaking Quiet Time?', data, TODAY, g.generate)
    expect(g.sent).toHaveLength(0)
    expect(r.privateHabit).toBe('Quiet Time')
    expect(r.note).toBe('Answered on this device · nothing about Quiet Time was sent')
    expect(r.canReason).toBe(false)
    const unreadable = await askQuestion('Quiet Time, thoughts?', data, TODAY, g.generate)
    expect(g.sent).toHaveLength(0)
    expect(unreadable.privateHabit).toBe('Quiet Time')
  })

  it('Think it through counts facts without the private habit and cuts invented numbers', async () => {
    const g = fake([
      {
        summary:
          'You won 9 days and lost 9. You also spent 99999 on nothing. A pattern, not proof.',
        followUps: ['Why did I miss Gym?'],
      },
    ])
    const first = await askQuestion(
      'Which habit did I miss most this month?',
      data,
      TODAY,
      g.generate,
    )
    expect(first.answer.rows.some((r) => r.label === 'Quiet Time')).toBe(true)
    const r = await thinkItThrough(first, data, TODAY, g.generate)
    expect(g.sent).toHaveLength(1)
    expectClean(g.sent[0]!)
    expect(g.sent[0]!.user).not.toContain('Quiet Time')
    expect(r.reasoning && 'summary' in r.reasoning && r.reasoning.summary).toBe(
      'You won 9 days and lost 9. A pattern, not proof.',
    )
    expect(r.reasoning && 'shared' in r.reasoning && r.reasoning.shared).toMatch(
      /private habit left out/,
    )
  })

  it('reports quota and offline plainly and keeps the figures', async () => {
    const r = await askQuestion('How was my week?', data, TODAY, async () => {
      throw new Error("Gemini's free limit is used up for now. It resets daily.")
    })
    const t = await thinkItThrough(r, data, TODAY, async () => {
      throw new Error("Gemini's free limit is used up for now. It resets daily.")
    })
    expect(t.answer.headline).toMatch(/^Won 3/)
    expect(t.reasoning).toEqual({
      error: "Gemini's free limit is used up for now. It resets daily.",
    })
  })
})

describe('cleanIntent', () => {
  const names = namesFromData(data)
  it('drops unknown names, private habits and future periods', () => {
    expect(cleanIntent({ kind: 'habit_one', habit: 'Quiet Time', period: month }, names, TODAY).kind).toBe(
      'unknown',
    )
    expect(
      cleanIntent(
        { kind: 'days', period: { from: '2027-01-01', to: '2027-01-31', label: 'x' } },
        names,
        TODAY,
      ).kind,
    ).toBe('unknown')
    expect(cleanIntent({ kind: 'launch_rockets' }, names, TODAY).kind).toBe('unknown')
    expect(
      cleanIntent(
        { kind: 'compare_days', metric: 'spend', split: 'trained', period: month },
        names,
        TODAY,
      ),
    ).toMatchObject({ kind: 'compare_days' })
  })
})

describe('cleanReasoning', () => {
  it('keeps sentences whose numbers are in the facts, small counts and years', () => {
    const facts = [{ label: 'Spent', value: 5400, unit: '₹' }]
    const r = cleanReasoning(
      { summary: 'You spent ₹5,400 in 2026. That is 3 categories. You should spend 1200 less.' },
      facts,
    )
    expect(r?.summary).toBe('You spent ₹5,400 in 2026. That is 3 categories.')
    expect(r?.dropped).toBe(1)
    expect(cleanReasoning({ summary: 'Only 777.' }, facts)).toBeNull()
  })
})
