import { describe, expect, it } from 'vitest'
import {
  formatKeypadAmount,
  keyFromKeyboard,
  keypadToPaise,
  paiseToKeypad,
  pressKey,
  type KeypadKey,
} from './keypad'

function type(keys: KeypadKey[], start = ''): string {
  return keys.reduce(pressKey, start)
}

describe('pressKey', () => {
  it('builds rupees digit by digit', () => {
    expect(type(['2', '4', '0'])).toBe('240')
  })

  it('drops a leading zero', () => {
    expect(type(['0', '0', '5'])).toBe('5')
  })

  it('starts a decimal from zero and allows only one point', () => {
    expect(type(['.'])).toBe('0.')
    expect(type(['1', '.', '5', '.'])).toBe('1.5')
  })

  it('stops at two paise digits', () => {
    expect(type(['9', '.', '9', '9', '9'])).toBe('9.99')
  })

  it('caps the rupee digits', () => {
    expect(type(Array<KeypadKey>(12).fill('9'))).toBe('999999999')
  })

  it('deletes the last character, and does nothing on empty', () => {
    expect(type(['1', '.', '5', 'back', 'back'])).toBe('1')
    expect(pressKey('', 'back')).toBe('')
  })
})

describe('keypadToPaise', () => {
  it('converts with string maths, never floats', () => {
    expect(keypadToPaise('240')).toBe(24000)
    expect(keypadToPaise('450.5')).toBe(45050)
    expect(keypadToPaise('0.1')).toBe(10)
    expect(keypadToPaise('1.07')).toBe(107)
    expect(keypadToPaise('12.')).toBe(1200)
    expect(keypadToPaise('')).toBe(0)
  })
})

describe('paiseToKeypad', () => {
  it('round-trips saved amounts for editing', () => {
    for (const paise of [24000, 45050, 107, 10, 99999999900]) {
      expect(keypadToPaise(paiseToKeypad(paise))).toBe(paise)
    }
    expect(paiseToKeypad(45050)).toBe('450.5')
    expect(paiseToKeypad(0)).toBe('')
  })
})

describe('formatKeypadAmount', () => {
  it('groups the Indian way and keeps decimals as typed', () => {
    expect(formatKeypadAmount('240000')).toBe('₹2,40,000')
    expect(formatKeypadAmount('12.')).toBe('₹12.')
    expect(formatKeypadAmount('12.5')).toBe('₹12.5')
    expect(formatKeypadAmount('')).toBe('₹0')
  })
})

describe('keyFromKeyboard', () => {
  it('maps digits, the point and delete keys', () => {
    expect(keyFromKeyboard('7')).toBe('7')
    expect(keyFromKeyboard('.')).toBe('.')
    expect(keyFromKeyboard('Backspace')).toBe('back')
    expect(keyFromKeyboard('a')).toBeNull()
  })
})
