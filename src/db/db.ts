import { Dexie, type Table } from 'dexie'
import type { MetaEntry, OutboxEntry, RejectedEntry, TableName, TableRows } from './types'

type SyncedTables = { [K in TableName]: Table<TableRows[K], string> }

export class TrackerDB extends Dexie {
  // `declare` so class-field initialisation can't overwrite the tables Dexie attaches.
  declare profile: SyncedTables['profile']
  declare gym: SyncedTables['gym']
  declare exercise: SyncedTables['exercise']
  declare routine: SyncedTables['routine']
  declare routine_exercise: SyncedTables['routine_exercise']
  declare workout_session: SyncedTables['workout_session']
  declare session_exercise: SyncedTables['session_exercise']
  declare session_set: SyncedTables['session_set']
  declare target: SyncedTables['target']
  declare food_item: SyncedTables['food_item']
  declare food_unit: SyncedTables['food_unit']
  declare recipe: SyncedTables['recipe']
  declare recipe_ingredient: SyncedTables['recipe_ingredient']
  declare diary_entry: SyncedTables['diary_entry']
  declare day_log: SyncedTables['day_log']
  declare health_day: SyncedTables['health_day']
  declare fitbit_workout: SyncedTables['fitbit_workout']
  declare body_measurement: SyncedTables['body_measurement']
  declare life_settings: SyncedTables['life_settings']
  declare account: SyncedTables['account']
  declare money_category: SyncedTables['money_category']
  declare budget_month: SyncedTables['budget_month']
  declare money_transaction: SyncedTables['money_transaction']
  declare goal: SyncedTables['goal']
  declare habit: SyncedTables['habit']
  declare habit_log: SyncedTables['habit_log']
  declare life_day: SyncedTables['life_day']
  declare plan_block: SyncedTables['plan_block']
  declare life_review: SyncedTables['life_review']
  declare outbox: Table<OutboxEntry, number>
  declare meta: Table<MetaEntry, string>
  declare rejected: Table<RejectedEntry, [TableName, string]>

  constructor(name = 'tracker') {
    super(name)
    // Booleans and nulls are not indexable in IndexedDB, so filter those in memory.
    this.version(1).stores({
      profile: 'id, deleted_at',
      exercise: 'id, name, deleted_at',
      routine: 'id, sort_order, deleted_at',
      routine_exercise: 'id, routine_id, exercise_id, deleted_at',
      workout_session: 'id, started_at, routine_id, deleted_at',
      session_exercise: 'id, session_id, exercise_id, deleted_at',
      session_set: 'id, session_exercise_id, deleted_at',
      target: 'id, effective_date, deleted_at',
      outbox: '++seq, row_id, table',
      meta: 'key',
    })
    // Milestone 3: food. Existing tables are unchanged.
    this.version(2).stores({
      food_item: 'id, name, barcode, deleted_at',
      food_unit: 'id, food_item_id, deleted_at',
      recipe: 'id, name, deleted_at',
      recipe_ingredient: 'id, recipe_id, food_item_id, deleted_at',
      diary_entry: 'id, date, food_item_id, recipe_id, deleted_at',
      day_log: 'id, &date, deleted_at',
    })
    // Changes the server refused, one per row.
    this.version(3).stores({
      rejected: '[table+row_id]',
    })
    // Milestone 3 (recovery): one Google Health row per date.
    this.version(4).stores({
      health_day: 'id, &date, deleted_at',
    })
    // Milestone 4: body measurements, one row per site per date.
    this.version(5).stores({
      body_measurement: 'id, date, site, deleted_at',
    })
    // Google Health phase 2: workouts Fitbit recorded.
    this.version(6).stores({
      fitbit_workout: 'id, date, deleted_at',
    })
    // Gyms: where you train; a workout is compared only with workouts at the same gym.
    this.version(7).stores({
      gym: 'id, sort_order, deleted_at',
      workout_session: 'id, started_at, routine_id, gym_id, deleted_at',
    })
    // Life (merged from Arc): money, goals, habits, the plan and reviews.
    this.version(8).stores({
      life_settings: 'id, deleted_at',
      account: 'id, archived_at, deleted_at',
      money_category: 'id, name, deleted_at',
      budget_month: 'id, category_id, [category_id+year+month_index], deleted_at',
      money_transaction:
        'id, date, account_id, counterpart_account_id, category_id, kind, deleted_at',
      goal: 'id, status, linked_account_id, deleted_at',
      habit: 'id, sort_order, goal_id, deleted_at',
      habit_log: 'id, habit_id, date, [habit_id+date], deleted_at',
      life_day: 'id, &date, deleted_at',
      plan_block: 'id, date, habit_id, deleted_at',
      life_review: 'id, kind, period_key, deleted_at',
    })
  }

  synced<K extends TableName>(name: K): Table<TableRows[K], string> {
    return this.table(name) as unknown as SyncedTables[K]
  }
}

export const db = new TrackerDB()
