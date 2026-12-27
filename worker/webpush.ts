// Web Push with WebCrypto only: a VAPID JWT (RFC 8292) and aes128gcm payload encryption
// (RFC 8291 on RFC 8188). No push service account and no npm dependency.

const enc = new TextEncoder()

export interface PushSubscriptionJSON {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

export interface VapidKeys {
  /** Uncompressed P-256 public key (65 bytes), base64url. */
  publicKey: string
  /** The raw private scalar d (32 bytes), base64url. */
  privateKey: string
  /** "mailto:" or "https:" contact for push services. Never a personal address. */
  subject: string
}

export function toBase64Url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

async function hkdf(
  salt: Uint8Array<ArrayBuffer>,
  ikm: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8,
  )
  return new Uint8Array(bits)
}

/** The ECDSA signing key from the raw scalar and the public key it belongs to. */
async function vapidSigningKey(keys: VapidKeys): Promise<CryptoKey> {
  const pub = fromBase64Url(keys.publicKey)
  if (pub.length !== 65 || pub[0] !== 4)
    throw new Error('VAPID public key must be 65 bytes, uncompressed')
  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    d: keys.privateKey,
    x: toBase64Url(pub.slice(1, 33)),
    y: toBase64Url(pub.slice(33, 65)),
    ext: false,
  }
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
  ])
}

/** A VAPID JWT for one push service origin, valid for 12 hours at most. */
export async function vapidJwt(
  audience: string,
  keys: VapidKeys,
  nowMs = Date.now(),
): Promise<string> {
  const header = toBase64Url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const exp = Math.floor(nowMs / 1000) + 12 * 3600 - 60
  const claims = toBase64Url(enc.encode(JSON.stringify({ aud: audience, exp, sub: keys.subject })))
  const unsigned = `${header}.${claims}`
  // WebCrypto's ECDSA signature is already r || s (64 bytes), the form JWS wants.
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    await vapidSigningKey(keys),
    enc.encode(unsigned),
  )
  return `${unsigned}.${toBase64Url(new Uint8Array(sig))}`
}

export const RECORD_SIZE = 4096

/**
 * Encrypts a payload for one subscription as a single aes128gcm record (RFC 8291 section 3.4).
 * `salt` and `serverKeys` are for tests; leave them out to use fresh random ones.
 */
export async function encryptPayload(
  sub: PushSubscriptionJSON,
  payload: Uint8Array,
  opts: { salt?: Uint8Array<ArrayBuffer>; serverKeys?: CryptoKeyPair } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = fromBase64Url(sub.keys.p256dh)
  const authSecret = fromBase64Url(sub.keys.auth)
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('bad p256dh')
  if (authSecret.length !== 16) throw new Error('bad auth')
  if (payload.length > RECORD_SIZE - 16 - 1 - 86) throw new Error('payload too large')

  const server =
    opts.serverKeys ??
    ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
      'deriveBits',
    ])) as CryptoKeyPair)
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', server.publicKey))
  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, server.privateKey, 256),
  )

  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic)
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32)
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)

  // One record, so it is the last: the padding delimiter is 0x02 and no padding follows.
  const plain = concat(payload, new Uint8Array([2]))
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plain),
  )

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, RECORD_SIZE)
  header[20] = asPublic.length
  header.set(asPublic, 21)
  return concat(header, cipher)
}

/** A Topic header value: up to 32 characters of the URL-safe base64 alphabet. */
export function topicOf(tag: string): string {
  return tag.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 32)
}

export interface PushMessage {
  title: string
  body: string
  url: string
  tag: string
  badge?: number
}

export type SendResult = { ok: true } | { ok: false; status: number; gone: boolean }

/** Sends one notification to one subscription. 404 and 410 mean the subscription is gone. */
export async function sendPush(
  sub: PushSubscriptionJSON,
  message: PushMessage,
  keys: VapidKeys,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  const endpoint = new URL(sub.endpoint)
  const jwt = await vapidJwt(endpoint.origin, keys)
  const body = await encryptPayload(sub, enc.encode(JSON.stringify(message)))
  let res: Response
  try {
    res = await fetchImpl(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `vapid t=${jwt}, k=${keys.publicKey}`,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '3600',
        Urgency: 'normal',
        Topic: topicOf(message.tag),
      },
      body,
    })
  } catch {
    return { ok: false, status: 0, gone: false }
  }
  if (res.ok) return { ok: true }
  return { ok: false, status: res.status, gone: res.status === 404 || res.status === 410 }
}
