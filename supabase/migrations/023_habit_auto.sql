-- Habits that tick themselves from data (workout, sleep, steps, protein, no spend in chosen money
-- categories). habit.auto holds { source, hours?, goal?, categoryIds? }; null means manual.
-- habit_log.set_by says who set the day: 'auto' (from data) or 'user' (a tap, which data never
-- overrides); null for logs from before. Apply before deploying the app version that writes them:
-- until then the server refuses the columns and sync waits.
alter table habit add column if not exists auto jsonb;
alter table habit_log add column if not exists set_by text check (set_by in ('auto', 'user'));
