import { useSyncExternalStore } from 'react'

/** Clinical is the light theme, Lab Night the dark one. `system` follows the phone. */
export type ThemePref = 'system' | 'light' | 'dark'

const KEY = 'delta:theme'
const BAR = { light: '#f4f6f4', dark: '#101412' }
/**
 * Looks drawn in one scheme only (see src/themes/look.ts): the scheme they force and the browser-bar
 * colour that goes with it. index.html repeats this list for the first paint.
 */
export const FIXED_LOOK_THEME: Record<string, { theme: 'light' | 'dark'; bar: string }> = {
  body: { theme: 'light', bar: '#ff6f31' },
  number: { theme: 'light', bar: '#ffffff' },
  roadwork: { theme: 'light', bar: '#fbfbf9' },
  chase: { theme: 'dark', bar: '#1d2b26' },
}
const listeners = new Set<() => void>()
const media = () =>
  typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null

export function themePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

/** The scheme-fixed look that is on, if any: `data-look` is set by src/themes/look.ts before this runs. */
const fixedLook = () =>
  typeof document !== 'undefined'
    ? FIXED_LOOK_THEME[document.documentElement.dataset.look ?? '']
    : undefined

export function resolvedTheme(pref = themePref()): 'light' | 'dark' {
  const fixed = fixedLook()
  if (fixed) return fixed.theme
  return pref === 'system' ? (media()?.matches ? 'dark' : 'light') : pref
}

/** Sets `data-theme` on <html> and the browser bar colour. index.html runs the same before first paint. */
export function applyTheme() {
  const t = resolvedTheme()
  document.documentElement.dataset.theme = t
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', fixedLook()?.bar ?? BAR[t])
  listeners.forEach((l) => l())
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {
    // Private mode: the choice lasts until the app closes.
  }
  applyTheme()
}

media()?.addEventListener('change', () => {
  if (themePref() === 'system') applyTheme()
})

/** The stored preference, re-rendering when it changes (for Settings). */
export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    themePref,
    () => 'system',
  )
}
