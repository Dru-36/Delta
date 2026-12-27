import { describe, expect, it, vi } from 'vitest'
import {
  dueItems,
  handleKey,
  handleSchedule,
  handleSubscribe,
  handleTest,
  handleUnsubscribe,
  parseSchedule,
  runPushCron,
  SCHEDULE_KEY,
  SENT_KEY,
  subKey,
  type PushEnv,
  type PushKV,
  type ScheduleItem,
} from './push'
import { toBase64Url } from './webpush'

const OWNER = 'owner@example.com'
const ORIGIN = 'https://delta-tracker.example.workers.dev'

/** In-memory KV with list(). */
function fakeKv() {
  const store = new Map<string, string>()
  const kv: PushKV & { store: typeof store } = {
    store,
    get: vi.fn(async (k: string) => store.get(k) ?? null),
    put: vi.fn(async (k: string, v: string) => void store.set(k, v)),
    delete: vi.fn(async (k: string) => void store.delete(k)),
    list: vi.fn(async ({ prefix }: { prefix: string }) => ({
      keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })),
      list_complete: true,
    })),
  }
  return kv
}

async function makeEnv() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
  ])) as CryptoKeyPair
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const PUSH = fakeKv()
  const env: PushEnv = {
    SUPABASE_URL: 'https://x.supabase.co',
    SUPABASE_ANON_KEY: 'anon',
    OWNER_EMAIL: OWNER,
    PUSH,
    VAPID_PUBLIC_KEY: toBase64Url(pub),
    VAPID_PRIVATE_KEY: jwk.d!,
  }
  return { env, kv: PUSH }
}

async function browserSub(endpoint = 'https://fcm.googleapis.com/fcm/send/abc') {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  return {
    endpoint,
    keys: {
      p256dh: toBase64Url(pub),
      auth: toBase64Url(crypto.getRandomValues(new Uint8Array(16))),
    },
  }
}

/** fetch routed by URL: Supabase's user check, else a push service answering `push`. */
function mockFetch(opts: { email?: string; push?: (url: string) => number } = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('/auth/v1/user')) return Response.json({ email: opts.email ?? OWNER })
    return new Response(null, { status: opts.push?.(url) ?? 201 })
  })
}

const req = (path: string, method: string, body?: unknown) =>
  new Request(ORIGIN + path, {
    method,
    headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })

const NOW = Date.UTC(2026, 11, 19, 14, 30)
const item = (tag: string, atMs: number, extra: Partial<ScheduleItem> = {}): ScheduleItem => ({
  tag,
  at: new Date(atMs).toISOString(),
  title: 'Review is open',
  body: 'Your review is open till 23:00.',
  url: '/review',
  ...extra,
})

describe('auth', () => {
  it('refuses anyone but the owner', async () => {
    const { env } = await makeEnv()
    const res = await handleKey(
      req('/api/push/key', 'GET'),
      env,
      mockFetch({ email: 'someone@example.com' }),
    )
    expect(res.status).toBe(403)
    const noToken = await handleKey(new Request(ORIGIN + '/api/push/key'), env, mockFetch())
    expect(noToken.status).toBe(401)
  })

  it('says not_configured without the VAPID keys', async () => {
    const { env } = await makeEnv()
    const res = await handleKey(
      req('/api/push/key', 'GET'),
      { ...env, VAPID_PRIVATE_KEY: '' },
      mockFetch(),
    )
    expect(res.status).toBe(503)
  })

  it('returns the public key', async () => {
    const { env } = await makeEnv()
    const res = await handleKey(req('/api/push/key', 'GET'), env, mockFetch())
    expect(await res.json()).toEqual({ key: env.VAPID_PUBLIC_KEY })
  })
})

describe('subscribe and unsubscribe', () => {
  it('stores the subscription under a hash of its endpoint, then removes it', async () => {
    const { env, kv } = await makeEnv()
    const sub = await browserSub()
    const res = await handleSubscribe(
      req('/api/push/subscribe', 'POST', { subscription: sub, label: 'iPhone' }),
      env,
      mockFetch(),
    )
    expect(res.status).toBe(200)
    const key = await subKey(sub.endpoint)
    expect(key).toMatch(/^sub:[0-9a-f]{32}$/)
    const stored = JSON.parse(kv.store.get(key)!) as {
      subscription: unknown
      label: string
      createdAt: string
    }
    expect(stored.subscription).toEqual(sub)
    expect(stored.label).toBe('iPhone')
    await handleUnsubscribe(
      req('/api/push/unsubscribe', 'POST', { endpoint: sub.endpoint }),
      env,
      mockFetch(),
    )
    expect(kv.store.has(key)).toBe(false)
  })

  it('refuses a non-https endpoint or bad keys', async () => {
    const { env, kv } = await makeEnv()
    const sub = await browserSub('http://push.example.net/x')
    expect(
      (
        await handleSubscribe(
          req('/api/push/subscribe', 'POST', { subscription: sub }),
          env,
          mockFetch(),
        )
      ).status,
    ).toBe(400)
    const bad = { ...(await browserSub()), keys: { p256dh: 'abc', auth: 'abc' } }
    expect(
      (
        await handleSubscribe(
          req('/api/push/subscribe', 'POST', { subscription: bad }),
          env,
          mockFetch(),
        )
      ).status,
    ).toBe(400)
    expect(kv.store.size).toBe(0)
  })
})

describe('schedule', () => {
  it('accepts a valid schedule', async () => {
    const { env, kv } = await makeEnv()
    const at = Date.now() + 3600_000
    const res = await handleSchedule(
      req('/api/push/schedule', 'PUT', { items: [item('review:2026-12-19', at, { badge: 2 })] }),
      env,
      mockFetch(),
    )
    expect(res.status).toBe(200)
    const saved = JSON.parse(kv.store.get(SCHEDULE_KEY)!) as { items: ScheduleItem[] }
    expect(saved.items).toEqual([item('review:2026-12-19', at, { badge: 2 })])
  })

  it('refuses out-of-bounds items', () => {
    const ok = (items: unknown[]) => parseSchedule({ items }, NOW) !== null
    expect(ok([item('a', NOW + 1000)])).toBe(true)
    expect(ok(Array.from({ length: 41 }, (_, i) => item(`a${i}`, NOW + 1000)))).toBe(false)
    expect(ok([item('a', NOW + 7 * 24 * 3600_000)])).toBe(false)
    expect(ok([item('a', NOW - 2 * 3600_000)])).toBe(false)
    expect(ok([item('a', NOW + 1000, { title: 'x'.repeat(81) })])).toBe(false)
    expect(ok([item('a', NOW + 1000, { url: 'https://evil.example/' })])).toBe(false)
    expect(ok([item('a', NOW + 1000, { url: '//evil.example/' })])).toBe(false)
    expect(ok([item('bad tag!', NOW + 1000)])).toBe(false)
    expect(ok([{ ...item('a', NOW + 1000), at: 'soon' }])).toBe(false)
    expect(parseSchedule({}, NOW)).toBeNull()
  })
})

describe('dueItems', () => {
  it('takes items up to 30 minutes late that were not sent', () => {
    const items = [
      item('now', NOW),
      item('late', NOW - 29 * 60_000),
      item('too-late', NOW - 31 * 60_000),
      item('future', NOW + 60_000),
      item('sent', NOW - 60_000),
    ]
    expect(dueItems(items, { sent: NOW - 60_000 }, NOW).map((i) => i.tag)).toEqual(['now', 'late'])
  })
})

describe('runPushCron', () => {
  it('reads only the schedule when nothing is due, and writes nothing', async () => {
    const { env, kv } = await makeEnv()
    kv.store.set(SCHEDULE_KEY, JSON.stringify({ items: [item('later', NOW + 3600_000)] }))
    const fetchImpl = mockFetch()
    expect(await runPushCron(env, NOW, fetchImpl)).toEqual({ sent: 0 })
    expect(kv.get).toHaveBeenCalledTimes(1)
    expect(kv.put).not.toHaveBeenCalled()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('sends a due item to every device once, records it and drops gone devices', async () => {
    const { env, kv } = await makeEnv()
    const a = await browserSub('https://fcm.googleapis.com/fcm/send/a')
    const b = await browserSub('https://web.push.apple.com/b')
    for (const s of [a, b])
      kv.store.set(
        await subKey(s.endpoint),
        JSON.stringify({ subscription: s, label: 'x', createdAt: '' }),
      )
    kv.store.set(SCHEDULE_KEY, JSON.stringify({ items: [item('review:2026-12-19', NOW - 60_000)] }))
    kv.store.set(SENT_KEY, JSON.stringify({ old: NOW - 8 * 24 * 3600_000, recent: NOW - 3600_000 }))
    const fetchImpl = mockFetch({ push: (url) => (url.includes('apple') ? 410 : 201) })

    expect(await runPushCron(env, NOW, fetchImpl)).toEqual({ sent: 1 })
    const pushes = fetchImpl.mock.calls.filter(([u]) => !String(u).includes('supabase'))
    expect(pushes).toHaveLength(2)
    expect(kv.store.has(await subKey(b.endpoint))).toBe(false)
    expect(kv.store.has(await subKey(a.endpoint))).toBe(true)
    const sent = JSON.parse(kv.store.get(SENT_KEY)!) as Record<string, number>
    expect(sent).toEqual({ recent: NOW - 3600_000, 'review:2026-12-19': NOW })

    // The next run finds it sent: no pushes, no writes.
    kv.put.mockClear()
    fetchImpl.mockClear()
    expect(await runPushCron(env, NOW + 5 * 60_000, fetchImpl)).toEqual({ sent: 0 })
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(kv.put).not.toHaveBeenCalled()
  })

  it('leaves an item unrecorded when every device failed, so the next run retries', async () => {
    const { env, kv } = await makeEnv()
    const a = await browserSub()
    kv.store.set(
      await subKey(a.endpoint),
      JSON.stringify({ subscription: a, label: 'x', createdAt: '' }),
    )
    kv.store.set(SCHEDULE_KEY, JSON.stringify({ items: [item('t', NOW)] }))
    expect(await runPushCron(env, NOW, mockFetch({ push: () => 503 }))).toEqual({ sent: 0 })
    expect(kv.store.has(SENT_KEY)).toBe(false)
  })
})

describe('handleTest', () => {
  it('sends to every device now', async () => {
    const { env, kv } = await makeEnv()
    const a = await browserSub()
    kv.store.set(
      await subKey(a.endpoint),
      JSON.stringify({ subscription: a, label: 'x', createdAt: '' }),
    )
    const res = await handleTest(req('/api/push/test', 'POST'), env, mockFetch())
    expect(await res.json()).toEqual({ ok: true, devices: 1, sent: 1, failed: 0, removed: 0 })
  })
})
