// Generates a VAPID key pair for review reminders (Web Push). Prints both keys to the terminal
// only; nothing is written to disk.
//
//   node scripts/vapid-keys.mjs
//
// Then:
//   - VAPID_PUBLIC_KEY (uncompressed P-256 point, base64url): put it in wrangler.jsonc "vars".
//   - VAPID_PRIVATE_KEY (the raw 32-byte private scalar d, base64url):
//       npx wrangler secret put VAPID_PRIVATE_KEY   (paste it when asked)
//     and in .dev.vars for local runs (that file is git-ignored).
// Changing the keys later means every device must turn reminders off and on again.
import { webcrypto as crypto } from 'node:crypto'

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
])
const publicKey = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString(
  'base64url',
)
const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey)

console.log('VAPID_PUBLIC_KEY (a var in wrangler.jsonc):')
console.log(publicKey)
console.log('')
console.log(
  'VAPID_PRIVATE_KEY (a Worker secret: npx wrangler secret put VAPID_PRIVATE_KEY). Do not commit it:',
)
console.log(d)
