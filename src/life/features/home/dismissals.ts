// Closing a ritual screen must not bounce straight back into it from Today.
const storageKey = (name: string) => `arc-dismissed-${name}`

export function markDismissed(name: string): void {
  try {
    sessionStorage.setItem(storageKey(name), '1')
  } catch {
    /* storage unavailable */
  }
}

export function wasDismissed(name: string): boolean {
  try {
    return sessionStorage.getItem(storageKey(name)) === '1'
  } catch {
    return false
  }
}

export const briefKey = (date: string) => `brief-${date}`
export const START_KEY = 'start'
