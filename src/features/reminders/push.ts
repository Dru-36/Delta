/**
 * Web Push on this device: turning reminders on and off, and talking to the Worker's owner-only
 * /api/push/* endpoints. Whether this device is on is kept in localStorage (it is per device).
 */
import { ownerEmail, supabase } from '../../auth/supabase'

const ENABLED_KEY = 'delta.reminders.enabled'
const SW_TIMEOUT_MS = 8000

export type PushStatus = 'unsupported' | 'blocked' | 'enabled' | 'off'
export type PushResult = { ok: true } | { ok: false; error: string }

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** Reminders turned on on this device (and the permission still granted). */
export function isPushEnabledHere(): boolean {
  return (
    pushSupported() &&
    Notification.permission === 'granted' &&
    localStorage.getItem(ENABLED_KEY) === '1'
  )
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), SW_TIMEOUT_MS)),
  ])
}

export async function pushStatus(): Promise<PushStatus> {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  if (!isPushEnabledHere()) return 'off'
  const reg = await registration()
  const sub = await reg?.pushManager.getSubscription()
  return sub ? 'enabled' : 'off'
}

async function token(): Promise<string | null> {
  const session = (await supabase?.auth.getSession())?.data.session
  if (!session) return null
  if (ownerEmail && session.user.email?.toLowerCase() !== ownerEmail) return null
  return session.access_token
}

/** Calls an owner-only push endpoint. */
export async function pushApi(
  path: 'key' | 'subscribe' | 'unsubscribe' | 'schedule' | 'test',
  method: 'GET' | 'POST' | 'PUT',
  body?: unknown,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  const t = await token()
  if (!t) return { ok: false, error: 'Sign in first.' }
  let res: Response
  try {
    res = await fetch(`/api/push/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${t}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    return { ok: false, error: 'No connection. Try again when online.' }
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (res.ok) return { ok: true, data }
  if (data.error === 'not_configured')
    return { ok: false, error: 'Reminders are not set up on the server yet.' }
  if (res.status === 401 || res.status === 403)
    return { ok: false, error: 'Only the owner can use reminders.' }
  return { ok: false, error: 'The server could not do that. Try again later.' }
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

/** A plain device name for the subscription list; nothing personal. */
function deviceLabel(): string {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Mac/.test(ua)) return 'Mac'
  if (/Windows/.test(ua)) return 'Windows'
  return 'Device'
}

/** Asks for permission, subscribes with the Worker's VAPID key and registers this device. */
export async function enablePush(): Promise<PushResult> {
  if (!pushSupported()) return { ok: false, error: 'This browser can’t show reminders.' }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted')
    return { ok: false, error: 'Notifications are blocked. Allow them in the browser’s settings.' }
  const reg = await registration()
  if (!reg)
    return { ok: false, error: 'The app’s offline worker isn’t running. Reload and try again.' }
  const key = await pushApi('key', 'GET')
  if (!key.ok) return key
  if (typeof key.data.key !== 'string') return { ok: false, error: 'The server sent no key.' }
  let sub: PushSubscription
  try {
    const existing = await reg.pushManager.getSubscription()
    // A subscription made with another key can't be used: replace it.
    if (existing) await existing.unsubscribe()
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(key.data.key),
    })
  } catch {
    return { ok: false, error: 'This device refused the subscription. Try again.' }
  }
  const saved = await pushApi('subscribe', 'POST', {
    subscription: sub.toJSON(),
    label: deviceLabel(),
  })
  if (!saved.ok) {
    await sub.unsubscribe().catch(() => {})
    return saved
  }
  localStorage.setItem(ENABLED_KEY, '1')
  return { ok: true }
}

/** Unregisters this device and drops its subscription. */
export async function disablePush(): Promise<PushResult> {
  localStorage.removeItem(ENABLED_KEY)
  const reg = await registration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return { ok: true }
  // Unsubscribed here even if the server misses this: its next send gets a 410 and drops it.
  await pushApi('unsubscribe', 'POST', { endpoint: sub.endpoint })
  await sub.unsubscribe().catch(() => {})
  return { ok: true }
}

export async function sendTestPush(): Promise<PushResult> {
  const r = await pushApi('test', 'POST')
  if (!r.ok) return r
  return Number(r.data.sent) > 0
    ? { ok: true }
    : { ok: false, error: 'No device took it. Turn reminders off and on again.' }
}
