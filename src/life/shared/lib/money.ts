/**
 * Money and date helpers (INR-focused)
 * ------------------------------------
 * Small reusable functions so every screen formats rupees and dates the same way.
 * Keeping them in one file prevents copy-paste mistakes later.
 */

/**
 * Formats stored paise as Indian Rupees, showing paise only when there are
 * some: 1500000 -> "₹15,000", 45050 -> "₹450.50".
 */
export function formatINR(amountPaise: number): string {
  const whole = Math.round(amountPaise) % 100 === 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amountPaise / 100)
}

/** Whole rupees for figures, e.g. 124000 -> "₹1,240". */
export function formatWholeINR(amountPaise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(amountPaise / 100))
}

/**
 * Returns today's date as YYYY-MM-DD in the user's local timezone.
 * We avoid Date.toISOString() here because that converts to UTC and can shift the day.
 */
export function todayISODate(): string {
  const now = new Date()
  return toISODate(now)
}

/**
 * Converts a Date object into YYYY-MM-DD using local year/month/day.
 */
export function toISODate(date: Date): string {
  const year = date.getFullYear()
  // Months are 0-based in JavaScript (0 = January), so we add 1.
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Parses YYYY-MM-DD into a local Date at midnight.
 */
export function parseISODate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  // month - 1 because Date months start at 0.
  return new Date(year!, month! - 1, day!)
}

/**
 * Returns the first and last YYYY-MM-DD strings for a given month.
 * monthIndex is 0-based (0 = January), matching JavaScript Date.
 */
export function monthDateRange(year: number, monthIndex: number): { start: string; end: string } {
  const start = toISODate(new Date(year, monthIndex, 1))
  // Day 0 of next month = last day of this month.
  const end = toISODate(new Date(year, monthIndex + 1, 0))
  return { start, end }
}

/**
 * How many days are in a month (28–31).
 */
export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

/**
 * Human label like "August 2026".
 */
export function monthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  })
}

/**
 * Daily allowance from a monthly budget.
 * Example: ₹15,000 / 30 days ≈ ₹500 per day.
 */
export function dailyAllowance(monthlyBudget: number, year: number, monthIndex: number): number {
  const days = daysInMonth(year, monthIndex)
  if (days <= 0) return 0
  return monthlyBudget / days
}

/**
 * Days until the next occurrence of a bill due day (1–28).
 * 0 means due today. Used on credit-card tiles.
 */
export function daysUntilDueDay(dueDay: number, today: Date = new Date()): number {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  let due = new Date(today.getFullYear(), today.getMonth(), dueDay)
  if (due < start) {
    due = new Date(today.getFullYear(), today.getMonth() + 1, dueDay)
  }
  return Math.round((due.getTime() - start.getTime()) / 86400000)
}
