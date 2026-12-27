/**
 * Ask's open state and this session's questions and answers. Kept in memory only: nothing about a
 * conversation is stored, and reloading the app forgets it.
 */
import { useEffect, useSyncExternalStore } from 'react'
import type { AskResult } from './ask'

let open = false
let history: AskResult[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function openAsk() {
  open = true
  emit()
}
export function closeAsk() {
  open = false
  emit()
}
export const useAskOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  )

export function pushResult(r: AskResult) {
  history = [...history, r]
  emit()
}
export function replaceResult(r: AskResult) {
  history = history.map((x) => (x.id === r.id ? r : x))
  emit()
}
export function clearHistory() {
  history = []
  emit()
}
export const useAskHistory = () =>
  useSyncExternalStore(
    subscribe,
    () => history,
    () => history,
  )

/** True when "/" should open Ask: not while typing, not with a modifier key. */
export function isAskShortcut(
  e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>,
  target: EventTarget | null,
): boolean {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return false
  const el = target as HTMLElement | null
  if (!el || typeof el.tagName !== 'string') return true
  const tag = el.tagName.toLowerCase()
  return !(tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable)
}

/** "/" opens Ask on a computer. */
export function useAskShortcut() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!open && isAskShortcut(e, e.target)) {
        e.preventDefault()
        openAsk()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
