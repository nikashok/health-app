/**
 * workouts SQL (session log). Several rows per day, keyed by a client-owned sync_uuid.
 * Nothing here touches log_entries — workouts never enter intake math.
 */

const COLUMNS =
  'sync_uuid, done_on, kind, duration_min, effort, kcal_burned, note, created_at, updated_at';

export const GET_WORKOUT = `SELECT ${COLUMNS} FROM workouts WHERE sync_uuid = ?`;

/** One day's sessions, in the order they were logged. */
export const WORKOUTS_FOR_DATE = `
  SELECT ${COLUMNS} FROM workouts
   WHERE done_on = ?
   ORDER BY created_at ASC`;

/** Sessions in [start, end] (inclusive), oldest first — for weekly rollups. */
export const WORKOUTS_BETWEEN = `
  SELECT ${COLUMNS} FROM workouts
   WHERE done_on >= ? AND done_on <= ?
   ORDER BY done_on ASC, created_at ASC`;

/** The most recent session (prefills a new entry so a repeat routine is one tap). */
export const LATEST_WORKOUT = `
  SELECT ${COLUMNS} FROM workouts
   ORDER BY done_on DESC, created_at DESC
   LIMIT 1`;

export const INSERT_WORKOUT = `
  INSERT INTO workouts (${COLUMNS})
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;

/** Edit a session in place. created_at and the key stay; updated_at advances. */
export const UPDATE_WORKOUT = `
  UPDATE workouts
     SET done_on = ?, kind = ?, duration_min = ?, effort = ?, kcal_burned = ?, note = ?,
         updated_at = ?
   WHERE sync_uuid = ?`;

export const DELETE_WORKOUT = `DELETE FROM workouts WHERE sync_uuid = ?`;
