import { describe, expect, it } from 'vitest'
import {
  allLabels,
  entryLabel,
  isMarkedUnnecessary,
  isUnnecessary,
  labelsForCategory,
  mergeLabels,
  normalizeLabel,
  suggestLabels,
} from './labels'
import type { Transaction } from './types'

const t = (note: string, amount = 100, labels?: string[]) => ({
  note,
  amount,
  labels,
  kind: 'expense' as Transaction['kind'],
})

describe('labels', () => {
  it('normalizes and merges case-insensitively, keeping first casing', () => {
    expect(normalizeLabel('  Goa   Trip ')).toBe('Goa Trip')
    expect(mergeLabels(['Goa Trip', 'food'], ['goa trip', 'FOOD', 'Work'])).toEqual([
      'Goa Trip',
      'food',
      'Work',
    ])
  })

  it('allLabels: registry wins on name and group, counts usage, adds unregistered', () => {
    const out = allLabels(
      { moneyLabels: [{ name: 'Goa Trip', group: 'lifestyle' }, { name: 'Unused' }] },
      [{ labels: ['goa trip', 'Swiggy'] }, { labels: ['GOA TRIP'] }, {}],
    )
    expect(out).toEqual([
      { name: 'Goa Trip', group: 'lifestyle', count: 2 },
      { name: 'Swiggy', count: 1 },
      { name: 'Unused', count: 0 },
    ])
  })

  it('suggests merchants seen 3+ times with no label', () => {
    const rows = [
      t('Swiggy - order 1', 200),
      t('SWIGGY #22', 300),
      t('swiggy', 100),
      t('Uber 123', 50),
      t('Uber', 50),
      t('Uber - home', 50, ['Cabs']),
      t('Chai', 10),
      t('Chai', 10),
    ]
    expect(suggestLabels(rows)).toEqual([{ merchant: 'swiggy', count: 3, total: 600 }])
    expect(suggestLabels(rows, 2).map((s) => s.merchant)).toEqual(['swiggy', 'chai'])
  })
})

describe('category labels', () => {
  const e = (categoryId: string | null, date: string, labels?: string[]) => ({
    categoryId,
    date,
    labels,
  })
  it('labelsForCategory unions registry and seen labels, skips the marker, sorts by count', () => {
    const settings = {
      moneyLabels: [
        { name: 'Cafe', categoryId: 'food' },
        { name: 'Uber', categoryId: 'travel' },
        { name: 'Old' },
      ],
    }
    const txs = [
      e('food', '2026-11-01', ['Swiggy', 'Unnecessary']),
      e('food', '2026-11-05', ['swiggy']),
      e('food', '2026-11-02', ['Zomato']),
      e('travel', '2026-11-02', ['Uber']),
    ]
    expect(labelsForCategory(settings, txs, 'food')).toEqual([
      { name: 'Swiggy', count: 2, lastUsed: '2026-11-05' },
      { name: 'Zomato', count: 1, lastUsed: '2026-11-02' },
      { name: 'Cafe', count: 0, lastUsed: '' },
    ])
  })
  it('entryLabel and the Unnecessary marker', () => {
    expect(isUnnecessary(' unnecessary ')).toBe(true)
    expect(entryLabel({ labels: ['UNNECESSARY', 'Swiggy'] })).toBe('Swiggy')
    expect(entryLabel({ labels: ['Unnecessary'] })).toBeNull()
    expect(isMarkedUnnecessary({ labels: ['Swiggy', 'unnecessary'] })).toBe(true)
    expect(isMarkedUnnecessary({})).toBe(false)
  })
})
