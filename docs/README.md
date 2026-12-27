# Delta documentation

Delta is a personal, phone-only training log and life tracker. It records every set you lift, compares it with last time, keeps a daily streak, and puts your Fitbit sleep, recovery and strain next to your training. Since December 2026 it also holds the owner's habits, goals, day plan and money (merged in from Arc). It is an installable web app (PWA) that works fully offline, syncs to the cloud in the background, and runs entirely on free tiers.

These docs describe Delta as it is in the code on **26 Dec 2026** (payments that sort themselves, tags and the twelve spending categories, on `main`). Where an older planning document disagrees with the code, the code wins, and the difference is listed under [Known drift](#known-drift) below.

## Reading order

| # | Document | What it answers | Read it if you are… |
|---|---|---|---|
| 1 | [Product](01-product.md) | What Delta is for, who it serves, what's in and out, how it got here | Anyone, first |
| 2 | [User flows](02-user-flows.md) | Every screen and the paths between them | Designing or testing a feature |
| 3 | [Architecture](03-architecture.md) | How the pieces fit: phone, sync, Supabase, the Worker, Google Health | Changing anything that stores or moves data |
| 4 | [Data model](04-data-model.md) | Every table, its fields and the rules all rows follow | Adding a field, a table or a migration |
| 5 | [Tech stack](05-tech-stack.md) | Each library and service, and why it was chosen | Adding a dependency or upgrading |
| 6 | [Domain logic](06-domain-logic.md) | The formulas: streak, progression, records, health scores, energy, won days, daily review and settling, auto-ticks, habit streaks, goal pace, safe to spend | Changing a number the app shows |
| 7 | [Development and operations](07-development-and-operations.md) | Set-up, tests, deploys, migrations, secrets, review reminders, staying free | Running, shipping or fixing Delta |
| 8 | [Ask](08-ask.md) | How Ask answers questions on the phone, and exactly what is sent to Google | Changing Ask, or checking its privacy |
| 9 | [Bank SMS capture](09-auto-capture.md) | Setting up the free SMS and email inbox (MacroDroid and Apps Script) that feeds Money › Sort payments | Setting up or fixing auto-capture |

The visual design system lives in [`DESIGN.md`](../DESIGN.md) at the repo root and is not repeated here.

## Other sources

| File | Status |
|---|---|
| [`DESIGN.md`](../DESIGN.md) | The "Lab" design system: tokens, type, components, screen roles. |
| [`README.md`](../README.md) | Quick start, deploy, and operational notes. |
| [`NOTICE`](../NOTICE) | Credits for the health scoring ported from Pulse (PolyForm Noncommercial). |

## Known drift

Things in older documents, or left in the code, that no longer match what Delta does. None of them break anything.

| Where | What it says | What's true now |
|---|---|---|
| `DESIGN.md` (Rest bar, tab dock, Settings) | A rest bar counts down between sets; Settings › Gym has rest times | The rest timer was removed in `d65131f` (Nov 2026). Session duration stays. |
| `profile` table | `rest_default_s`, `rest_barbell_s` columns | Still in the schema, no longer read. |
| Code | `food_item`, `food_unit`, `recipe`, `recipe_ingredient`, `diary_entry` tables; `POST /api/meal-parse` | Dormant. Kept so the module can return. `/food` routes redirect to Today. |
| Code | `target` table, adaptive maintenance in `src/domain/body/maintenance.ts` | Dormant. Daily food goals are set by hand (Settings › Daily goals); the profile's cut plan drives the Weight card's plan line, and the Energy screen reuses the trend-weight maths. |
