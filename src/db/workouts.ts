/**
 * Workout data access — local-first with one-way backup to Supabase, like
 * body_measurements. Each write queues the row's sync_uuid in the same transaction.
 *
 * Workouts are a separate log: they never write to or read from log_entries, and the
 * optional kcal_burned is the user's own figure, shown for reference only (rule 7).
 */
import type { Workout, WorkoutEffort, WorkoutKind } from '@/types/db';

import { getDatabase } from './database';
import { enqueue, newSyncId, scheduleDrain } from './sync';
import {
  DELETE_WORKOUT,
  GET_WORKOUT,
  INSERT_WORKOUT,
  LATEST_WORKOUT,
  UPDATE_WORKOUT,
  WORKOUTS_BETWEEN,
  WORKOUTS_FOR_DATE,
} from './workoutsSql';

export interface WorkoutInput {
  done_on: string; // YYYY-MM-DD
  kind: WorkoutKind;
  duration_min: number;
  effort: WorkoutEffort;
  kcal_burned: number | null;
  note: string | null;
}

export async function getWorkout(uuid: string): Promise<Workout | null> {
  return (await getDatabase().getFirstAsync<Workout>(GET_WORKOUT, uuid)) ?? null;
}

export function getWorkoutsForDate(date: string): Promise<Workout[]> {
  return getDatabase().getAllAsync<Workout>(WORKOUTS_FOR_DATE, date);
}

export function getWorkoutsBetween(start: string, end: string): Promise<Workout[]> {
  return getDatabase().getAllAsync<Workout>(WORKOUTS_BETWEEN, start, end);
}

export async function getLatestWorkout(): Promise<Workout | null> {
  return (await getDatabase().getFirstAsync<Workout>(LATEST_WORKOUT)) ?? null;
}

/** Insert a new session (no `uuid`) or update an existing one, and queue it for backup. */
export async function saveWorkout(w: WorkoutInput, uuid?: string): Promise<string> {
  const db = getDatabase();
  const now = new Date().toISOString();
  const key = uuid ?? newSyncId();
  await db.withTransactionAsync(async () => {
    if (uuid) {
      await db.runAsync(
        UPDATE_WORKOUT,
        w.done_on, w.kind, w.duration_min, w.effort, w.kcal_burned, w.note, now, uuid
      );
    } else {
      await db.runAsync(
        INSERT_WORKOUT,
        key, w.done_on, w.kind, w.duration_min, w.effort, w.kcal_burned, w.note, now, now
      );
    }
    await enqueue(db, 'workouts', key);
  });
  scheduleDrain();
  return key;
}

/** Delete a session and queue it; the drain finds the row gone and deletes it remotely. */
export async function deleteWorkout(uuid: string): Promise<void> {
  const db = getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(DELETE_WORKOUT, uuid);
    await enqueue(db, 'workouts', uuid);
  });
  scheduleDrain();
}
