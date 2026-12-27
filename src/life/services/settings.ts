/**
 * Life settings: the one life_settings row (Arc's AppSettings as jsonb). The row has a fixed id so
 * every device writes the same one; if other copies exist (brought over from Arc, or made by a
 * device that had not synced) reads fill gaps from them, as Arc's mergeSettingsRows does. The Ask
 * key is a secret that stays on the device: it is never written here.
 */
import type { AppSettings } from '../features/finance/types'
import { SETTINGS_DEFAULTS, mergeSettingsRows } from '../data/settingsRow'
import { settingsFromRow, settingsToRow } from '../rows'
import { LIFE_SETTINGS_ID, isLive, lifeDb, lifeRepo } from './store'

/** The row writes go to: the fixed-id row if present, else the oldest live one, else none yet. */
async function targetRow() {
  const rows = (await lifeDb().life_settings.toArray()).filter(isLive)
  rows.sort((a, b) => a.created_at.localeCompare(b.created_at))
  return { rows, target: rows.find((row) => row.id === LIFE_SETTINGS_ID) ?? rows[0] }
}

/** The settings as they stand, with defaults filled in (nothing is written). */
export async function getSettings(): Promise<AppSettings> {
  const { rows, target } = await targetRow()
  return mergeSettingsRows(rows.map(settingsFromRow), target?.id ?? LIFE_SETTINGS_ID)
}

/** Creates the settings row with defaults when there is none; returns the settings. */
export async function ensureSettings(): Promise<AppSettings> {
  const { target } = await targetRow()
  if (!target) {
    await lifeRepo().insert(
      'life_settings',
      settingsToRow({ ...SETTINGS_DEFAULTS, id: LIFE_SETTINGS_ID }),
    )
  }
  return getSettings()
}

/** Merges a patch into the settings row (creating it if needed). askKey is ignored. */
export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  await lifeRepo().transact(async () => {
    const { target } = await targetRow()
    const current = await getSettings()
    const { id: _id, ...columns } = settingsToRow({ ...current, ...patch })
    if (target) await lifeRepo().update('life_settings', target.id, columns)
    else await lifeRepo().insert('life_settings', { ...columns, id: LIFE_SETTINGS_ID })
  })
  return getSettings()
}
