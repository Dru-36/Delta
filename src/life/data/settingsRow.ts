/**
 * One settings row per user, with a fixed id, so every device writes the
 * same row instead of each creating its own copy.
 */

import type { AppSettings } from '../features/finance/types'
import { deterministicCloudId } from './ids'

export const SETTINGS_DEFAULTS: AppSettings = {
  currency: 'INR',
  hasSeededDemoData: false,
  reviewStartHour: 20,
  morningReminderHour: 7,
  eveningReminderHour: 20,
  dayStartHour: 6,
  dayEndHour: 23,
}

export function canonicalSettingsId(prefix: string): string | undefined {
  return prefix ? deterministicCloudId(prefix, ['main']) : undefined
}

const isSet = (value: unknown) => value !== undefined && value !== null && value !== ''

/**
 * The canonical row's values win; gaps are filled from the other copies, so a
 * creed written on one device survives a duplicate created on another.
 */
export function mergeSettingsRows(rows: AppSettings[], canonicalId?: string): AppSettings {
  const ordered = [...rows].sort(
    (a, b) => Number(b.id === canonicalId) - Number(a.id === canonicalId),
  )
  const merged: Record<string, unknown> = {}
  for (const row of ordered) {
    for (const [key, value] of Object.entries(row)) {
      if (key === 'owner' || key === 'realmId' || key === 'id') continue
      if (!isSet(merged[key]) && isSet(value)) merged[key] = value
    }
  }
  return {
    ...SETTINGS_DEFAULTS,
    ...(merged as Partial<AppSettings>),
    id: canonicalId ?? ordered[0]?.id,
  }
}
