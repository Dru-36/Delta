/**
 * Ask: private habits (ported from Arc). A habit marked private never reaches Gemini: not its name,
 * not its misses or counts.
 *  - A question that names a private habit is answered on this device only: no Gemini call at all.
 *  - Names sent to the planner leave private habits out.
 *  - Facts for reasoning are counted from `withoutPrivate(data)`.
 *  - A last check refuses to send any payload that still holds a private name.
 */
import type { AskData } from './askData'
import type { Intent } from './askTypes'

const lower = (s: string) => s.trim().toLowerCase()
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const wholeWord = (text: string, name: string) =>
  lower(name).length > 0 &&
  new RegExp(`(^|[^a-z0-9])${escape(lower(name))}($|[^a-z0-9])`).test(lower(text))

export const privateNames = (data: Pick<AskData, 'habits'>): string[] =>
  data.habits.filter((h) => h.private).map((h) => h.name)

/** The private habit a question names, or null. */
export function privateMention(question: string, names: string[]): string | null {
  return names.find((n) => wholeWord(question, n)) ?? null
}

/** The private habit an intent is about, or null. */
export function intentPrivateHabit(intent: Intent, names: string[]): string | null {
  const habit = 'habit' in intent ? intent.habit : undefined
  return habit ? (names.find((n) => lower(n) === lower(habit)) ?? null) : null
}

/** True when any text in the payload names a private habit. */
export function leaksPrivate(payload: unknown, names: string[]): boolean {
  if (!names.length) return false
  const text = JSON.stringify(payload) ?? ''
  return names.some((n) => wholeWord(text, n))
}

export const deviceNote = (habit: string) =>
  `Answered on this device · nothing about ${habit} was sent`

/** The same data with private habits gone: their logs, their misses, and the habits. Day verdicts stay. */
export function withoutPrivate(data: AskData): AskData {
  const hidden = new Set(data.habits.filter((h) => h.private && h.id).map((h) => h.id!))
  if (!hidden.size) return data
  return {
    ...data,
    habits: data.habits.filter((h) => !h.private),
    habitLogs: data.habitLogs.filter((l) => !hidden.has(l.habitId)),
    days: data.days.map((d) => ({
      ...d,
      misses: (d.misses ?? []).filter((m) => !(m.kind === 'habit' && hidden.has(m.refId))),
    })),
    blocks: data.blocks.filter((b) => !(b.habitId && hidden.has(b.habitId))),
  }
}
