// Refuses a deploy whose build doesn't match .env.
//
// The app bakes its Supabase address and owner email into dist/ at build time, from .env. Wrangler
// runs this as its build step before every deploy (see "build" in wrangler.jsonc), so a missing
// build, or one made with other settings, stops here instead of shipping.
//
// Usage: node scripts/check-deploy.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const fail = (msg) => {
  console.error(`\n✘ Deploy check: ${msg}\n`)
  process.exit(1)
}

/** The VITE_* settings in .env. */
function settings(file) {
  const out = {}
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = /^\s*(VITE_[A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
  return out
}

if (!existsSync('.env')) fail('.env is missing, so there is nothing to check the build against.')
const env = settings('.env')
if (!env.VITE_SUPABASE_URL || !env.VITE_OWNER_EMAIL) fail('.env needs VITE_SUPABASE_URL and VITE_OWNER_EMAIL.')

const assets = join('dist', 'assets')
if (!existsSync(assets)) fail('no build in dist/. Run npm run deploy, which builds first.')
const bundle = readdirSync(assets)
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(join(assets, f), 'utf8'))
  .join('\n')

const host = new URL(env.VITE_SUPABASE_URL).host
if (!bundle.includes(host)) fail(`the build in dist/ doesn't use your database (${host}); it was made with other settings. Run npm run deploy, which builds first.`)
if (!bundle.toLowerCase().includes(env.VITE_OWNER_EMAIL.toLowerCase())) fail("the build in dist/ isn't locked to your owner email. Run npm run deploy, which builds first.")

console.log(`✔ Deploy check: the build uses ${host} and your owner email.`)
