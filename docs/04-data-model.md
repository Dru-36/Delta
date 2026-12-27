# 4. Data model

The same 29 tables exist twice: in IndexedDB on the phone ([`src/db/db.ts`](../src/db/db.ts), typed in [`src/db/types.ts`](../src/db/types.ts)) and in Supabase Postgres ([`supabase/migrations/`](../supabase/migrations/)). The phone's copy is the source of truth.

## Rules every row follows

| Column | Set by | Meaning |
|---|---|---|
| `id` | Phone | A UUID (text on the life tables, see below), made on the phone so rows can be created offline and linked before upload. Some ids are deterministic (below). |
| `user_id` | Phone (server default `auth.uid()`) | The owner. Row-level security allows only `user_id = auth.uid()`. |
| `created_at` | Phone | ISO timestamp. |
| `updated_at` | Phone, on every change | Decides conflicts: the newer one wins, on the phone and on the server. Strictly increasing per device. |
| `deleted_at` | Phone | Soft delete. Null means live. Rows are purged 30 days after deletion. |
| `synced_at` | Server trigger only | When the server last accepted the row. The pull cursor. The phone never sends it. |

Other rules:
- **Dates are text** (`YYYY-MM-DD`, local calendar date), never timestamps, so a day never shifts with time zone.
- **No foreign keys on the server.** References are indexed columns; the phone keeps them consistent. Pushes still go parents-first (`SYNCED_TABLES` order).
- **Primary key on the server is `(user_id, id)`** (migration 006).
- **Derived values are never stored:** records, estimated 1RM, trend weight, streaks, summaries and every health score are computed on read.
- **Booleans and nulls aren't indexable** in IndexedDB, so those filters run in memory.

### Deterministic ids

Some rows must be the same row on every device, so two phones can't create two copies:

| Row | Id |
|---|---|
| `profile` | One fixed id |
| `day_log` | From the date |
| `health_day` | `uuidv5("health:" + date)` |
| `fitbit_workout` | `uuidv5("fitbit:" + Google data point name)` |
| `body_measurement` | From the date and site |
| Seeded exercises (and the dormant seeded foods) | Fixed ids from the seed files |
| `life_day`, `habit_log`, `budget_month` | From the date (and habit or category), as Arc did |
| `plan_block` (a check-in's moved block) | From the date, habit and check-in |
| `life_review` | From the kind and period (`week`, the Sunday that starts it), so a week has one review on every device |
| `life_settings` | One fixed id |

## Entity relationships

```mermaid
erDiagram
  routine ||--o{ routine_exercise : "has"
  exercise ||--o{ routine_exercise : "planned as"
  routine |o--o{ workout_session : "started from"
  workout_session ||--o{ session_exercise : "has"
  exercise ||--o{ session_exercise : "performed as"
  session_exercise ||--o{ session_set : "has"
  day_log }o--|| DATE : "one per"
  health_day }o--|| DATE : "one per"
  fitbit_workout }o--|| DATE : "on"
  body_measurement }o--|| DATE : "per site on"
  profile ||--|| OWNER : "one per"
```

## Active tables

### Training

| Table | Key fields | Notes |
|---|---|---|
| `exercise` | `name`, `tracking_type` (`weight_reps`, `bodyweight`, `cardio`), `primary_muscle`, `secondary_muscles[]`, `equipment`, `is_custom`, `archived` | About 150 seeded from `seed/exercises.json` on first sign-in; plus your own. |
| `gym` | `name`, `sort_order`, `archived`, `bar_kg`, `plates_kg[]` | Where you train (migration 019). Each gym keeps its own history; its bar and plates drive the plate maths there, null meaning the profile's or the default. |
| `routine` | `name`, `weekdays[]` (0 = Sunday), `sort_order`, `archived`, `gym_id` | A template. At most 10 active. `gym_id` is its home gym: workouts from it start there. |
| `routine_exercise` | `routine_id`, `exercise_id`, `sort_order`, `superset_group`, `planned_sets` (JSON: `set_type`, `target_reps_min`, `target_reps_max`, `target_kg`), `progression` (`double`, `linear`, `off`; null = double) | Planned sets are JSON because they're never queried on their own. |
| `workout_session` | `routine_id` (nullable), `gym_id` (nullable), `started_at`, `finished_at` (null while running), `note` | Independent of its routine once created. `gym_id` is where it was done; it can be changed during the workout. Null means no gym. |
| `session_exercise` | `session_id`, `exercise_id`, `sort_order`, `superset_group`, `note` | |
| `session_set` | `session_exercise_id`, `set_number`, `set_type` (`normal`, `warmup`, `drop`, `failure`), `weight_kg`, `reps`, `duration_seconds`, `distance_km`, `completed_at` (null = not ticked), `rir` (0–10) | One row per set: the basis for history, records, charts, volume and the streak. |

### Daily and body

| Table | Key fields | Notes |
|---|---|---|
| `day_log` | `date` (unique), `weight_kg`, `rest_day`, `food_complete` | One row per date. A typed weigh-in wins over a scale reading. `food_complete` is dormant. |
| `body_measurement` | `date`, `site` (one of 11), `cm` | One row per site per date. |
| `profile` | `sex`, `date_of_birth`, `height_cm`, `theme`, `sleep_need_min`, `bar_kg`, `plates_kg[]`, `steps_goal` (1,000–100,000; null = 10,000), `goal_kcal`, `goal_protein_g`, `goal_carb_g`, `goal_fat_g` (daily food goals; null = none), `goal` and `goal_rate_pct` (the plan the Weight card compares the week against); dormant: `activity_level`, `target_mode`, `macro_override`, `last_check_in` | One row. Null settings mean the app's default. |

### From Fitbit (written only by health sync)

| Table | Key fields | Notes |
|---|---|---|
| `health_day` | **Sleep:** `sleep_start`, `sleep_end`, minutes asleep, awake and in period, deep, light, REM and awake stage minutes, `sleep_efficiency_pct`, `sleep_timeline` (JSON, under 1 KB a night). **Vitals:** `hrv_ms`, `hrv_deep_ms`, `resting_hr`, `breathing_rate`, `spo2_pct`, `skin_temp_c` with Google's baseline and spread. **Activity:** four zone-minute columns, `steps`, `active_zone_minutes`, `vo2_max`, `calories_total`, `calories_active`. **Food log:** `calories_in`, `protein_g`, `carb_g`, `fat_g`, `meals` (JSON: kcal by meal). **Scale:** `scale_weight_kg`, `body_fat_pct`. **Meta:** `source`, `fetched_at` | One row per local date. The date is the night that *ended* that morning plus that day's activity. Every number is null when Google had nothing. |
| `fitbit_workout` | `date`, `start_time`, `end_time`, `exercise_type`, `name`, `active_min`, `avg_hr`, `kcal`, `steps`, `distance_m`, four zone-minute columns, `hidden`, `source`, `fetched_at` | One row per Google exercise session. Read-only except `hidden`. Transport is never stored. |

### Life (merged from Arc, migrations 021–023)

Arc's money, habits, goals, days, plan and reviews, now living in Delta. The Habits, Money and Record tabs, the evening review, Goals and Plan write them through [`src/life/services`](../src/life/services). Ids are **text**, not UUIDs, so rows brought over from Arc keep their ids and every reference between them. Money is whole **paise** (integers). Nested values are JSON. Arc's logic keeps its own camelCase types; [`src/life/rows.ts`](../src/life/rows.ts) converts to and from these rows.

| Table | Key fields | Notes |
|---|---|---|
| `account` | `name`, `type` (`cash`, `bank`, `credit_card`, `receivable`), `opening_balance`, `credit_limit`, due and statement days, `due_back`, `archived_at` | The balance is never stored: it is worked out from the opening balance and the transactions. |
| `money_category` | `name`, `monthly_budget`, `color`, `kind`, `category_group`, `period`, flags `rollover`, `earnings`, `apart`, `every_month` | `category_group` is Arc's `group` (a SQL keyword). |
| `budget_month` | `category_id`, `year`, `month_index` (0 = January), `amount` | A month's budget that differs from the category's usual one. |
| `money_transaction` | `date`, `amount`, `kind` (`expense`, `income`, `payment`, `transfer`, `refund`), `account_id`, `counterpart_account_id`, `category_id`, `note`, `labels`, `why`, `with_whom`, `capture_id`, `pre_map` | `capture_id` links a row to the bank SMS it came from; an entry made from an alert has an id made from it, so two devices make one row. `labels` also holds tags set by hand (`#Portugal`, or `-#Portugal` taken off); the tags themselves are in `life_settings` (`moneyTags`). |
| `goal` | `name`, `why`, `category`, `type`, `target_value`, `current_value`, `unit`, `linked_account_id`, `deadline`, `milestones` (JSON), `status` | |
| `habit` | `name`, `type` (`boolean`, `quantity`, `timer`, `checkins`), `target_value`, `frequency` (JSON), `goal_id`, `checkins` (JSON), `miss_reasons`, `auto` (JSON), `sort_order`, `archived_at` | `auto` is `{ source, hours?, goal?, upBy?, downBy?, categoryIds?, and? }` (migration 023), with `source` one of `workout`, `sleep`, `steps`, `protein`, `phone_times`, `no_spend`. `and` is a list of further parts with the same fields (`HabitAutoPart`), added on 19 Dec 2026 with no migration, since it lives in the existing JSON. Read it with `autoParts()`, which returns the first part and then each `and` part; every part must be met. For `phone_times`, `upBy` is the time before which the phone must stay untouched. Null means ticked by hand. Only boolean habits can be auto. At most 7 active habits (checked by the app). |
| `habit_log` | `habit_id`, `date`, `completed`, `excused` (a pause kind), `missed`, `value`, `checkins` (JSON), `set_by` (`auto` or `user`; null on older rows), `logged_at` | One per habit per date. `set_by` says who set the day: a tap (`user`) is never overridden by data (`auto`). |
| `life_day` | `date`, `plan_at`, `non_negotiables` (JSON), `safe_to_spend_paise`, `review_at`, `misses` (JSON), `verdict` (`won`, `lost`), `paused`, `unscored`, `prior_verdict` | One per date: the won-day rule's result and the evening review. |
| `plan_block` | `date`, `start` (HH:mm), `minutes`, `title`, `habit_id`, `checkin_id`, `done` | A block on the day's plan, on 15-minute steps. A check-in's block is stored only once moved off its default time. |
| `life_review` | `kind` (`week`, `month`), `period_key`, `completed_at`, `adjustment` (`add`, `drop`, `shrink`, `reschedule`, `skip`) | A finished review. The Record tab saves one per week (`period_key` is the week's Sunday). |
| `life_settings` | `data` (JSON) | Arc's settings, one row. The Ask (Gemini) key is never synced. `dayOffs` lists the days off: `id`, `kind`, `from`, `to` (null = until I'm back), `habits` (ids paused) and `except` (`date:habitId` taken back). |
| Every life table | `sample` | Marks Arc's demo rows. |

**Worker storage (KV, not synced).** Review reminders keep their state in the `PUSH` Workers KV namespace, never in Supabase or on the phone:

| Key | Holds |
|---|---|
| `sub:<sha256 of the push endpoint>` | One device's push subscription, a label and when it was made |
| `schedule` | The one reminder schedule: up to 40 items (`tag`, `at`, `title`, `body`, `url`, optional `badge`), replaced whole by the phone |
| `sent` | The tags already sent and when, kept 7 days so a reminder is not sent twice |

The `HEALTH` namespace holds `google:refresh` and `oauth:<state>` (see [Architecture](03-architecture.md#the-worker)).

## Dormant tables

Kept so features can return without a migration. Nothing on screen writes them now.

| Table | Was for |
|---|---|
| `food_item`, `food_unit` | Ingredient and packaged-food library with household units (seeded from IFCT 2017, USDA and INDB). |
| `recipe`, `recipe_ingredient` | Recipes, including 351 built-in Indian dishes. |
| `diary_entry` | Food diary, storing nutrition at logging time, with `ai_meta` for AI-logged entries. |
| `target` | Calorie and macro targets with the maintenance estimate behind each. |

## Phone-only tables

| Table | Holds |
|---|---|
| `outbox` | `seq`, `table`, `row_id`, `queued_at`: changes waiting to upload. Written in the same transaction as the change. |
| `rejected` | Rows the server refused, with the error. Retried on request. |
| `meta` | Key–value: per-table pull cursors (`lastPull:<table>`), last health sync result, health refill progress, and what the phone sent (`phoneTimes`, `phoneUse`; 90 days, never synced: each device collects it from the inbox). |

Browser `localStorage` holds only conveniences: the cached signed-in user (`tracker:user`) and the theme (`delta:theme`).

## Server-side behaviour

| Migration | What it adds |
|---|---|
| `001_foundation` | Workout tables, `profile`, `target`; RLS policy per table; `set_synced_at()` trigger; `purge_soft_deleted()` with a nightly pg_cron job at 03:00 UTC; `purge_tables` registry. |
| `002_lww_guard` | The trigger keeps the stored row if an upsert carries an older `updated_at`, but still bumps `synced_at` so the stale device pulls the winner. |
| `003_keepalive` | `keepalive()` for the GitHub Action that stops the free project pausing. |
| `004_food` | Food library, recipes, diary, `day_log`. |
| `005_body` | Body and target additions for milestone 5. |
| `006_per_user_keys` | Primary keys become `(user_id, id)`. |
| `007_builtin_dishes` | Built-in dish fields (`source`, `serving_label`, `note`, kind `dish`). |
| `008_goals` | `profile.goal`, `goal_rate_pct`; `target.maintenance_kcal`. |
| `009_ai_meta` | `diary_entry.ai_meta`. |
| `010_effort` | `session_set.rir`. |
| `011_progression_rule` | `routine_exercise.progression`. |
| `012_rest_day` | `day_log.rest_day`. |
| `013_health_day` | `health_day`. |
| `014_profile_settings` | Sleep need, bar, plates, and the now-unused rest times. |
| `015_body_measurement` | `body_measurement`. |
| `016_sleep_timeline` | `health_day.sleep_timeline`. |
| `017_fitbit_energy_workouts` | Energy, food log, scale columns on `health_day`; `fitbit_workout`. |
| `018_steps_goal` | `profile.steps_goal`. |
| `019_gyms` | `gym`; `routine.gym_id`, `workout_session.gym_id`. |
| `020_daily_goals` | `profile.goal_kcal`, `goal_protein_g`, `goal_carb_g`, `goal_fat_g`. |
| `021_life` | The 11 life tables (text ids, RLS, trigger, sync index, purge). |
| `022_account_balance` | Drops `account.balance`: it is derived, never stored. |
| `023_habit_auto` | `habit.auto` (jsonb) and `habit_log.set_by` (`auto` or `user`). |

001–023 are applied to the production project.

### Adding a table or column

1. Write the next numbered migration. For a new table, copy the loop at the end of `004_food.sql`: RLS, the owner policy, the `synced_at` trigger, the sync index, and registration in `purge_tables`.
2. Add the type to `src/db/types.ts` and to `TableRows`. Put a new table in `SYNCED_TABLES` after its parents.
3. Bump the Dexie version in `src/db/db.ts` with its indexes. Never edit an old version.
4. Add any `numeric` columns to `NUMERIC_COLUMNS` in `src/sync/normalize.ts`.
5. Make sure export includes it (`src/features/settings/exportData.ts`) and extend `export.test.ts`.
6. **Apply the migration in Supabase before deploying** the app version that writes it. Until then the server refuses those rows and they wait in the outbox.
