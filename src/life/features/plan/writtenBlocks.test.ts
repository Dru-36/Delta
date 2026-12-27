import { describe, expect, it } from 'vitest'
import { unplacedWritten, writtenFor } from './writtenBlocks'

const written = [
  { id: 'a', text: 'Ship the pricing page' },
  { id: 'b', text: 'Call the bank' },
  { id: 'c', text: '' },
]

describe('writtenFor', () => {
  it('matches a placeholder block by name, ignoring case and spaces', () => {
    expect(writtenFor({ title: ' ship the PRICING page ' }, written)?.id).toBe('a')
  })

  it('never matches a habit block or an empty name', () => {
    expect(writtenFor({ title: 'Call the bank', habitId: 'h1' }, written)).toBeUndefined()
    expect(writtenFor({ title: '' }, written)).toBeUndefined()
  })
})

describe('unplacedWritten', () => {
  it('leaves out empty lines and lines that have a block', () => {
    expect(
      unplacedWritten(written, [{ title: 'Ship the pricing page' }]).map((item) => item.id),
    ).toEqual(['b'])
  })
})
