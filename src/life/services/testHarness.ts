/** Test helpers: a fresh in-memory Delta database for the life services. */
import { TrackerDB } from '../../db/db'
import { setCurrentUserId } from '../../db/repo'
import { setLifeDb } from './store'

let n = 0

/** A new empty database, signed in as a test user, and the life services pointed at it. */
export function freshLifeDb(): TrackerDB {
  const db = new TrackerDB(`life-test-${n++}`)
  setCurrentUserId('user-1')
  setLifeDb(db)
  return db
}

/** Sets a habit's creation time (the habit's first day), as Arc's tests did on the row. */
export async function setCreatedAt(db: TrackerDB, habitId: string, iso: string): Promise<void> {
  await db.habit.update(habitId, { created_at: iso })
}
