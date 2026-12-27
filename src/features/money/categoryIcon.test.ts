import { describe, expect, it } from 'vitest'
import { categoryIcon, entryIcon } from './categoryIcon'

describe('categoryIcon', () => {
  it.each([
    ['Rent', 'home'],
    ['Food', 'food'],
    ['Groceries', 'groceries'],
    ['Travel', 'travel'],
    ['Fun', 'fun'],
    ['Health', 'health'],
    ['Shopping', 'shopping'],
    ['Car insurance', 'insurance'],
    ['Petrol', 'fuel'],
    ['SIP', 'invest'],
    ['Something else', 'category'],
    ['', 'category'],
    [undefined, 'category'],
    ['Healthy food & supplements', 'gym'],
    ['Health & self-care', 'health'],
    ['Fun', 'fun'],
    ['Shopping', 'shopping'],
    ['Trips', 'travel'],
  ])('%s is %s', (name, icon) => expect(categoryIcon(name)).toBe(icon))
})

describe('entryIcon', () => {
  it('a move between accounts is a move, whatever its category', () => {
    expect(entryIcon('transfer', undefined)).toBe('transfer')
    expect(entryIcon('payment', 'Food')).toBe('transfer')
  })
  it('uses the category, or the kind of entry without one', () => {
    expect(entryIcon('expense', 'Food')).toBe('food')
    expect(entryIcon('income', undefined)).toBe('income')
    expect(entryIcon('refund', undefined)).toBe('refund')
    expect(entryIcon('expense', undefined)).toBe('category')
  })
})
