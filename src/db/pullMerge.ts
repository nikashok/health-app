/**
 * Pure helpers for the incremental pull (Supabase → local). No Supabase or SQLite
 * imports, so they are unit-tested directly (pullMerge.test.ts).
 *
 * The pull never recomputes nutrition: a remote log_entries row is a snapshot and is
 * stored exactly as given (CLAUDE.md rules 2 and 6). These helpers only decide WHETHER
 * a remote row may overwrite local, and reject rows that local CHECK constraints would
 * refuse (so one malformed external row can't block the whole pull).
 */
import type { SqlValue } from './migrate';

/**
 * Re-read this far behind the stored cursor on every pull. Re-reading is idempotent
 * (last-write-wins below skips rows that are already current), and the overlap absorbs
 * transactions that commit out of timestamp order and modest clock skew between this
 * device (whose pushed rows carry its own clock on insert) and the server.
 */
export const PULL_OVERLAP_MS = 60 * 60 * 1000;

/** Where to start reading: null = from the beginning (first pull). */
export function pullSince(cursor: string | null, overlapMs = PULL_OVERLAP_MS): string | null {
  if (!cursor) return null;
  const t = Date.parse(cursor);
  if (Number.isNaN(t)) return null;
  return new Date(t - overlapMs).toISOString();
}

/** log_entries pull window: log_date from `from` to `to` inclusive (YYYY-MM-DD). */
export interface LogWindow {
  from: string;
  to: string;
}
export const LOG_WINDOW_DAYS = 7;

/** Today and the 6 days before it. Pure date arithmetic on YYYY-MM-DD (no time zone). */
export function logWindow(today: string, days = LOG_WINDOW_DAYS): LogWindow {
  const [y, m, d] = today.split('-').map(Number);
  const from = new Date(Date.UTC(y, m - 1, d - (days - 1)));
  return { from: from.toISOString().slice(0, 10), to: today };
}

/** The device-local calendar date (log_date is a local date). */
export function localToday(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Normalise a Postgres timestamptz string to the ISO form the app writes locally. */
export function toLocalIso(ts: unknown, fallback: string): string {
  if (typeof ts !== 'string') return fallback;
  const t = Date.parse(ts);
  return Number.isNaN(t) ? fallback : new Date(t).toISOString();
}

/**
 * Last-write-wins, with local edits that are still queued for push always winning
 * (they will overwrite remote when the outbox drains).
 */
export function shouldApplyRemote(
  remoteUpdatedAt: string | null | undefined,
  local: { updated_at: string | null } | null,
  pendingPush: boolean
): boolean {
  if (pendingPush) return false;
  if (!local) return true;
  const r = Date.parse(remoteUpdatedAt ?? '');
  const l = Date.parse(local.updated_at ?? '');
  if (Number.isNaN(r)) return false;
  if (Number.isNaN(l)) return true;
  return r > l;
}

const MEALS = new Set(['breakfast', 'lunch', 'snack', 'dinner']);
const STATUSES = new Set(['planned', 'logged']);
const FOOD_TABLES = new Set(['foods', 'cooked_foods', 'custom']);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown): number | null => (isNum(v) ? v : null);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Local log_entries columns written by the pull, in this order. */
export const ENTRY_COLUMNS = [
  'log_date', 'meal_type', 'status', 'food_code', 'food_table', 'food_name',
  'measure_name', 'quantity', 'grams_total', 'kcal', 'protein_g', 'fat_g', 'carb_g',
  'fibre_g', 'created_at', 'updated_at',
] as const;

/**
 * A remote log_entries row → local column values (ENTRY_COLUMNS order), or null if
 * it would violate a local constraint. The kcal/macro snapshot is copied verbatim.
 */
export function entryParams(r: Record<string, unknown>, now: string): SqlValue[] | null {
  if (typeof r.sync_uuid !== 'string' || !r.sync_uuid) return null;
  if (typeof r.log_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.log_date)) return null;
  if (!MEALS.has(r.meal_type as string)) return null;
  if (!STATUSES.has(r.status as string)) return null;
  if (!FOOD_TABLES.has(r.food_table as string)) return null;
  if (typeof r.food_name !== 'string' || typeof r.measure_name !== 'string') return null;
  if (!isNum(r.quantity) || !isNum(r.grams_total) || !isNum(r.kcal)) return null;
  return [
    r.log_date, r.meal_type as string, r.status as string, strOrNull(r.food_code),
    r.food_table as string, r.food_name, r.measure_name, r.quantity, r.grams_total, r.kcal,
    numOrNull(r.protein_g), numOrNull(r.fat_g), numOrNull(r.carb_g), numOrNull(r.fibre_g),
    toLocalIso(r.created_at, now), toLocalIso(r.updated_at, now),
  ];
}

/** Local custom_foods columns written by the pull (excluding the `code` key). */
export const CUSTOM_COLUMNS = [
  'name', 'energy_kcal', 'protein_g', 'fat_g', 'carb_g', 'fibre_g', 'sodium_mg',
  'default_measure_name', 'default_grams_per_unit', 'created_at', 'updated_at',
] as const;

/** A remote custom_foods row → local values (CUSTOM_COLUMNS order), or null if invalid. */
export function customFoodParams(r: Record<string, unknown>, now: string): SqlValue[] | null {
  if (typeof r.code !== 'string' || !r.code) return null;
  if (typeof r.name !== 'string' || !r.name) return null;
  if (!isNum(r.energy_kcal)) return null;
  return [
    r.name, r.energy_kcal, numOrNull(r.protein_g), numOrNull(r.fat_g), numOrNull(r.carb_g),
    numOrNull(r.fibre_g), numOrNull(r.sodium_mg), strOrNull(r.default_measure_name),
    numOrNull(r.default_grams_per_unit), toLocalIso(r.created_at, now),
    toLocalIso(r.updated_at, now),
  ];
}

/**
 * PostgREST `or` filter for keyset paging on (updated_at, key): rows strictly after the
 * last one seen. Values are double-quoted because timestamps contain ':' and '.'.
 */
export function afterFilter(keyCol: string, ts: string, key: string): string {
  const q = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  return `updated_at.gt.${q(ts)},and(updated_at.eq.${q(ts)},${keyCol}.gt.${q(key)})`;
}
