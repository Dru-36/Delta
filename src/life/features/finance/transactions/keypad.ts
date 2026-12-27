/**
 * Amount keypad
 * -------------
 * The money sheet types its amount on a 3×4 keypad. What is typed stays a
 * string of rupees ("240", "450.5") so the screen shows exactly what was
 * pressed; it turns into integer paise only through string maths, never
 * floats, so ₹0.10 is 10 paise, not 9.999….
 */

export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back'

/** Nine rupee digits (₹99,99,99,999) is more than any one movement needs. */
const MAX_WHOLE_DIGITS = 9

/** Applies one key press to the typed amount. Presses that would make it invalid are ignored. */
export function pressKey(value: string, key: KeypadKey): string {
  if (key === 'back') return value.slice(0, -1)
  const [whole, fraction] = value.split('.')
  if (key === '.') {
    if (fraction !== undefined) return value
    return `${whole || '0'}.`
  }
  if (fraction !== undefined) {
    return fraction.length >= 2 ? value : `${value}${key}`
  }
  if (whole === '0') return key
  if (whole!.length >= MAX_WHOLE_DIGITS) return value
  return `${whole}${key}`
}

/** The typed amount in paise: "240" -> 24000, "450.5" -> 45050, "" -> 0. */
export function keypadToPaise(value: string): number {
  const [whole, fraction = ''] = value.split('.')
  const rupees = Number(whole || '0')
  const paise = Number(fraction.padEnd(2, '0').slice(0, 2))
  if (!Number.isFinite(rupees) || !Number.isFinite(paise)) return 0
  return rupees * 100 + paise
}

/** Paise back to keypad text, for editing a saved amount: 45050 -> "450.5". */
export function paiseToKeypad(paise: number): string {
  if (!Number.isFinite(paise) || paise <= 0) return ''
  const whole = Math.floor(paise / 100)
  const fraction = Math.round(paise % 100)
  if (fraction === 0) return String(whole)
  return `${whole}.${String(fraction).padStart(2, '0').replace(/0$/, '')}`
}

/**
 * The typed amount as shown, with Indian digit grouping and the decimals kept
 * as typed: "240000" -> "₹2,40,000", "12." -> "₹12.", "" -> "₹0".
 */
export function formatKeypadAmount(value: string): string {
  const [whole, fraction] = value.split('.')
  const grouped = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(
    Number(whole || '0'),
  )
  return `₹${grouped}${fraction !== undefined ? `.${fraction}` : ''}`
}

/** Maps a physical key to a keypad key, so a laptop can type the amount too. */
export function keyFromKeyboard(key: string): KeypadKey | null {
  if (/^[0-9]$/.test(key)) return key as KeypadKey
  if (key === '.' || key === ',') return '.'
  if (key === 'Backspace' || key === 'Delete') return 'back'
  return null
}
