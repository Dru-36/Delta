/**
 * Ask: Gemini, with the owner's own free key from Google AI Studio.
 *
 * The key and the model choice live ONLY in this device's localStorage: never in a synced table,
 * never in life_settings, never in an export (exports read the synced tables only), never logged.
 * Calls go straight from the browser to generativelanguage.googleapis.com, the key in a header
 * (never the URL). No server, no Worker route. Nothing here writes to the console.
 */
import { useSyncExternalStore } from 'react'
import type { Payload } from './payload'

const BASE = 'https://generativelanguage.googleapis.com/v1beta'
const KEY_STORE = 'delta:askKey'
const MODEL_STORE = 'delta:askModel'
const USAGE_STORE = 'delta:askUsage'
const TIMEOUT_MS = 15_000

/** The newest stable Flash-Lite on Google's free tier (December 2026). */
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
/** Offered in Settings › Ask. All are on the free tier. */
export const MODEL_CHOICES: { id: string; label: string; hint: string }[] = [
  { id: 'gemini-3.5-flash-lite', label: 'Flash-Lite 3.5', hint: 'Fast · most free questions' },
  { id: 'gemini-3.1-flash-lite', label: 'Flash-Lite 3.1', hint: 'Older Flash-Lite' },
  { id: 'gemini-3.8-flash', label: 'Flash 3.8', hint: 'Better reasoning · fewer free questions' },
]

// Older keys start "AIza"; since 2026 Google issues auth keys starting "AQ.".
const KEY_SHAPE = /^(AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_.-]{20,})$/

export const MSG_REFUSED = 'Google refused your Gemini key. Check it in Settings › Ask.'
export const MSG_QUOTA = "Gemini's free limit is used up for now. It resets daily."
export const MSG_OFFLINE = "You're offline, so this was answered on this device only."
export const MSG_UNREACHABLE = "Couldn't reach Gemini."

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Storage may be blocked; Ask then works on this device only.
  }
  notify()
}

export const getAskKey = (): string | null => read(KEY_STORE)
export const getAskModel = (): string => read(MODEL_STORE) || DEFAULT_MODEL
export const setAskModel = (id: string) => write(MODEL_STORE, id)
export function removeAskKey() {
  write(KEY_STORE, null)
  write(MODEL_STORE, null)
}
export const isKeyShape = (key: string) => KEY_SHAPE.test(key.trim())

/** "AQ.A••••••••9xYz": first four and last four only. */
export const maskKey = (key: string) => `${key.slice(0, 4)}••••••••${key.slice(-4)}`

function subscribe(l: () => void) {
  listeners.add(l)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY_STORE || e.key === MODEL_STORE || e.key === USAGE_STORE) l()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

/** The key's mask and the model, live. */
export function useAskKey(): { masked: string | null; model: string; hasKey: boolean } {
  const key = useSyncExternalStore(subscribe, getAskKey, () => null)
  const model = useSyncExternalStore(subscribe, getAskModel, () => DEFAULT_MODEL)
  return { masked: key ? maskKey(key) : null, model, hasKey: Boolean(key) }
}

export type Failure = 'quota' | 'refused' | 'offline' | 'retry'

export class GeminiError extends Error {
  constructor(readonly kind: Failure) {
    super(
      kind === 'quota'
        ? MSG_QUOTA
        : kind === 'refused'
          ? MSG_REFUSED
          : kind === 'offline'
            ? MSG_OFFLINE
            : MSG_UNREACHABLE,
    )
  }
}

async function request(url: string, key: string, body?: unknown): Promise<unknown> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new GeminiError('offline')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'x-goog-api-key': key,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    })
    if (res.status === 401 || res.status === 403) throw new GeminiError('refused')
    if (res.status === 429) throw new GeminiError('quota')
    if (res.status === 400) {
      const text = await res.text().catch(() => '')
      throw new GeminiError(/API_KEY_INVALID|API key not valid/i.test(text) ? 'refused' : 'retry')
    }
    if (!res.ok) throw new GeminiError('retry')
    return await res.json()
  } catch (e) {
    if (e instanceof GeminiError) throw e
    throw new GeminiError(
      typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'retry',
    )
  } finally {
    clearTimeout(timer)
  }
}

/** Sends one payload and returns the JSON the model wrote. */
export async function generate(
  payload: Payload,
  key: string,
  model: string,
  temperature = 0,
): Promise<unknown> {
  const data = (await request(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, key, {
    systemInstruction: { parts: [{ text: payload.system }] },
    contents: [{ role: 'user', parts: [{ text: payload.user }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: payload.schema,
      // Gemini 3 models want their default temperature (Google's migration notes); older ones
      // take the one asked for.
      ...(/^gemini-3/.test(model) ? {} : { temperature }),
      // Thinking counts toward this cap on Gemini 3 Flash, so leave room for it before the reply.
      maxOutputTokens: 4096,
    },
  })) as { candidates?: { content?: { parts?: { text?: unknown }[] } }[] }
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (typeof text !== 'string') throw new GeminiError('retry')
  try {
    const parsed: unknown = JSON.parse(text)
    countCall()
    return parsed
  } catch {
    throw new GeminiError('retry')
  }
}

const today = () => new Date().toLocaleDateString('en-CA')

/** Calls sent from this device today (a courtesy count; Google's own limits apply). */
export function usageToday(): number {
  const raw = read(USAGE_STORE)
  if (!raw) return 0
  const [date, n] = raw.split('|')
  return date === today() ? Number(n) || 0 : 0
}
function countCall() {
  write(USAGE_STORE, `${today()}|${usageToday() + 1}`)
}

/** Free-tier models on the key's list (generateContent, plain flash or flash-lite names). */
export async function listModels(key: string): Promise<string[]> {
  const data = (await request(`${BASE}/models?pageSize=200`, key)) as {
    models?: { name?: string; supportedGenerationMethods?: string[] }[]
  }
  return (data?.models ?? [])
    .filter(
      (m) =>
        typeof m.name === 'string' && m.supportedGenerationMethods?.includes('generateContent'),
    )
    .map((m) => m.name!.replace(/^models\//, ''))
    .filter((n) => /^gemini-\d+(\.\d+)*-flash(-lite)?$/.test(n))
}

/** Checks a key with Google (one tiny question) and saves it on this device only when it works. */
export async function saveAskKey(
  rawKey: string,
  model = getAskModel(),
): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = rawKey.trim()
  if (!isKeyShape(key))
    return {
      ok: false,
      error:
        'That does not look like a Gemini key. It starts with AQ. (or AIza for older keys) and has no spaces.',
    }
  try {
    await generate(
      {
        system: 'Reply with {"ok": true}.',
        user: 'ping',
        schema: { type: 'object', properties: { ok: { type: 'boolean' } } },
      },
      key,
      model,
    )
    write(KEY_STORE, key)
    write(MODEL_STORE, model)
    return { ok: true }
  } catch (e) {
    const kind = e instanceof GeminiError ? e.kind : 'retry'
    return {
      ok: false,
      error:
        kind === 'refused'
          ? 'Google refused this key.'
          : kind === 'quota'
            ? MSG_QUOTA
            : kind === 'offline'
              ? "You're offline. Try again when connected."
              : MSG_UNREACHABLE,
    }
  }
}

/** Tests the saved key without changing it. */
export async function testAskKey(): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = getAskKey()
  if (!key) return { ok: false, error: 'No key saved.' }
  return saveAskKey(key, getAskModel())
}
