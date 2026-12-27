import { describe, expect, it } from 'vitest'
import { QUOTES, pickQuote, type QuoteMood } from './quotes'

const MOODS: QuoteMood[] = ['plan', 'comeback', 'won', 'lost', 'grind']

describe('pickQuote', () => {
  it('returns the same quote for the same date', () => {
    expect(pickQuote('plan', '2026-10-04')).toBe(pickQuote('plan', '2026-10-04'))
  })

  it('only returns quotes for the asked mood', () => {
    for (const mood of MOODS) {
      expect(pickQuote(mood, '2026-10-04')?.moods).toContain(mood)
    }
  })

  it("does not repeat until the mood's pool has been seen", () => {
    for (const mood of MOODS) {
      const size = QUOTES.filter((quote) => quote.moods.includes(mood)).length
      const seen = new Set<string>()
      for (let d = 1; d <= size; d += 1) {
        const date = `2026-03-${String(d).padStart(2, '0')}`
        seen.add(pickQuote(mood, date)?.text ?? '')
      }
      expect(seen.size).toBe(size)
    }
  })

  it('returns undefined when no quote matches', () => {
    expect(pickQuote('won', '2026-10-04', [])).toBeUndefined()
  })

  it('every quote has a speaker and a source', () => {
    for (const quote of QUOTES) {
      expect(quote.who.trim()).not.toBe('')
      expect(quote.source.trim()).not.toBe('')
      expect(quote.moods.length).toBeGreaterThan(0)
    }
  })
})
