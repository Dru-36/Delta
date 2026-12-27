-- Life: Arc's money, habits, goals, days, plan and reviews, moved into Delta. Ids are text (not
-- uuid) so the ids Arc already has survive the move and every reference between rows stays intact;
-- new rows get crypto.randomUUID(). Money is whole paise (integers). Nested values are jsonb, which
-- the app reads. There are no foreign keys between these tables: the app keeps their integrity.
-- Apply before deploying the app version that writes them: until then the server refuses the
-- tables, and sync waits.

create table life_settings (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  data jsonb not null default '{}'::jsonb,
  primary key (user_id, id)
);

create table account (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  name text not null,
  type text not null,
  opening_balance integer not null,
  balance integer not null,
  archived_at timestamptz,
  credit_limit integer,
  due_day_of_month integer,
  statement_day_of_month integer,
  due_back text,
  notes text not null,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table money_category (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  name text not null,
  monthly_budget integer not null,
  color text not null,
  kind text,
  category_group text,
  period text,
  rollover boolean,
  earnings boolean,
  apart boolean,
  every_month boolean,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table budget_month (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  category_id text not null,
  year integer not null,
  month_index integer not null,
  amount integer not null,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table money_transaction (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  date text not null,
  amount integer not null,
  kind text not null,
  account_id text not null,
  counterpart_account_id text,
  category_id text,
  note text not null,
  recurring boolean,
  labels jsonb,
  adjustment boolean,
  capture_id text,
  why text,
  with_whom text,
  pre_map jsonb,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table goal (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  name text not null,
  description text,
  why text,
  category text not null,
  type text not null,
  target_value numeric,
  current_value numeric,
  unit text,
  linked_account_id text,
  deadline text,
  target_date text,
  milestones jsonb,
  habit_ids jsonb,
  status text not null,
  completed_at timestamptz,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table habit (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  name text not null,
  description text,
  icon text,
  color text,
  type text not null,
  target_value numeric,
  unit text,
  frequency jsonb not null default '{}'::jsonb,
  goal_id text,
  identity text,
  checkins jsonb,
  required_checkins integer,
  miss_reasons text,
  private boolean,
  sort_order integer not null,
  archived_at timestamptz,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table habit_log (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  habit_id text not null,
  date text not null,
  completed boolean not null default false,
  excused text,
  missed boolean,
  value numeric,
  checkins jsonb,
  note text,
  logged_at timestamptz not null,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table life_day (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  date text not null,
  plan_at timestamptz,
  non_negotiables jsonb not null default '[]'::jsonb,
  safe_to_spend_paise integer not null,
  review_at timestamptz,
  misses jsonb not null default '[]'::jsonb,
  verdict text,
  verdict_reason text,
  paused text,
  unscored boolean,
  prior_verdict jsonb,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table plan_block (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  date text not null,
  start text not null,
  minutes integer not null,
  title text not null,
  habit_id text,
  checkin_id text,
  done boolean,
  sample boolean not null default false,
  primary key (user_id, id)
);

create table life_review (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz,
  kind text not null,
  period_key text not null,
  completed_at timestamptz not null,
  adjustment text,
  sample boolean not null default false,
  primary key (user_id, id)
);

-- RLS, synced_at trigger, sync index and the 30-day purge, as for every other table.
alter table life_settings enable row level security;
create policy owner_all on life_settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger life_settings_synced_at before insert or update on life_settings for each row execute function set_synced_at();
create index life_settings_synced_idx on life_settings (user_id, synced_at);
insert into purge_tables values ('life_settings') on conflict do nothing;

alter table account enable row level security;
create policy owner_all on account for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger account_synced_at before insert or update on account for each row execute function set_synced_at();
create index account_synced_idx on account (user_id, synced_at);
insert into purge_tables values ('account') on conflict do nothing;

alter table money_category enable row level security;
create policy owner_all on money_category for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger money_category_synced_at before insert or update on money_category for each row execute function set_synced_at();
create index money_category_synced_idx on money_category (user_id, synced_at);
insert into purge_tables values ('money_category') on conflict do nothing;

alter table budget_month enable row level security;
create policy owner_all on budget_month for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger budget_month_synced_at before insert or update on budget_month for each row execute function set_synced_at();
create index budget_month_synced_idx on budget_month (user_id, synced_at);
create index budget_month_category_idx on budget_month (user_id, category_id, year, month_index);
insert into purge_tables values ('budget_month') on conflict do nothing;

alter table money_transaction enable row level security;
create policy owner_all on money_transaction for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger money_transaction_synced_at before insert or update on money_transaction for each row execute function set_synced_at();
create index money_transaction_synced_idx on money_transaction (user_id, synced_at);
create index money_transaction_date_idx on money_transaction (user_id, date);
insert into purge_tables values ('money_transaction') on conflict do nothing;

alter table goal enable row level security;
create policy owner_all on goal for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger goal_synced_at before insert or update on goal for each row execute function set_synced_at();
create index goal_synced_idx on goal (user_id, synced_at);
insert into purge_tables values ('goal') on conflict do nothing;

alter table habit enable row level security;
create policy owner_all on habit for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger habit_synced_at before insert or update on habit for each row execute function set_synced_at();
create index habit_synced_idx on habit (user_id, synced_at);
insert into purge_tables values ('habit') on conflict do nothing;

alter table habit_log enable row level security;
create policy owner_all on habit_log for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger habit_log_synced_at before insert or update on habit_log for each row execute function set_synced_at();
create index habit_log_synced_idx on habit_log (user_id, synced_at);
create index habit_log_habit_date_idx on habit_log (user_id, habit_id, date);
insert into purge_tables values ('habit_log') on conflict do nothing;

alter table life_day enable row level security;
create policy owner_all on life_day for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger life_day_synced_at before insert or update on life_day for each row execute function set_synced_at();
create index life_day_synced_idx on life_day (user_id, synced_at);
-- Not unique, like day_log: a day's id is derived from its date, so two devices write the same row,
-- and a unique index could only turn a sync race into a refused change.
create index life_day_date_idx on life_day (user_id, date);
insert into purge_tables values ('life_day') on conflict do nothing;

alter table plan_block enable row level security;
create policy owner_all on plan_block for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger plan_block_synced_at before insert or update on plan_block for each row execute function set_synced_at();
create index plan_block_synced_idx on plan_block (user_id, synced_at);
insert into purge_tables values ('plan_block') on conflict do nothing;

alter table life_review enable row level security;
create policy owner_all on life_review for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger life_review_synced_at before insert or update on life_review for each row execute function set_synced_at();
create index life_review_synced_idx on life_review (user_id, synced_at);
insert into purge_tables values ('life_review') on conflict do nothing;
