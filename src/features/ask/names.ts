/**
 * Ask: the owner's names (categories with their labels, income categories, habits, goals, gyms).
 * The parser matches questions against them; the planner prompt sends them, never amounts.
 */
import { labelsForCategory } from '../../life/features/finance/labels'
import type { AskData } from './askData'

export interface AskNames {
  categories: { name: string; labels: string[] }[]
  income: string[]
  habits: string[]
  goals: string[]
  gyms: string[]
  /** The owner's money tags. Only on the device: they are never sent. */
  tags?: string[]
}

/** Names from the data. Private habits only when the result stays on the device. */
export function namesFromData(data: AskData, includePrivate = false): AskNames {
  const real = data.categories.filter((c) => c.id)
  return {
    categories: real
      .filter((c) => c.kind !== 'income')
      .map((c) => ({
        name: c.name,
        labels: labelsForCategory(data.settings, data.transactions, c.id!).map((l) => l.name),
      })),
    income: real.filter((c) => c.kind === 'income').map((c) => c.name),
    habits: data.habits
      .filter((h) => !h.archivedAt && (includePrivate || !h.private))
      .map((h) => h.name),
    goals: data.goals.filter((g) => g.status !== 'abandoned').map((g) => g.name),
    gyms: [...new Set(data.sessions.map((s) => s.gym).filter((g): g is string => Boolean(g)))],
    ...(includePrivate ? { tags: (data.settings?.moneyTags ?? []).map((t) => t.name) } : {}),
  }
}
