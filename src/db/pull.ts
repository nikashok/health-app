/**
 * Incremental pull: Supabase → local, for rows created or changed outside this device
 * (e.g. added straight into Supabase). Runs on app open (bootstrapSync) and on
 * pull-to-refresh.
 *
 * - log_entries: re-reads the WHOLE 7-day window (log_date from 6 days before today to
 *   today, device-local) on every pull, regardless of updated_at, so a row dated ahead
 *   (e.g. planned in Supabase for tomorrow) arrives once its date enters the window.
 *   Re-reading is idempotent: last-write-wins skips rows that are already current.
 * - custom_foods (no date): only rows with updated_at at or after the stored cursor
 *   (minus a safety overlap).
 * - Both are keyset-paged on (updated_at, key) so equal timestamps never skip or loop.
 * - All-or-nothing: nothing local changes until every page has been fetched.
 * - Upserts into local keyed by sync_uuid (log_entries) / code (custom_foods), writing
 *   the table directly — NOT via the outbox — so pulled rows are never re-pushed.
 * - Conflicts: a local row with a queued push wins (it will overwrite remote when the
 *   outbox drains); otherwise last-write-wins on updated_at.
 * - Snapshots are stored verbatim; nothing is recomputed from food_code (rules 2, 6).
 * - Deletions are not pulled (no tombstones remotely): a row deleted in Supabase stays
 *   on the device. // TODO: tombstones (deleted_at) if remote deletes are ever needed.
 */
import { getDatabase } from './database';
import { newSyncId } from './sync';
import { requireUserId, supabase } from './supabase';
import {
  CUSTOM_COLUMNS,
  ENTRY_COLUMNS,
  afterFilter,
  customFoodParams,
  entryParams,
  localToday,
  logWindow,
  type LogWindow,
  pullSince,
  shouldApplyRemote,
} from './pullMerge';
import type { SqlDb, SqlValue } from './migrate';

type Row = Record<string, unknown>;
const DEFAULT_PAGE = 500;

interface PullSpec {
  table: 'log_entries' | 'custom_foods';
  key: 'sync_uuid' | 'code';
  columns: readonly string[];
  toParams: (r: Row, now: string) => SqlValue[] | null;
}
const SPECS: PullSpec[] = [
  // custom foods first, so any food an entry references is present by the time it lands
  { table: 'custom_foods', key: 'code', columns: CUSTOM_COLUMNS, toParams: customFoodParams },
  { table: 'log_entries', key: 'sync_uuid', columns: ENTRY_COLUMNS, toParams: entryParams },
];

const cursorKey = (t: string) => `pull_cursor:${t}`;

async function readCursor(db: SqlDb, table: string): Promise<string | null> {
  const r = await db.getFirstAsync<{ value: string | null }>(
    'SELECT value FROM sync_meta WHERE key = ?',
    cursorKey(table)
  );
  return r?.value ?? null;
}

/**
 * Remote log_entries in the window inserted without a sync_uuid (e.g. by hand in the
 * SQL editor) get one first, so local and remote share the key and a later push can't
 * duplicate them. The update bumps remote updated_at, so the fetch below picks them up.
 */
async function backfillRemoteSyncUuids(uid: string, win: LogWindow, page: number): Promise<void> {
  const { data, error } = await supabase
    .from('log_entries')
    .select('id')
    .eq('user_id', uid)
    .is('sync_uuid', null)
    .gte('log_date', win.from)
    .lte('log_date', win.to)
    .limit(page);
  if (error) throw error;
  for (const r of (data ?? []) as { id: number }[]) {
    const { error: e } = await supabase
      .from('log_entries')
      .update({ sync_uuid: newSyncId() })
      .eq('id', r.id)
      .is('sync_uuid', null);
    if (e) throw e;
  }
}

/**
 * Read one table's rows (all pages) without touching local: the whole window for
 * log_entries, changed-since-cursor for custom_foods. Returns the rows and the cursor to
 * store (custom_foods only) if — and only if — the whole pull is then applied.
 */
async function fetchTable(
  db: SqlDb,
  uid: string,
  spec: PullSpec,
  win: LogWindow,
  page: number
): Promise<{ rows: Row[]; cursor: string | null }> {
  const windowed = spec.table === 'log_entries';
  const since = windowed ? null : pullSince(await readCursor(db, spec.table));
  let after: { ts: string; key: string } | null = null;
  const all: Row[] = [];
  for (;;) {
    let q = supabase.from(spec.table).select('*').eq('user_id', uid);
    if (windowed) {
      q = q.not('sync_uuid', 'is', null).gte('log_date', win.from).lte('log_date', win.to);
    }
    if (after) q = q.or(afterFilter(spec.key, after.ts, after.key));
    else if (since) q = q.gte('updated_at', since);
    const { data, error } = await q
      .order('updated_at', { ascending: true })
      .order(spec.key, { ascending: true })
      .limit(page);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    if (rows.length === 0) break;
    all.push(...rows);
    const last = rows[rows.length - 1];
    // Raw server string (microsecond precision) — exact for the keyset comparison.
    after = { ts: last.updated_at as string, key: last[spec.key] as string };
    if (rows.length < page) break;
  }
  return { rows: all, cursor: windowed ? null : after?.ts ?? null };
}

/** Apply one table's rows locally (caller holds the transaction). Returns rows written. */
async function applyRows(db: SqlDb, spec: PullSpec, rows: Row[]): Promise<number> {
  const now = new Date().toISOString();
  const setList = spec.columns.map((c) => `${c} = ?`).join(', ');
  const update = `UPDATE ${spec.table} SET ${setList} WHERE ${spec.key} = ?`;
  const insert =
    `INSERT INTO ${spec.table} (${spec.columns.join(', ')}, ${spec.key}) ` +
    `VALUES (${spec.columns.map(() => '?').join(', ')}, ?)`;
  let written = 0;
  for (const r of rows) {
    const key = r[spec.key] as string;
    const params = spec.toParams(r, now);
    if (!params) {
      console.warn(`[pull] skipped invalid ${spec.table} row`, key);
      continue;
    }
    // Checked inside the transaction so a write queued meanwhile is respected.
    const pending = await db.getFirstAsync(
      'SELECT 1 FROM sync_outbox WHERE table_name = ? AND row_key = ?',
      spec.table,
      key
    );
    const local = await db.getFirstAsync<{ updated_at: string | null }>(
      `SELECT updated_at FROM ${spec.table} WHERE ${spec.key} = ?`,
      key
    );
    if (!shouldApplyRemote(r.updated_at as string, local, !!pending)) continue;
    await db.runAsync(local ? update : insert, ...params, key);
    written++;
  }
  return written;
}

let pulling: Promise<number> | null = null;
/**
 * Pull remote changes into local. Single-flight (a second caller awaits the first).
 * Returns the number of local rows inserted/updated. Not signed in → no-op (0).
 *
 * All-or-nothing: every page of both tables is fetched first; only then are the rows
 * and the custom_foods cursor written, in ONE local transaction. A failure anywhere (network,
 * a later page, a local write) leaves local data and the cursor exactly as they were.
 * `today` (local YYYY-MM-DD) is injectable for tests.
 */
export function pullFromSupabase(
  opts: { pageSize?: number; today?: string } = {}
): Promise<number> {
  const page = opts.pageSize ?? DEFAULT_PAGE;
  const win = logWindow(opts.today ?? localToday());
  if (pulling) return pulling;
  pulling = (async () => {
    let uid: string;
    try {
      uid = await requireUserId();
    } catch {
      return 0;
    }
    const db = getDatabase();
    await backfillRemoteSyncUuids(uid, win, page);
    const fetched: { spec: PullSpec; rows: Row[]; cursor: string | null }[] = [];
    for (const spec of SPECS) fetched.push({ spec, ...(await fetchTable(db, uid, spec, win, page)) });
    let total = 0;
    await db.withTransactionAsync(async () => {
      for (const f of fetched) {
        total += await applyRows(db, f.spec, f.rows);
        if (f.cursor) {
          await db.runAsync(
            'INSERT INTO sync_meta (key, value) VALUES (?, ?) ' +
              'ON CONFLICT(key) DO UPDATE SET value = excluded.value',
            cursorKey(f.spec.table),
            f.cursor
          );
        }
      }
    });
    return total;
  })().finally(() => {
    pulling = null;
  });
  return pulling;
}
