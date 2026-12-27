import { describe, expect, it } from 'vitest'
import { allLabels, entryLabel, labelsForCategory } from './labels'
import {
  earlierPayments,
  hasTag,
  labelsWithTag,
  readHashtags,
  relabelTag,
  taggedEntries,
  tagProblem,
  tagSummary,
  untaggedCategories,
} from './tags'
import type { Category, MoneyTag, Transaction } from './types'

const cat = (name: string): Category => ({
  id: name,
  name,
  monthlyBudget: 0,
  color: '',
  createdAt: '',
})
const CATS = [
  'Food',
  'Trips',
  'Transport',
  'House bills',
  'Subscriptions & memberships',
  'Loan EMI',
].map(cat)
let n = 0
const pay = (
  date: string,
  amount: number,
  categoryId: string | null,
  over: Partial<Transaction> = {},
): Transaction => ({
  id: `t${(n += 1)}`,
  date,
  amount,
  kind: 'expense',
  accountId: 'a',
  counterpartAccountId: null,
  categoryId,
  note: '',
  createdAt: `${date}T10:00:00Z`,
  ...over,
})
const TRIP: MoneyTag = { name: 'Portugal', from: '2027-02-06', to: '2027-02-14', createdAt: '' }
const LOOSE: MoneyTag = { name: 'Wedding', createdAt: '' }
const none = untaggedCategories(CATS)
const on = (tx: Transaction, tag = TRIP) => hasTag(tx, tag, none)

describe('which payments carry a tag', () => {
  it('takes everyday payments from the first day to the last', () => {
    expect(on(pay('2027-02-06', 1, 'Food'))).toBe(true)
    expect(on(pay('2027-02-14', 1, null))).toBe(true)
    expect(on(pay('2027-02-05', 1, 'Food'))).toBe(false)
    expect(on(pay('2027-02-15', 1, 'Food'))).toBe(false)
  })
  it('leaves out what would have come anyway, under old names too', () => {
    for (const c of ['House bills', 'Subscriptions & memberships', 'Loan EMI'])
      expect(on(pay('2027-02-08', 1, c))).toBe(false)
    expect(on(pay('2027-02-08', 1, 'Food', { recurring: true }))).toBe(false)
  })
  it('never counts moves, income or balance fixes, even marked', () => {
    for (const kind of ['income', 'payment', 'transfer'] as const)
      expect(on(pay('2027-02-08', 1, null, { kind, labels: ['#Portugal'] }))).toBe(false)
    expect(on(pay('2027-02-08', 1, null, { adjustment: true, labels: ['#Portugal'] }))).toBe(false)
  })
  it('takes money back only by hand', () => {
    expect(on(pay('2027-02-08', 1, 'Food', { kind: 'refund' }))).toBe(false)
    expect(on(pay('2027-02-20', 1, 'Trips', { kind: 'refund', labels: ['#portugal'] }))).toBe(true)
  })
  it('follows the owner over the dates, and stores nothing the dates already say', () => {
    const inside = pay('2027-02-08', 1, 'Food', { labels: ['Unnecessary'] })
    const off = labelsWithTag(inside, TRIP, false, none)
    expect(off).toEqual(['Unnecessary', '-#Portugal'])
    expect(on({ ...inside, labels: off })).toBe(false)
    expect(labelsWithTag({ ...inside, labels: off }, TRIP, true, none)).toEqual(['Unnecessary'])
    const before = pay('2027-01-04', 1, 'Trips')
    const marked = labelsWithTag(before, TRIP, true, none)
    expect(marked).toEqual(['#Portugal'])
    expect(on({ ...before, labels: marked })).toBe(true)
    expect(labelsWithTag({ ...before, labels: marked }, TRIP, false, none)).toEqual([])
  })
  it('without dates is only by hand', () => {
    expect(on(pay('2027-02-08', 1, 'Food'), LOOSE)).toBe(false)
    expect(on(pay('2027-02-08', 1, 'Food', { labels: ['#Wedding'] }), LOOSE)).toBe(true)
  })
  it('renames and drops its own marks only', () => {
    const labels = ['Lunch', '#Portugal', '-#Goa']
    expect(relabelTag(labels, 'portugal', 'Lisbon')).toEqual(['Lunch', '#Lisbon', '-#Goa'])
    expect(relabelTag(labels, 'Goa', null)).toEqual(['Lunch', '#Portugal'])
  })
  it('never shows as a label', () => {
    const tx = pay('2027-02-08', 1, 'Food', { labels: ['#Portugal', '-#Goa', 'Lunch'] })
    expect(entryLabel(tx)).toBe('Lunch')
    expect(entryLabel({ labels: ['#Portugal'] })).toBeNull()
    expect(labelsForCategory(undefined, [tx], 'Food').map((l) => l.name)).toEqual(['Lunch'])
    expect(allLabels(undefined, [tx]).map((l) => l.name)).toEqual(['Lunch'])
  })
})

describe('what a trip cost', () => {
  const txs = [
    pay('2026-12-28', 38_400_00, 'Trips', { labels: ['#Portugal'] }),
    pay('2027-02-07', 900_00, 'Transport'),
    pay('2027-02-08', 1_800_00, 'Food'),
    pay('2027-02-08', 999_00, 'House bills'),
    pay('2027-02-20', 1_400_00, 'Trips', { kind: 'refund', labels: ['#Portugal'] }),
    pay('2027-02-21', 500_00, 'Food'),
  ]
  const entries = taggedEntries(txs, TRIP, CATS)

  it('adds every category, less money back', () => {
    const s = tagSummary(entries, TRIP, CATS, '2027-03-01')
    expect(s.total).toBe(39_700_00)
    expect(s.count).toBe(4)
    expect(s.byCategory).toEqual([
      { name: 'Trips', total: 37_000_00 },
      { name: 'Food', total: 1_800_00 },
      { name: 'Transport', total: 900_00 },
    ])
    expect(s.days).toEqual({ away: 2_700_00, outside: 37_000_00, perDay: 300_00, count: 9 })
  })
  it('counts the days so far during it, and none before it or without dates', () => {
    expect(tagSummary(entries, TRIP, CATS, '2027-02-08').days?.count).toBe(3)
    expect(tagSummary(entries, TRIP, CATS, '2027-01-08').days).toBeNull()
    expect(tagSummary([], LOOSE, CATS, '2027-03-01').days).toBeNull()
  })
  it('offers what was paid before it, trips first, never bills', () => {
    const early = [
      pay('2027-01-30', 1, 'Food', { id: 'food' }),
      pay('2027-01-04', 1, 'Trips', { id: 'visa' }),
      pay('2027-01-20', 1, 'House bills', { id: 'bill' }),
      pay('2025-01-20', 1, 'Trips', { id: 'old' }),
      pay('2027-02-06', 1, 'Food', { id: 'there' }),
    ]
    const ids = (tag: MoneyTag) => earlierPayments(early, tag, CATS, '2027-02-20').map((t) => t.id)
    expect(ids(TRIP)).toEqual(['visa', 'food'])
    expect(ids(LOOSE)).toEqual(['visa', 'there', 'food'])
  })
})

describe('names', () => {
  const problem = (tag: { name: string; from?: string; to?: string }, was?: string) =>
    tagProblem(tag, [TRIP], CATS, was)
  it('refuses what would be unclear', () => {
    expect(problem({ name: 'Sri Lanka' })).toBeNull()
    expect(problem({ name: '  ' })).toMatch(/name/)
    expect(problem({ name: '2027' })).toMatch(/letters/)
    expect(problem({ name: 'portugal' })).toMatch(/already have/)
    expect(problem({ name: 'portugal' }, 'Portugal')).toBeNull()
    expect(problem({ name: 'food' })).toMatch(/already a category/)
    expect(problem({ name: 'avoidable' })).toMatch(/every payment/)
    expect(problem({ name: 'Goa', from: '2027-02-06' })).toMatch(/both/)
    expect(problem({ name: 'Goa', from: '2027-02-06', to: '2027-02-01' })).toMatch(/before/)
  })
})

describe('tags in a one-line entry', () => {
  const tags = [TRIP, { name: 'Sri Lanka', createdAt: '' }]
  const read = (line: string) => readHashtags(line, tags, CATS)
  it('finds the owner’s tags and names new ones', () => {
    expect(read('240 lunch cash #portugal')).toEqual({
      line: '240 lunch cash',
      tags: ['Portugal'],
      fresh: [],
    })
    expect(read('#srilanka 90 tea #sri-lanka')).toMatchObject({
      line: '90 tea',
      tags: ['Sri Lanka'],
    })
    expect(read('500 paint #new-flat')).toMatchObject({ line: '500 paint', fresh: ['New flat'] })
  })
  it('leaves numbers, categories and plain lines alone', () => {
    expect(read('240 flat #12')).toEqual({ line: '240 flat #12', tags: [], fresh: [] })
    expect(read('240 dosa #food')).toEqual({ line: '240 dosa food', tags: [], fresh: [] })
    expect(read('240  lunch ')).toEqual({ line: '240  lunch ', tags: [], fresh: [] })
  })
})
