// Review reminders by Web Push, at no cost: Workers KV holds the subscriptions and one schedule,
// and a Cron Trigger every 5 minutes sends what is due. Endpoints (all owner only):
//   GET  /api/push/key          the VAPID public key
//   POST /api/push/subscribe    { subscription, label }
//   POST /api/push/unsubscribe  { endpoint }
//   PUT  /api/push/schedule     { items: [{ tag, at, title, body, url, badge? }] }
//   POST /api/push/test         sends a test notification to every subscription now
// KV keys: sub:<sha256(endpoint)>, schedule, sent. The free tier allows 1000 writes a day, so
// the cron run writes only when it sent something.
import { checkOwner, type AuthEnv } from './auth'
import {
  fromBase64Url,
  sendPush,
  type PushMessage,
  type PushSubscriptionJSON,
  type VapidKeys,
} from './webpush'

/** The bits of Workers KV this file uses. */
export interface PushKV {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
  delete(key: string): Promise<void>
  list(options: { prefix: string; cursor?: string }): Promise<{
    keys: { name: string }[]
    list_complete: boolean
    cursor?: string
  }>
}

export interface PushEnv extends AuthEnv {
  PUSH: PushKV
  /** Uncompressed P-256 public key, base64url. A plain var. */
  VAPID_PUBLIC_KEY: string
  /** The raw private scalar d, base64url. Worker secret. */
  VAPID_PRIVATE_KEY: string
  /** Contact for push services. Optional; defaults to a generic non-personal address. */
  VAPID_SUBJECT?: string
}

export const SUB_PREFIX = 'sub:'
export const SCHEDULE_KEY = 'schedule'
export const SENT_KEY = 'sent'
export const MAX_ITEMS = 40
export const SEND_WINDOW_MS = 30 * 60 * 1000
export const SENT_KEEP_MS = 7 * 24 * 3600 * 1000
export const SCHEDULE_AHEAD_MS = 6 * 24 * 3600 * 1000
const DEFAULT_SUBJECT = 'mailto:push@invalid.example'

export interface ScheduleItem {
  tag: string
  at: string
  title: string
  body: string
  url: string
  badge?: number
}

interface StoredSub {
  subscription: PushSubscriptionJSON
  label: string
  createdAt: string
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

const authError = (status: 401 | 403 | 503) =>
  json(
    { error: status === 403 ? 'forbidden' : status === 401 ? 'unauthorized' : 'unavailable' },
    status,
  )

const configured = (env: PushEnv) =>
  Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.PUSH)

const vapidOf = (env: PushEnv): VapidKeys => ({
  publicKey: env.VAPID_PUBLIC_KEY,
  privateKey: env.VAPID_PRIVATE_KEY,
  subject: env.VAPID_SUBJECT || DEFAULT_SUBJECT,
})

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max

export async function subKey(endpoint: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)),
  )
  return SUB_PREFIX + [...digest.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function b64Len(v: unknown, len: number): boolean {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]+=*$/.test(v)) return false
  try {
    return fromBase64Url(v.replace(/=+$/, '')).length === len
  } catch {
    return false
  }
}

/** A browser PushSubscription.toJSON(), checked: an https endpoint and well-formed keys. */
export function parseSubscription(v: unknown): PushSubscriptionJSON | null {
  if (!isObj(v) || !str(v.endpoint, 1000) || !isObj(v.keys)) return null
  let url: URL
  try {
    url = new URL(v.endpoint)
  } catch {
    return null
  }
  if (url.protocol !== 'https:') return null
  const { p256dh, auth } = v.keys
  if (!b64Len(p256dh, 65) || !b64Len(auth, 16)) return null
  return { endpoint: v.endpoint, keys: { p256dh: p256dh as string, auth: auth as string } }
}

/** A schedule from the app, checked; null if any item is out of bounds. */
export function parseSchedule(v: unknown, nowMs: number): ScheduleItem[] | null {
  if (!isObj(v) || !Array.isArray(v.items) || v.items.length > MAX_ITEMS) return null
  const out: ScheduleItem[] = []
  for (const item of v.items as unknown[]) {
    if (!isObj(item)) return null
    const { tag, at, title, body, url, badge } = item
    if (!str(tag, 64) || !/^[A-Za-z0-9:_-]+$/.test(tag)) return null
    if (!str(title, 80) || !str(body, 240)) return null
    // A path in this app only: no other origin, no protocol-relative URL.
    if (!str(url, 100) || !url.startsWith('/') || url.startsWith('//') || url.includes('\\'))
      return null
    if (!str(at, 40)) return null
    const ms = Date.parse(at)
    if (!Number.isFinite(ms) || ms < nowMs - SEND_WINDOW_MS || ms > nowMs + SCHEDULE_AHEAD_MS)
      return null
    if (
      badge !== undefined &&
      (!Number.isInteger(badge) || (badge as number) < 0 || (badge as number) > 999)
    )
      return null
    out.push({
      tag,
      at: new Date(ms).toISOString(),
      title,
      body,
      url,
      ...(badge !== undefined ? { badge: badge as number } : {}),
    })
  }
  return out
}

async function allSubs(kv: PushKV): Promise<{ key: string; sub: StoredSub }[]> {
  const out: { key: string; sub: StoredSub }[] = []
  let cursor: string | undefined
  do {
    const page = await kv.list({ prefix: SUB_PREFIX, ...(cursor ? { cursor } : {}) })
    for (const { name } of page.keys) {
      const raw = await kv.get(name)
      if (!raw) continue
      try {
        out.push({ key: name, sub: JSON.parse(raw) as StoredSub })
      } catch {
        // A broken entry: skip it.
      }
    }
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
  return out
}

/** Sends one message to every subscription; deletes the ones the push service says are gone. */
async function sendToAll(
  env: PushEnv,
  message: PushMessage,
  fetchImpl: typeof fetch,
  subs: { key: string; sub: StoredSub }[],
) {
  const keys = vapidOf(env)
  let sent = 0
  let failed = 0
  let removed = 0
  const gone = new Set<string>()
  await Promise.all(
    subs.map(async ({ key, sub }) => {
      const r = await sendPush(sub.subscription, message, keys, fetchImpl)
      if (r.ok) sent += 1
      else if (r.gone) {
        gone.add(key)
        removed += 1
        await env.PUSH.delete(key)
      } else {
        failed += 1
        console.warn('push: send failed', r.status)
      }
    }),
  )
  // Later sends in the same run skip the removed ones.
  subs.splice(0, subs.length, ...subs.filter((s) => !gone.has(s.key)))
  return { devices: subs.length + removed, sent, failed, removed }
}

// ---------------------------------------------------------------------------------------------
// Endpoints

type Handler = (request: Request, env: PushEnv, fetchImpl?: typeof fetch) => Promise<Response>

/** Owner check and config check shared by every endpoint. */
const guarded =
  (
    inner: (request: Request, env: PushEnv, fetchImpl: typeof fetch) => Promise<Response>,
  ): Handler =>
  async (request, env, fetchImpl = fetch) => {
    const auth = await checkOwner(request, env, fetchImpl)
    if (!auth.ok) return authError(auth.status)
    if (!configured(env)) return json({ error: 'not_configured' }, 503)
    return inner(request, env, fetchImpl)
  }

export const handleKey: Handler = guarded(async (_r, env) => json({ key: env.VAPID_PUBLIC_KEY }))

export const handleSubscribe: Handler = guarded(async (request, env) => {
  const body = await readJson(request)
  const subscription = isObj(body) ? parseSubscription(body.subscription) : null
  if (!subscription || !isObj(body)) return json({ error: 'bad_request' }, 400)
  const label = typeof body.label === 'string' ? body.label.slice(0, 40) : 'Device'
  const stored: StoredSub = { subscription, label, createdAt: new Date().toISOString() }
  await env.PUSH.put(await subKey(subscription.endpoint), JSON.stringify(stored))
  return json({ ok: true })
})

export const handleUnsubscribe: Handler = guarded(async (request, env) => {
  const body = await readJson(request)
  if (!isObj(body) || !str(body.endpoint, 1000)) return json({ error: 'bad_request' }, 400)
  await env.PUSH.delete(await subKey(body.endpoint))
  return json({ ok: true })
})

export const handleSchedule: Handler = guarded(async (request, env) => {
  const items = parseSchedule(await readJson(request), Date.now())
  if (!items) return json({ error: 'bad_request' }, 400)
  await env.PUSH.put(SCHEDULE_KEY, JSON.stringify({ items, savedAt: new Date().toISOString() }))
  return json({ ok: true, count: items.length })
})

export const handleTest: Handler = guarded(async (_r, env, fetchImpl) => {
  const result = await sendToAll(
    env,
    {
      title: 'Delta',
      body: 'Reminders work on this device.',
      url: '/settings/reminders',
      tag: 'test',
    },
    fetchImpl,
    await allSubs(env.PUSH),
  )
  return json({ ok: true, ...result })
})

// ---------------------------------------------------------------------------------------------
// Cron

/** Items due now: at or before now, and no more than 30 minutes late. */
export function dueItems(
  items: ScheduleItem[],
  sent: Record<string, number>,
  nowMs: number,
): ScheduleItem[] {
  return items.filter((item) => {
    const at = Date.parse(item.at)
    return at <= nowMs && at > nowMs - SEND_WINDOW_MS && !Object.hasOwn(sent, item.tag)
  })
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

/**
 * One cron run: sends what is due to every device and records the tags. Two KV reads when
 * nothing is due, and a write to `sent` only when something went out.
 */
export async function runPushCron(
  env: PushEnv,
  nowMs = Date.now(),
  fetchImpl: typeof fetch = fetch,
) {
  if (!configured(env)) return { sent: 0 }
  const schedule = parseJson<{ items?: ScheduleItem[] }>(await env.PUSH.get(SCHEDULE_KEY), {})
  const items = Array.isArray(schedule.items) ? schedule.items : []
  // Nothing in the window: skip reading `sent` at all.
  if (dueItems(items, {}, nowMs).length === 0) return { sent: 0 }
  const sent = parseJson<Record<string, number>>(await env.PUSH.get(SENT_KEY), {})
  const due = dueItems(items, sent, nowMs)
  if (due.length === 0) return { sent: 0 }

  const subs = await allSubs(env.PUSH)
  let delivered = 0
  for (const item of due) {
    const message: PushMessage = {
      title: item.title,
      body: item.body,
      url: item.url,
      tag: item.tag,
      ...(item.badge !== undefined ? { badge: item.badge } : {}),
    }
    const r = await sendToAll(env, message, fetchImpl, subs)
    // Recorded once any device got it, or when no device can (none left). A run where every
    // device failed is left unrecorded, so the next run retries inside the 30-minute window.
    if (r.sent > 0 || r.devices === r.removed) {
      sent[item.tag] = nowMs
      delivered += 1
    }
  }
  if (delivered === 0) return { sent: 0 }
  for (const [tag, at] of Object.entries(sent)) if (nowMs - at > SENT_KEEP_MS) delete sent[tag]
  await env.PUSH.put(SENT_KEY, JSON.stringify(sent))
  return { sent: delivered }
}
