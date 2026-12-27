# Delta

An offline-first PWA for logging workouts, with a daily streak and recovery, sleep and strain from Fitbit through Google Health. It also tracks habits, goals, a day plan and money.

This is a personal project, shared as it is: one person per copy, on Android, with your own free Supabase, Cloudflare and Google Cloud accounts. All addresses and ids in this repo are placeholders. **Noncommercial use only**, see [Licence](#licence).

- **Train:** a dashboard of the week's volume, sessions, streak, records and sets per muscle above the routines; a full-screen timeline for the live session with records against last time; a finish summary, history and progress.
- **Today:** a dashboard of health rings, a day-verdict tile, food and activity from Fitbit, phone use, and the day's training.
- **Habits:** a swipeable card per habit with its streak, a 16-week heatmap and milestones. Habits can tick themselves from a workout, sleep, steps, protein, phone times or no spend, alone or several at once.
- **Daily review:** a 20:00 to 23:00 window to decide the day's manual habits. Auto habits settle at 1 AM, and optional Web Push reminders come from the Worker.
- **Goals, plan, money and record:** goal pace, a 15-minute day plan, a ledger with budget rings and safe-to-spend, and a Record tab with a report card and a year in pixels.

## Develop

```sh
git clone https://github.com/Dru-36/Delta.git && cd Delta
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: calculations, local database, sync
npm run e2e        # Playwright in phone viewports (builds first)
npm run lint
```

Without a `.env` the app runs in **local-only mode**: everything works and is stored on the device, but there is no sign-in or sync. Rows created this way are moved to your account on first sign-in.

## Connect Supabase

1. Create a Supabase project. Check the current free-tier terms at the time you set it up. Free projects can be paused after a period of inactivity, so note how that works and how to restore one.
2. In the SQL editor, run each file in `supabase/migrations/` in order. The `pg_cron` extension must be available. It's enabled by the first migration.
3. **Auth → Providers → Google:** enable it with a Google Cloud OAuth client. Turn off every other provider.
4. **Auth → URL configuration:** add the deployed URL and `http://localhost:5173` as redirect URLs.
5. Copy `.env.example` to `.env` and fill in the project URL, anon key and owner email.
6. Sign in once, then turn off **Auth → Allow new users to sign up**. The app also signs out any account whose email isn't `VITE_OWNER_EMAIL`, and row-level security limits every table to its owner.

## Deploy (Cloudflare)

```sh
npm run deploy     # builds with .env, then uploads dist/ as static assets
```

- Before the first deploy, put your own values in `wrangler.jsonc` (owner email, Google client id, VAPID public key, KV namespace ids) and replace `delta-tracker.example.workers.dev` in `index.html`.
- Hosted as a Cloudflare Worker with static assets, configured in `wrangler.jsonc`. Only `/api/*` reaches the Worker code in `worker/`; everything else is a static file, and unknown paths serve `index.html`. The privacy policy is a static page at `/privacy` (`public/privacy.html`).
- **Migrations before deploys.** When a commit adds a file to `supabase/migrations/`, run it in the SQL editor *before* deploying that commit. Until the column or table exists, the server refuses those rows and sync waits.
- The `VITE_*` values are baked in at build time from the local `.env`.

## How data flows

- Screens read and write only IndexedDB (Dexie), through `src/db/repo.ts`. Each write and its outbox entry commit in one transaction.
- `src/sync/engine.ts` pushes the outbox to Supabase, then pulls rows whose server `synced_at` is newer than the last pull. Last write wins on `updated_at`.
- Sync runs on app open, on returning to the app, when the connection comes back, and 3 s after any write.
- The server has no foreign keys between tables. The phone enforces references, so a push can never get stuck on ordering.
- All tunable constants live in `src/domain/config.ts`.

## Google Health (Fitbit)

Settings › Google Health connects the owner's Fitbit data through Google's Health API (the Fitbit Web API shut down in late 2026). Code: `worker/health.ts`, `worker/healthMap.ts`, `src/features/health/`, scoring in `src/domain/health/`.

- **Connect.** `POST /api/health/connect` (owner only) returns Google's consent URL with PKCE and a single-use state kept 10 minutes in KV. Google redirects to `/api/health/callback`, which stores the refresh token AES-GCM-encrypted in KV under `google:refresh`. The token never reaches the app, the database or logs. Disconnect revokes it and deletes the key.
- **Data.** On app open, on return to the foreground (at most hourly after a good run, at once after a failed or cut-off one) and on Refresh, the app asks `GET /api/health/days` for missing dates: 30 days on the first run, and always the last 3 because Fitbit data arrives late. Long ranges go in 10-day pieces, oldest first, each saved before the next, so closing the app mid-fetch keeps what arrived. Today, the health screens and Settings show "Updated 09:42" with Refresh (or Retry). The Worker fetches each daily type once, 250 ms apart (Google allows 5 requests a second), and returns rows trimmed to the `health_day` columns. The app upserts one row per date through the outbox, so the data is offline and synced like everything else.
- **Sleep timeline.** The `sleep` payload already carries each stage stretch, Google's short awakenings and out-of-bed spells; `healthMap.ts` keeps them for the main sleep as `sleep_timeline` (jsonb, minutes from `sleep_start`, under 1 KB a night). No extra Google requests. Nights synced before it existed get one on the next 30-day refetch.
- **Phase 2: energy, food, scale and workouts.** The same request also fetches `total-calories` and `active-energy-burned` (daily rollups), the Fitbit `nutrition-log` (kcal, macros and kcal by meal per local date), `weight` and `body-fat` (the day's last reading) into new `health_day` columns, and `exercise` sessions into the `fitbit_workout` table (`workouts` in the response; id from Google's data point name; a refetch never touches `hidden` or `deleted_at`). Transport and other non-training types (`NON_TRAINING` in `src/domain/health/fitbitWorkouts.ts`, e.g. motorcycle rides) are dropped in the Worker. The food log needs the extra scope `googlehealth.nutrition.readonly`: until you reconnect in Settings, that one type gets a 403 and is skipped, and `/api/health/status` says `food: false`. Apply `supabase/migrations/017_fitbit_energy_workouts.sql` before deploying.
- **Scores** (recovery, sleep, strain and its target, health monitor, fitness level, Pulse Age) are computed on the phone by `scoreDay` and never stored. They are ported from [Pulse](https://github.com/adityaongit/pulse) under the PolyForm Noncommercial licence; see `NOTICE`.
- **Zero cost.** The minute-by-minute heart-rate stream is never fetched. Strain uses Google's daily time-in-heart-rate-zone instead, so the Worker stays within the free plan's 10 ms of CPU per request.
- **Google Cloud project:** Google Health API enabled; consent screen External and **In production** (Testing makes refresh tokens expire after 7 days); app unverified, which means a one-time "unverified app" warning when connecting; scopes `googlehealth.sleep.readonly`, `googlehealth.health_metrics_and_measurements.readonly`, `googlehealth.activity_and_fitness.readonly`, `googlehealth.nutrition.readonly`; web client with redirect URI `https://delta-tracker.example.workers.dev/api/health/callback`.
- **Worker config.** `GOOGLE_HEALTH_CLIENT_ID` is a var in `wrangler.jsonc`; the KV namespace is bound as `HEALTH`. Two secrets:
  ```sh
  npx wrangler secret put GOOGLE_HEALTH_CLIENT_SECRET   # then paste the secret at the prompt, not on the command line
  openssl rand -base64 32 | tr -d '\n' | npx wrangler secret put HEALTH_TOKEN_KEY
  ```
  Changing `HEALTH_TOKEN_KEY` makes the stored token unreadable; reconnect in Settings afterwards. Rotating the client secret needs the same reconnect.

## Review reminders (Web Push)

Settings › Reminders turns on notifications for the evening review (20:00 to 23:00) on each device. The Worker keeps subscriptions and one schedule in a second KV namespace, bound as `PUSH`, and a Cron Trigger (`*/5 * * * *`) sends what is due. Code: `worker/push.ts`, `worker/webpush.ts`, `public/push-sw.js`, `src/features/reminders/`. Notifications never name private habits.

```sh
node scripts/vapid-keys.mjs                 # prints a key pair; writes nothing to disk
# put the public key in wrangler.jsonc vars as VAPID_PUBLIC_KEY, then:
npx wrangler secret put VAPID_PRIVATE_KEY   # paste the private key at the prompt
npx wrangler kv namespace create PUSH       # bind it as PUSH in wrangler.jsonc
```

For local runs the private key goes in `.dev.vars` (git-ignored). Changing the keys means each device turns reminders off and on again. Settings › Reminders › Send a test checks a device.

## AI meal logging (Worker, unused)

Food tracking was removed from the app, so nothing calls this endpoint now; it is kept in `worker/` in case it returns. "Describe your meal" sent the text to `POST /api/meal-parse`, the app's only server code (`worker/`). The endpoint:
- checks the caller is the owner (Supabase token → `/auth/v1/user`)
- asks Llama 4 Scout on Cloudflare Workers AI to list the foods and portions
- returns that list. The phone matches each item to the food library (`src/features/food/ai/match.ts`) and you confirm.

The model never supplies nutrition. Every logged calorie comes from the library.

- **Cost:** Workers AI's free allowance is 10,000 neurons a day, reset at 05:30 IST. A text meal uses about 25. Over the allowance the endpoint returns `quota` until the reset; the free plan never bills.
- **Secrets:** the Worker reads `SUPABASE_URL` and `SUPABASE_ANON_KEY` from Worker secrets. Set them once, from `.env`:
  ```sh
  npx wrangler secret put SUPABASE_URL        # paste VITE_SUPABASE_URL
  npx wrangler secret put SUPABASE_ANON_KEY   # paste VITE_SUPABASE_ANON_KEY
  ```
- **Local dev:** put the same two lines in `.dev.vars` (gitignored), then run `npm run build && npx wrangler dev`. This serves the app and the Worker, and calls the real model, which uses the allowance. Plain `npm run dev` has no `/api`.
- **Accuracy:** AI-logged entries carry `ai_meta`. Settings shows how often suggestions were kept unchanged.

## Seed data

`seed/exercises.json` is built by `scripts/build-exercise-seed.ts` from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain).

## Staying on the free tier

- **Backups.** The free Supabase plan has none. Use **Settings → Export your data** (JSON, or a zip of CSVs) now and then, and keep the file somewhere safe.
- **Pausing.** Free projects pause after a week without database activity. `.github/workflows/keepalive.yml` calls the `keepalive()` SQL function twice a week (add the repository variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to switch it on), so a week away from the app doesn't pause it. If it ever does pause, restore it from the Supabase dashboard (possible for up to a year). The app keeps working offline in the meantime and syncs once the project is back.
- **Cloudflare free plan.** Workers allow 100,000 requests a day and 10 ms of CPU per request; KV allows 1,000 writes a day; the free plan allows 5 cron triggers and Delta uses one. The app's Worker use is a few dozen requests and a handful of writes a day (the reminder cron writes only when it sends).
- **No payment methods.** Don't add one to Supabase, Cloudflare or Google Cloud. Without one, hitting a limit only stops syncing; nothing can be billed.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE). The health scoring in `src/domain/health/` is derived from [Pulse](https://github.com/adityaongit/pulse) and [noop](https://github.com/ryanbr/noop), which use the same licence; [NOTICE](NOTICE) has the credits and must stay with any copy.
