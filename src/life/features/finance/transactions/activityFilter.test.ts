import { describe, expect, it } from 'vitest'
import {
  activityHref,
  matchesAccount,
  parseActivityFilter,
  serializeActivityFilter,
} from './activityFilter'

const TODAY = '2026-11-30'

describe('activityFilter', () => {
  it('defaults to this month with no category or label', () => {
    const f = parseActivityFilter('', TODAY)
    expect(f).toMatchObject({
      period: 'this_month',
      from: '2026-11-01',
      to: TODAY,
      categoryId: null,
      label: null,
      text: '',
    })
  })

  it('reads the period, one category, one label and the search text', () => {
    const f = parseActivityFilter('?period=last_60&cat=a&cat=b&label=Goa%20trip&q=swiggy', TODAY)
    expect(f.period).toBe('last_60')
    expect(f.from).toBe('2026-10-02')
    expect(f.categoryId).toBe('a')
    expect(f.label).toBe('Goa trip')
    expect(f.text).toBe('swiggy')
  })

  it('accepts the Unnecessary marker as a label', () => {
    expect(parseActivityFilter('label=Unnecessary', TODAY).label).toBe('Unnecessary')
  })

  it('uses custom dates, swaps reversed ones, and falls back when invalid', () => {
    expect(parseActivityFilter('period=custom&from=2026-10-14&to=2026-10-01', TODAY)).toMatchObject(
      {
        period: 'custom',
        from: '2026-10-01',
        to: '2026-10-14',
      },
    )
    expect(parseActivityFilter('period=custom&from=bad', TODAY).period).toBe('this_month')
  })

  it("maps the Money screen's three_months preset", () => {
    expect(parseActivityFilter('period=three_months', TODAY)).toMatchObject({
      period: 'three_months',
      from: '2026-09-01',
    })
  })

  it('ignores retired params and unknown periods', () => {
    const f = parseActivityFilter('period=zzz&group=regret&kind=spent&uncat=1', TODAY)
    expect(f).toMatchObject({ period: 'this_month', categoryId: null, label: null })
    expect(parseActivityFilter('period=last_90', TODAY).period).toBe('this_month')
  })

  it('builds hrefs and round-trips', () => {
    expect(activityHref()).toBe('/finance/transactions')
    const href = activityHref({ period: 'last_month', categoryId: 'c1', label: 'Goa trip' })
    expect(href).toBe('/finance/transactions?period=last_month&cat=c1&label=Goa+trip')
    const qs = href.split('?')[1]!
    expect(serializeActivityFilter(parseActivityFilter(qs, TODAY))).toBe(qs)
  })

  it('serializes custom ranges', () => {
    expect(activityHref({ period: 'custom', from: '2026-10-01', to: '2026-10-09' })).toBe(
      '/finance/transactions?period=custom&from=2026-10-01&to=2026-10-09',
    )
  })
})

describe('account filter', () => {
  it('reads acct, defaults to none, and round-trips through the href', () => {
    expect(parseActivityFilter('', TODAY).accountId).toBeNull()
    expect(parseActivityFilter('acct=abc', TODAY).accountId).toBe('abc')
    const href = activityHref({ period: 'three_months', accountId: 'abc' })
    expect(href).toBe('/finance/transactions?period=three_months&acct=abc')
    expect(serializeActivityFilter(parseActivityFilter(href.split('?')[1]!, TODAY))).toBe(
      'period=three_months&acct=abc',
    )
  })

  it('matches an entry on its account or as the other side of a transfer; no account matches all', () => {
    const row = { accountId: 'a', counterpartAccountId: 'b' }
    expect(matchesAccount(row, null)).toBe(true)
    expect(matchesAccount(row, 'a')).toBe(true)
    expect(matchesAccount(row, 'b')).toBe(true)
    expect(matchesAccount(row, 'c')).toBe(false)
    expect(matchesAccount({ accountId: 'a', counterpartAccountId: null }, 'b')).toBe(false)
  })
})
