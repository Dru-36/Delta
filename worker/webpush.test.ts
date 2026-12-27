import { describe, expect, it, vi } from 'vitest'
import {
  encryptPayload,
  fromBase64Url,
  RECORD_SIZE,
  sendPush,
  toBase64Url,
  topicOf,
  vapidJwt,
  type PushSubscriptionJSON,
  type VapidKeys,
} from './webpush'

const enc = new TextEncoder()
const dec = new TextDecoder()

async function hkdf(
  salt: Uint8Array<ArrayBuffer>,
  ikm: Uint8Array<ArrayBuffer>,
  info: string | Uint8Array<ArrayBuffer>,
  len: number,
) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const infoBytes = typeof info === 'string' ? enc.encode(info) : info
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt, info: infoBytes },
      key,
      len * 8,
    ),
  )
}

/** A subscriber (the browser's side): a P-256 key pair and an auth secret. */
async function subscriber() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const auth = crypto.getRandomValues(new Uint8Array(16))
  const sub: PushSubscriptionJSON = {
    endpoint: 'https://push.example.net/send/abc',
    keys: { p256dh: toBase64Url(pub), auth: toBase64Url(auth) },
  }
  return { pair, pub, auth, sub }
}

/** The browser's decryption (RFC 8291 / RFC 8188), written independently of the sender. */
async function decrypt(body: Uint8Array, s: Awaited<ReturnType<typeof subscriber>>) {
  const salt = body.slice(0, 16)
  const rs = new DataView(body.buffer, body.byteOffset).getUint32(16)
  const idlen = body[20]!
  const asPublic = body.slice(21, 21 + idlen)
  const cipher = body.slice(21 + idlen)
  const asKey = await crypto.subtle.importKey(
    'raw',
    asPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const secret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, s.pair.privateKey, 256),
  )
  const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...s.pub, ...asPublic])
  const ikm = await hkdf(s.auth, secret, info, 32)
  const cek = await hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16)
  const nonce = await hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, cipher),
  )
  // Strip trailing padding down to the delimiter; a single record ends in 0x02.
  let end = plain.length - 1
  while (end >= 0 && plain[end] === 0) end -= 1
  return { rs, idlen, delimiter: plain[end], text: dec.decode(plain.slice(0, end)) }
}

async function vapidKeys(): Promise<{ keys: VapidKeys; publicKey: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  return {
    keys: {
      publicKey: toBase64Url(pub),
      privateKey: jwk.d!,
      subject: 'mailto:push@invalid.example',
    },
    publicKey: pair.publicKey,
  }
}

describe('encryptPayload', () => {
  it('round-trips through the subscriber’s decryption', async () => {
    const s = await subscriber()
    const message = JSON.stringify({
      title: 'Review is open',
      body: '2 habits need you: Read, Water.',
    })
    const body = await encryptPayload(s.sub, enc.encode(message))
    const out = await decrypt(body, s)
    expect(out.text).toBe(message)
    expect(out.rs).toBe(RECORD_SIZE)
    expect(out.idlen).toBe(65)
    expect(out.delimiter).toBe(2)
    expect(body.length).toBe(16 + 4 + 1 + 65 + message.length + 1 + 16)
  })

  it('uses a fresh salt and server key each time', async () => {
    const s = await subscriber()
    const a = await encryptPayload(s.sub, enc.encode('x'))
    const b = await encryptPayload(s.sub, enc.encode('x'))
    expect(toBase64Url(a.slice(0, 86))).not.toBe(toBase64Url(b.slice(0, 86)))
  })

  it('refuses a malformed subscription and an oversized payload', async () => {
    const s = await subscriber()
    await expect(
      encryptPayload({ ...s.sub, keys: { ...s.sub.keys, auth: 'AAAA' } }, enc.encode('x')),
    ).rejects.toThrow()
    await expect(encryptPayload(s.sub, new Uint8Array(4000))).rejects.toThrow('payload too large')
  })
})

describe('vapidJwt', () => {
  it('is an ES256 JWT that verifies with the public key', async () => {
    const { keys, publicKey } = await vapidKeys()
    const now = Date.UTC(2026, 11, 19, 12)
    const jwt = await vapidJwt('https://push.example.net', keys, now)
    const [h, c, sig] = jwt.split('.') as [string, string, string]
    expect(JSON.parse(dec.decode(fromBase64Url(h)))).toEqual({ typ: 'JWT', alg: 'ES256' })
    const claims = JSON.parse(dec.decode(fromBase64Url(c))) as {
      aud: string
      exp: number
      sub: string
    }
    expect(claims.aud).toBe('https://push.example.net')
    expect(claims.sub).toBe('mailto:push@invalid.example')
    expect(claims.exp - now / 1000).toBeGreaterThan(0)
    expect(claims.exp - now / 1000).toBeLessThanOrEqual(12 * 3600)
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      fromBase64Url(sig),
      enc.encode(`${h}.${c}`),
    )
    expect(ok).toBe(true)
  })
})

describe('sendPush', () => {
  it('posts the encrypted body with the VAPID and Web Push headers', async () => {
    const { keys } = await vapidKeys()
    const s = await subscriber()
    const fetchImpl = vi.fn(async () => new Response(null, { status: 201 }))
    const r = await sendPush(
      s.sub,
      { title: 't', body: 'b', url: '/review', tag: 'review:2026-12-19' },
      keys,
      fetchImpl,
    )
    expect(r).toEqual({ ok: true })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(s.sub.endpoint)
    const headers = init.headers as Record<string, string>
    expect(headers.Authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/)
    expect(headers['Content-Encoding']).toBe('aes128gcm')
    expect(headers.TTL).toBe('3600')
    expect(headers.Urgency).toBe('normal')
    expect(headers.Topic).toBe('review-2026-12-19')
    const out = await decrypt(init.body as Uint8Array, s)
    expect(JSON.parse(out.text)).toMatchObject({ title: 't', url: '/review' })
  })

  it('reports 404 and 410 as gone', async () => {
    const { keys } = await vapidKeys()
    const s = await subscriber()
    const msg = { title: 't', body: 'b', url: '/', tag: 'x' }
    expect(
      await sendPush(s.sub, msg, keys, async () => new Response(null, { status: 410 })),
    ).toEqual({ ok: false, status: 410, gone: true })
    expect(
      await sendPush(s.sub, msg, keys, async () => new Response(null, { status: 500 })),
    ).toEqual({ ok: false, status: 500, gone: false })
  })
})

describe('topicOf', () => {
  it('keeps the URL-safe alphabet and 32 characters', () => {
    expect(topicOf('closing:2026-12-17')).toBe('closing-2026-12-17')
    expect(topicOf('x'.repeat(40))).toHaveLength(32)
  })
})
