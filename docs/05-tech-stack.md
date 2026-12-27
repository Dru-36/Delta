# 5. Tech stack

Versions are the ranges in [`package.json`](../package.json) as of 12 Nov 2026.

## At a glance

| Layer | Choice | Version | Why this one |
|---|---|---|---|
| Language | TypeScript | ^6.0 | One language for the app, the Worker and the scripts; the type checker guards the data model shared by all three. |
| UI | React | ^19.3 | Mature and well supported for offline PWAs. |
| Routing | React Router | ^8.4 | `createBrowserRouter`, with lazy loading for the chart-heavy Progress screen. |
| Build | Vite | ^8.3 | Fast dev server and builds; first-class PWA and Tailwind plugins. |
| Styling | Tailwind CSS (Vite plugin) | ^4.3 | Fast, consistent mobile layouts. Design tokens are CSS variables in `src/index.css`; shared class strings in `src/components/ui.ts`. |
| PWA | vite-plugin-pwa (Workbox) | ^2.0 | Precaches the app shell, auto-updates, writes the manifest. Installable with no app store. |
| Local database | Dexie (IndexedDB) | ^4.4 | The source of truth for every screen. Transactions across tables make the outbox safe. |
| Live queries | dexie-react-hooks | ^4.4 | `useLiveQuery` re-renders a screen when the rows it read change, including changes from sync. |
| Cloud database and auth | Supabase (`@supabase/supabase-js`) | ^2.117 | Postgres with row-level security, Google sign-in, plain SQL export, free tier for one user. Used as storage and auth only. |
| Server | Cloudflare Workers + static assets | Wrangler ^4.147 | Free hosting with HTTPS (needed for install and camera), plus a few server endpoints on the same origin. |
| Server storage | Cloudflare KV | — | Two namespaces: the encrypted Google refresh token and short-lived OAuth state; and review-reminder subscriptions, schedule and sent tags. |
| Reminders | Web Push (VAPID, `aes128gcm`) on WebCrypto, with a Cloudflare Cron Trigger | — | Free, no library and no third-party service. Runs every 5 minutes in `worker/push.ts` and `worker/webpush.ts`; the phone shows it through `public/push-sw.js`. |
| AI (dormant) | Cloudflare Workers AI, Llama 4 Scout | — | Free daily allowance; open-weight model. Used only by the dormant meal parser. |
| Health data | Google Health API v4 | — | Replacement for the Fitbit Web API, which shut down in late 2026. |
| Charts | Recharts | ^3.10 | Enough for line and bar charts on a phone. Loaded on demand. |
| Ids | uuid | ^14.0 | `v5` for deterministic ids (health days, Fitbit workouts, measurements, seeds). Random ids use `crypto.randomUUID()`. |
| Export | fflate | ^0.8 | Zips the CSV export in the browser. |
| Fonts | Fontsource: Barlow Condensed, Inter (variable), JetBrains Mono (variable) | ^5.3 | Bundled, so no third-party font requests. Barlow Condensed heavy italic for titles and figures, Inter for text, JetBrains Mono for instrument readings. |
| Icons | Phosphor duotone drawings copied into `src/components/Icon.tsx`; small controls and the Facet logo hand-drawn in `src/components/icons.tsx` | — | MIT, credited in the file. No package. |

## Testing and quality

| Tool | Version | Used for |
|---|---|---|
| Vitest | ^5.0 | 51 unit test files: every calculation in `src/domain`, the sync engine against a fake remote (`src/test/fakeRemote.ts`), the Worker's handlers and Google response mapping, export. |
| fake-indexeddb | ^6.2 | Runs Dexie in Node for repo and sync tests. |
| Playwright | ^1.63 | 13 end-to-end specs in `tests/e2e`, in phone viewports, against a production build. |
| ESLint + typescript-eslint + react-hooks plugin | ^10.12 / ^8.71 / ^7.1 | Linting. |
| Prettier | ^3.9 | Formatting (`.prettierrc`). |

## Services and accounts

| Service | What for | Plan | Identifier |
|---|---|---|---|
| Cloudflare | Hosting, Worker, KV, Workers AI | Free | Worker `delta-tracker`, live at `delta-tracker.example.workers.dev` |
| Supabase | Postgres, auth | Free | Project `your-project` |
| Google Cloud | OAuth client and the Health API | Free | Your own project; consent screen External, In production, unverified |
| GitHub Actions | Supabase keep-alive, twice a week | Free | `.github/workflows/keepalive.yml` |

## Data sources

| Data | Source | Licence or terms |
|---|---|---|
| Exercise library | Built by `scripts/build-exercise-seed.ts` from an openly licensed exercise dataset; licence checked at build | See the script header |
| Health scoring | Ported from [Pulse](https://github.com/adityaongit/pulse) (and noop, whose scoring Pulse ported), with fixes | PolyForm Noncommercial; credits in `NOTICE` |
| Fitness level norms | FRIEND registry VO₂ max percentiles, as in Pulse | Published research |

## Installed but unused

These are in `package.json` but nothing imports them. They can be removed in a clean-up.

| Package | Probably left from |
|---|---|
| `lucide-react` | Before the hand-drawn icon set |
| `@fontsource-variable/archivo`, `@fontsource/big-shoulders-display`, `@fontsource/martian-mono` | Typeface exploration during the Delta rename and the Lab design system |

## Platform constraints

- **Target:** Chrome on Android, portrait, 360 px and up. iPhone isn't a target.
- **Worker CPU:** 10 ms per request on the free plan, so the Worker only fetches and reshapes; all scoring runs on the phone.
- **Google Health rate limit:** 5 requests a second; the Worker spaces calls 250 ms apart.
- **No Background Sync API:** sync runs on app events instead.
