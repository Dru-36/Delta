/**
 * The chosen look. It is saved in the synced life settings (`look`), so every
 * device matches, and cached on the device so the first paint is already right (index.html reads the
 * cache too). `data-look` on <html> switches the CSS; a look drawn in one scheme also forces it.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { applyTheme } from '../app/theme'
import { updateSettings } from '../life/services/settings'
import { useSettings } from '../life/services/queries'
import { BODY_COPY } from './body/copy'
import { CHASE_COPY } from './chase/copy'
import { LAB_COPY } from './lab/copy'
import { NUMBER_COPY } from './number/copy'
import { ROADWORK_COPY } from './roadwork/copy'
import { isGameLook, isLook, type Look, type LookCopy } from './types'

const KEY = 'delta:look'
const listeners = new Set<() => void>()

const COPY: Record<Look, LookCopy> = {
  lab: LAB_COPY,
  body: BODY_COPY,
  number: NUMBER_COPY,
  roadwork: ROADWORK_COPY,
  chase: CHASE_COPY,
}

/** Each look's display faces, self-hosted and latin only. Lab's load with the app. */
const FONTS: Record<Look, (() => Promise<unknown>) | null> = {
  lab: null,
  body: () => import('./body/fonts'),
  number: () => import('./number/fonts'),
  roadwork: () => import('./roadwork/fonts'),
  chase: () => import('./chase/fonts'),
}

/** The look on this device (Lab when none was chosen). */
export function lookPref(): Look {
  try {
    const v = localStorage.getItem(KEY)
    return isLook(v) ? v : 'lab'
  } catch {
    return 'lab'
  }
}

const fontsLoaded = new Set<Look>()
/** A look's faces load only when it is chosen. */
function loadFonts(look: Look) {
  if (fontsLoaded.has(look)) return
  const load = FONTS[look]
  if (!load) return
  fontsLoaded.add(look)
  void load().catch(() => {
    fontsLoaded.delete(look)
  })
}

/** Sets `data-look` on <html>, loads the look's fonts and re-applies light/dark. */
export function applyLook(look: Look = lookPref()) {
  const root = document.documentElement
  if (look === 'lab') delete root.dataset.look
  else root.dataset.look = look
  loadFonts(look)
  applyTheme()
  listeners.forEach((l) => l())
}

function cache(look: Look) {
  try {
    if (look === 'lab') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, look)
  } catch {
    // Private mode: the choice lasts until the app closes.
  }
}

/** Chooses a look on this device and saves it to the synced settings. */
export async function setLook(look: Look): Promise<void> {
  cache(look)
  applyLook(look)
  await updateSettings({ look })
}

/** The look, re-rendering when it changes. */
export function useLook(): Look {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    lookPref,
    () => 'lab' as Look,
  )
}

/** Whether the current look carries the game layer (Roadwork and the Chase). */
export function useGameLook(): boolean {
  return isGameLook(useLook())
}

/** The words of the current look. */
export function useCopy(): LookCopy {
  return COPY[useLook()]
}

/** Follows the synced setting: a look chosen on another device arrives here. Mount once. */
export function useLookSync() {
  const settings = useSettings()
  const synced = settings?.look
  useEffect(() => {
    if (!isLook(synced) || synced === lookPref()) return
    cache(synced)
    applyLook(synced)
  }, [synced])
}
