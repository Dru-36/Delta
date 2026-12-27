import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAskShortcut } from './askStore'
import { SECRETS } from './askFixtures'
import {
  DEFAULT_MODEL,
  GeminiError,
  generate,
  getAskKey,
  getAskModel,
  maskKey,
  removeAskKey,
  saveAskKey,
} from './gemini'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())

const payload = { system: 's', user: 'u', schema: { type: 'object' } }
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const ok = (json: unknown) =>
  reply({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] })

describe('the Gemini client', () => {
  it('sends the key in a header, never the URL, to Google only', async () => {
    const fetchMock = vi.fn(async () => ok({ kind: 'days' }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(generate(payload, SECRETS.key, DEFAULT_MODEL)).resolves.toEqual({ kind: 'days' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent`,
    )
    expect(url).not.toContain(SECRETS.key)
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(SECRETS.key)
    expect(init.credentials).toBe('omit')
    expect(String(init.body)).not.toContain(SECRETS.key)
  })

  it('reads 429 as the free limit and 403 as a refused key, with no key in the message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply({}, 429)),
    )
    const quota = await generate(payload, SECRETS.key, DEFAULT_MODEL).catch((e: unknown) => e)
    expect(quota).toBeInstanceOf(GeminiError)
    expect((quota as GeminiError).kind).toBe('quota')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply({}, 403)),
    )
    const refused = (await generate(payload, SECRETS.key, DEFAULT_MODEL).catch(
      (e: unknown) => e,
    )) as GeminiError
    expect(refused.kind).toBe('refused')
    expect(refused.message).not.toContain(SECRETS.key)
  })

  it('treats a network failure as unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    )
    const e = (await generate(payload, SECRETS.key, DEFAULT_MODEL).catch(
      (x: unknown) => x,
    )) as GeminiError
    expect(e.kind).toBe('retry')
  })
})

describe('the key lives on this device only', () => {
  it('is checked before it is saved, then removed with its model', async () => {
    expect((await saveAskKey('not a key')).ok).toBe(false)
    expect(getAskKey()).toBeNull()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ok({ ok: true })),
    )
    expect(await saveAskKey(`  ${SECRETS.key} `, 'gemini-3.8-flash')).toEqual({ ok: true })
    expect(getAskKey()).toBe(SECRETS.key)
    expect(getAskModel()).toBe('gemini-3.8-flash')
    expect([...store.keys()].sort()).toEqual(['delta:askKey', 'delta:askModel', 'delta:askUsage'])
    removeAskKey()
    expect(getAskKey()).toBeNull()
    expect(getAskModel()).toBe(DEFAULT_MODEL)
  })
  it('is shown masked', () => {
    expect(maskKey(SECRETS.key)).toBe('AQ.F••••••••ghij')
  })
  it('a refused key is not saved', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply({ error: 'API key not valid' }, 400)),
    )
    expect(await saveAskKey(SECRETS.key)).toEqual({ ok: false, error: 'Google refused this key.' })
    expect(getAskKey()).toBeNull()
  })
})

describe('the "/" shortcut', () => {
  it('opens Ask unless typing or using a modifier', () => {
    const key = { key: '/', ctrlKey: false, metaKey: false, altKey: false }
    expect(isAskShortcut(key, { tagName: 'BODY' } as unknown as EventTarget)).toBe(true)
    expect(isAskShortcut(key, { tagName: 'INPUT' } as unknown as EventTarget)).toBe(false)
    expect(isAskShortcut({ ...key, metaKey: true }, null)).toBe(false)
    expect(isAskShortcut({ ...key, key: 'a' }, null)).toBe(false)
  })
})
