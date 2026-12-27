-- Daily food goals for Today's Food card: calories and macros to measure the Fitbit food log
-- against. Null means no goal (the card then shows intake only). Apply before deploying the app
-- version that writes them: until then the server refuses the columns and sync waits.
alter table profile
  add column if not exists goal_kcal integer check (goal_kcal between 800 and 6000),
  add column if not exists goal_protein_g integer check (goal_protein_g between 0 and 500),
  add column if not exists goal_carb_g integer check (goal_carb_g between 0 and 1000),
  add column if not exists goal_fat_g integer check (goal_fat_g between 0 and 400);
