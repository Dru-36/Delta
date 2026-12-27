import { describe, expect, it } from 'vitest'
import { curly } from './library'

describe('curly', () => {
  it('opens at the start and closes after a word', () => {
    expect(curly('"Again," he said.')).toBe('“Again,” he said.')
  })
  it('opens after a space or a bracket', () => {
    expect(curly('He said "go" ("twice")')).toBe('He said “go” (“twice”)')
    expect(curly("[ 'now' ] ('then')")).toBe('[ ‘now’ ] (‘then’)')
  })
  it('turns an apostrophe the closing way', () => {
    expect(curly("don't stop at the batters' end")).toBe('don’t stop at the batters’ end')
  })
  it('opens a single quote inside a double one', () => {
    expect(curly(`"'Play' on"`)).toBe('“‘Play’ on”')
  })
  it('opens a double quote inside a single one', () => {
    expect(curly(`'"Play" on'`)).toBe('‘“Play” on’')
  })
  it('leaves plain text and curly marks alone', () => {
    expect(curly('No marks here.')).toBe('No marks here.')
    expect(curly('“Already” ‘curly’')).toBe('“Already” ‘curly’')
  })
})
