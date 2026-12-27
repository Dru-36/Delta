-- Gyms: where you train. Each gym keeps its own history, so "last time", targets and records
-- compare only with workouts at the same gym. A routine has a home gym; a workout records the gym
-- it was done at. Each gym carries its own bar and plates for the plate maths.
-- Apply before deploying the app version that writes them: until then the server refuses the
-- table and columns, and sync waits.

create table gym (
  id uuid not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  name text not null,
  sort_order integer not null default 0,
  archived boolean not null default false,
  bar_kg numeric check (bar_kg >= 0 and bar_kg <= 50),
  plates_kg jsonb,
  primary key (user_id, id)
);

alter table routine add column if not exists gym_id uuid;
alter table workout_session add column if not exists gym_id uuid;
create index if not exists workout_session_gym_idx on workout_session (user_id, gym_id);

-- RLS, synced_at trigger, sync index and the 30-day purge, as for every other table.
alter table gym enable row level security;
create policy owner_all on gym for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger gym_synced_at before insert or update on gym for each row execute function set_synced_at();
create index gym_synced_idx on gym (user_id, synced_at);
insert into purge_tables values ('gym') on conflict do nothing;
