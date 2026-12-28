import { getDb } from '@/db'

// The deployed database can differ from the local Turso target.
let initialized: Promise<void> | undefined
export async function hatcheryDb() {
  const db = getDb().$client
  initialized ??= db.execute(`
CREATE TABLE IF NOT EXISTS hatchery_receptions (
      user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      revision TEXT NOT NULL,
      board TEXT NOT NULL CHECK(json_valid(board)),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `).then(() => {}).catch(error => {
    initialized = undefined
    throw error
  })
  await initialized
  return db
}
