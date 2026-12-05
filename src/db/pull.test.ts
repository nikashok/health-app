/**
 * End-to-end test of the incremental pull against a real SQLite engine (sql.js, with
 * the bundled ifct2017.db and the real migrations) and an in-memory fake of the
 * Supabase query builder. Fixture = the Dec 4, 2026 rows added straight into Supabase.
 */
import { readFileSync } from 'fs';
import path from 'path';
import initSqlJs from 'sql.js';

import { runMigrations, type SqlDb } from './migrate';
import { createSqlDb } from './sqljsAdapter';

type Row = Record<string, any>;
const UID = 'user-1';
const TS = '2026-12-04T21:22:19.212747+00:00'; // all 13 external rows share one timestamp

// ---- fake Supabase ----------------------------------------------------------
const remote: Record<string, Row[]> = { log_entries: [], custom_foods: [] };
const remoteWrites: { table: string; op: string; values: Row }[] = [];
let mockFailOnSelect = 0; // fail the Nth select (0 = never)
let mockSelects = 0;
let serverClock = Date.parse('2026-12-04T22:00:00Z');
const serverNow = () => new Date((serverClock += 1000)).toISOString().replace('Z', '000+00:00');

function mockBuilder(table: string) {
  const filters: ((r: Row) => boolean)[] = [];
  const orders: string[] = [];
  let limit = Infinity;
  let update: Row | null = null;
  const b: any = {
    select: () => b,
    update: (v: Row) => ((update = v), b),
    eq: (c: string, v: any) => (filters.push((r) => r[c] === v), b),
    is: (c: string, v: null) => (filters.push((r) => r[c] === v || r[c] === undefined), b),
    not: (c: string, _op: 'is', v: null) => (filters.push((r) => r[c] != v), b),
    gte: (c: string, v: string) => (filters.push((r) => Date.parse(r[c]) >= Date.parse(v)), b),
    lte: (c: string, v: string) => (filters.push((r) => Date.parse(r[c]) <= Date.parse(v)), b),
    or: (expr: string) => {
      const m = expr.match(/^updated_at\.gt\."(.*)",and\(updated_at\.eq\."(.*)",(\w+)\.gt\."(.*)"\)$/);
      if (!m) throw new Error(`unexpected or(): ${expr}`);
      const [, ts, , key, kv] = m;
      filters.push((r) => r.updated_at > ts || (r.updated_at === ts && r[key] > kv));
      return b;
    },
    order: (c: string) => (orders.push(c), b),
    limit: (n: number) => ((limit = n), b),
    then: (resolve: (v: any) => void) => {
      const hit = remote[table].filter((r) => filters.every((f) => f(r)));
      if (update) {
        for (const r of hit) Object.assign(r, update, { updated_at: serverNow() });
        remoteWrites.push({ table, op: 'update', values: update });
        return resolve({ data: null, error: null });
      }
      if (++mockSelects === mockFailOnSelect) {
        return resolve({ data: null, error: { message: 'network down' } });
      }
      const sorted = [...hit].sort((a, b2) => {
        for (const c of orders) if (a[c] !== b2[c]) return a[c] < b2[c] ? -1 : 1;
        return 0;
      });
      resolve({ data: sorted.slice(0, limit).map((r) => ({ ...r })), error: null });
    },
  };
  return b;
}

jest.mock('./supabase', () => ({
  supabase: {
    from: (t: string) => mockBuilder(t),
    auth: { getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }) },
  },
  requireUserId: async () => 'user-1',
}));
let mockDb: SqlDb;
jest.mock('./database', () => ({ getDatabase: () => mockDb }));

// eslint-disable-next-line import/first
import { pullFromSupabase } from './pull';

// ---- fixtures (as in Supabase on Dec 4) --------------------------------------
const CUSTOM: Row[] = [
  ['CUST-MX8PORK1-RB', 'Pork ribs', 397, 29, 30, 0, 0, 'piece', 40],
  ['CUST-MX8JUIC1-PK', 'Packed fruit juice', 55, 0.2, 0, 13.5, 0, 'ml', 1],
  ['CUST-MX8RAMN1-CE', 'Chicken ramen with half-boiled egg', 100, 5.1, 3.6, 12, 0.4, 'bowl', 550],
].map(([code, name, energy_kcal, protein_g, fat_g, carb_g, fibre_g, m, g]) => ({
  user_id: UID, code, name, energy_kcal, protein_g, fat_g, carb_g, fibre_g, sodium_mg: null,
  default_measure_name: m, default_grams_per_unit: g, created_at: TS, updated_at: TS,
}));
const ENTRIES: Row[] = (
  [
    ['eea48f6f-24048e37-278ba1f6', 'lunch', 'CUST-MUNYKGCF-E6', 'White rice', 'grams', 300, 300, 390, 8.1, 0.9, 84.6, 1.2],
    ['d096dd1c-d334096c-0d7c575b', 'lunch', 'CUST-MQMTXEHK-AI', 'Prawn fry', 'Piece', 3, 52.5, 78.8, 10.5, 5.3, 2.6, 0],
    ['b89f9a11-694ba40f-f3192cb7', 'lunch', 'CUST-MQMTSUBY-YE', 'Tawa fried chicken', 'grams', 150, 150, 450, 24, 28.5, 24, 1.5],
    ['04798fe5-2a25444e-5f984736', 'lunch', 'CUST-MRLJ8DE4-5Q', 'Dal fry', 'grams', 100, 100, 93, 4, 3.9, 10.6, 3.4],
    ['ebefeba1-5c7669a3-29a34b8d', 'snack', 'CUST-MUJU33O0-SE', 'kfc fried chicken', 'piece', 1, 70, 188.3, 13.2, 12.4, 6, 0],
    ['cceb0eb9-23f4907b-059e0f20', 'snack', 'CUST-MUJU33O0-SE', 'kfc fried chicken', 'piece', 1, 45, 121.1, 8.5, 8, 3.8, 0],
    ['e5410084-affada70-efdca0df', 'dinner', 'CUST-MX8PORK1-RB', 'Pork ribs', 'piece', 2, 80, 317.6, 23.2, 24, 0, 0],
    ['4f144c16-9be19ad1-e03edea8', 'dinner', 'CUST-MQMTXEHK-AI', 'Prawn fry', 'Piece', 3, 52.5, 78.8, 10.5, 5.3, 2.6, 0],
    ['679bf50c-4b09d4fc-ca541207', 'dinner', 'CUST-MX8JUIC1-PK', 'Packed fruit juice', 'ml', 200, 200, 110, 0.4, 0, 27, 0],
    ['27a9b290-c00ee96e-649dce76', 'dinner', 'CUST-MX8RAMN1-CE', 'Chicken ramen with half-boiled egg', 'bowl', 1, 550, 550, 28.1, 19.8, 66, 2.2],
  ] as const
).map(([sync_uuid, meal_type, food_code, food_name, measure_name, quantity, grams_total, kcal, protein_g, fat_g, carb_g, fibre_g], i) => ({
  id: 2471 + i, user_id: UID, sync_uuid, log_date: '2026-12-04', meal_type, status: 'logged',
  food_code, food_table: 'custom', food_name, measure_name, quantity, grams_total, kcal,
  protein_g, fat_g, carb_g, fibre_g, created_at: TS, updated_at: TS,
}));

beforeEach(async () => {
  const SQL = await initSqlJs();
  const bytes = readFileSync(path.join(__dirname, '../../assets/db/ifct2017.db'));
  mockDb = createSqlDb(new SQL.Database(bytes));
  await runMigrations(mockDb);
  remote.log_entries = ENTRIES.map((r) => ({ ...r }));
  remote.custom_foods = CUSTOM.map((r) => ({ ...r }));
  remoteWrites.length = 0;
  mockSelects = 0;
  mockFailOnSelect = 0;
});

const TODAY = '2026-12-05';
const pull = (o: { pageSize?: number } = {}) => pullFromSupabase({ today: TODAY, ...o });

const dec4 = () =>
  mockDb.getAllAsync<Row>("SELECT * FROM log_entries WHERE log_date = '2026-12-04' ORDER BY sync_uuid");
const outboxCount = async () =>
  (await mockDb.getFirstAsync<{ c: number }>('SELECT count(*) c FROM sync_outbox'))!.c;

it('brings the Dec 4 external rows into the app, without queueing or writing remotely', async () => {
  // A small page size forces keyset paging through 13 rows that share one timestamp.
  const written = await pull({ pageSize: 3 });
  expect(written).toBe(13);

  const rows = await dec4();
  expect(rows).toHaveLength(10);
  expect(new Set(rows.map((r) => r.sync_uuid)).size).toBe(10);
  expect(rows.every((r) => r.status === 'logged')).toBe(true);

  const customs = await mockDb.getAllAsync<Row>(
    "SELECT * FROM custom_foods WHERE code IN ('CUST-MX8PORK1-RB','CUST-MX8JUIC1-PK','CUST-MX8RAMN1-CE')"
  );
  expect(customs.map((c) => c.name).sort()).toEqual([
    'Chicken ramen with half-boiled egg', 'Packed fruit juice', 'Pork ribs',
  ]);

  // Snapshots stored verbatim — and they agree with per-100 g math on the new foods.
  for (const c of customs) {
    const e = rows.find((r) => r.food_code === c.code)!;
    expect(e.kcal).toBeCloseTo((c.energy_kcal * e.grams_total) / 100, 1);
  }
  expect(rows.reduce((s, r) => s + r.kcal, 0)).toBeCloseTo(2377.6, 1);

  expect(await outboxCount()).toBe(0); // nothing queued → nothing re-pushed
  expect(remoteWrites).toEqual([]); // and no remote writes at all
});

it('is idempotent: a second pull adds nothing and duplicates nothing', async () => {
  await pull({ pageSize: 3 });
  expect(await pull({ pageSize: 3 })).toBe(0);
  expect(await dec4()).toHaveLength(10);
  expect(await outboxCount()).toBe(0);
});

it('picks up later remote changes since the cursor; LWW otherwise', async () => {
  await pull();
  const ribs = remote.log_entries.find((r) => r.food_name === 'Pork ribs')!;
  Object.assign(ribs, { quantity: 3, grams_total: 120, kcal: 476.4, updated_at: serverNow() });
  expect(await pull()).toBe(1);
  const local = await mockDb.getFirstAsync<Row>(
    'SELECT * FROM log_entries WHERE sync_uuid = ?', ribs.sync_uuid
  );
  expect(local).toMatchObject({ quantity: 3, grams_total: 120, kcal: 476.4 });
});

it('never overwrites a local edit that is still queued for push', async () => {
  await pull();
  const ribs = remote.log_entries.find((r) => r.food_name === 'Pork ribs')!;
  await mockDb.runAsync('UPDATE log_entries SET kcal = 1 WHERE sync_uuid = ?', ribs.sync_uuid);
  await mockDb.runAsync(
    "INSERT INTO sync_outbox (table_name, row_key, queued_at, attempts) VALUES ('log_entries', ?, 'x', 0)",
    ribs.sync_uuid
  );
  Object.assign(ribs, { kcal: 999, updated_at: serverNow() });
  await pull();
  const local = await mockDb.getFirstAsync<Row>(
    'SELECT kcal FROM log_entries WHERE sync_uuid = ?', ribs.sync_uuid
  );
  expect(local!.kcal).toBe(1);
});

it('does not overwrite a newer local row', async () => {
  await pull();
  const ribs = remote.log_entries.find((r) => r.food_name === 'Pork ribs')!;
  await mockDb.runAsync(
    "UPDATE log_entries SET kcal = 2, updated_at = '2030-01-01T00:00:00.000Z' WHERE sync_uuid = ?",
    ribs.sync_uuid
  );
  Object.assign(ribs, { kcal: 999, updated_at: serverNow() });
  await pull();
  const local = await mockDb.getFirstAsync<Row>(
    'SELECT kcal FROM log_entries WHERE sync_uuid = ?', ribs.sync_uuid
  );
  expect(local!.kcal).toBe(2);
});

it('skips a malformed external row but applies the rest', async () => {
  remote.log_entries[0].meal_type = 'brunch';
  await pull();
  expect(await dec4()).toHaveLength(9);
});

it('gives a remote row inserted without a sync_uuid one key, then pulls it once', async () => {
  remote.log_entries.push({ ...ENTRIES[0], id: 9999, sync_uuid: null, food_name: 'No key' });
  await pull();
  await pull();
  const rows = await mockDb.getAllAsync<Row>("SELECT * FROM log_entries WHERE food_name = 'No key'");
  expect(rows).toHaveLength(1);
  expect(rows[0].sync_uuid).toBe(remote.log_entries.find((r) => r.id === 9999)!.sync_uuid);
  expect(remoteWrites).toHaveLength(1); // only the key backfill
});

it('pulls log_entries only for today and the 6 days before', async () => {
  const at = (log_date: string, i: number) => ({
    ...ENTRIES[0], id: 5000 + i, sync_uuid: `win-${log_date}`, log_date, food_name: `On ${log_date}`,
  });
  remote.log_entries.push(
    at('2026-11-28', 1), // 7 days before today — outside
    at('2026-11-29', 2), // 6 days before — inside
    at('2026-12-05', 3), // today — inside
    at('2026-12-06', 4) // tomorrow (planned ahead) — outside
  );
  await pull();
  const got = await mockDb.getAllAsync<Row>(
    "SELECT log_date FROM log_entries WHERE sync_uuid LIKE 'win-%' ORDER BY log_date"
  );
  expect(got.map((r) => r.log_date)).toEqual(['2026-11-29', '2026-12-05']);
  expect(await dec4()).toHaveLength(10);
});

it('leaves out Dec 4 once it is more than 6 days ago', async () => {
  expect(await pullFromSupabase({ today: '2026-12-11' })).toBe(3); // the custom foods only
  expect(await dec4()).toHaveLength(0);
});

it('applies nothing, and keeps the cursor, if any page fails', async () => {
  // Page size 1. Selects: 1 = backfill, 2-5 = custom_foods (3 rows + an empty page, all
  // fetched fine), 6+ = log_entries. Fail on the 3rd entries page.
  mockFailOnSelect = 8;
  await expect(pull({ pageSize: 1 })).rejects.toMatchObject({ message: 'network down' });
  expect(await dec4()).toHaveLength(0);
  const customs = await mockDb.getFirstAsync<{ c: number }>(
    "SELECT count(*) c FROM custom_foods WHERE code LIKE 'CUST-MX8%'"
  );
  expect(customs!.c).toBe(0);
  const cursors = await mockDb.getFirstAsync<{ c: number }>(
    "SELECT count(*) c FROM sync_meta WHERE key LIKE 'pull_cursor:%'"
  );
  expect(cursors!.c).toBe(0);
  // The next pull then gets everything.
  mockFailOnSelect = 0;
  expect(await pull({ pageSize: 1 })).toBe(13);
  expect(await dec4()).toHaveLength(10);
});

it('re-reads the whole window, so a row dated ahead arrives once its date is inside', async () => {
  // Planned in Supabase for Dec 6, last changed long before any pull, never edited again.
  remote.log_entries.push({
    ...ENTRIES[0], id: 6000, sync_uuid: 'ahead-1', log_date: '2026-12-06', status: 'planned',
    food_name: 'Planned ahead', created_at: '2026-12-01T08:00:00.000000+00:00',
    updated_at: '2026-12-01T08:00:00.000000+00:00',
  });
  await pullFromSupabase({ today: '2026-12-05' });
  const ahead = () =>
    mockDb.getAllAsync<Row>("SELECT * FROM log_entries WHERE sync_uuid = 'ahead-1'");
  expect(await ahead()).toHaveLength(0); // outside the window today

  expect(await pullFromSupabase({ today: '2026-12-06' })).toBe(1); // only the new row
  const rows = await ahead();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ log_date: '2026-12-06', status: 'planned' });
  expect(await mockDb.getFirstAsync("SELECT 1 FROM sync_meta WHERE key = 'pull_cursor:log_entries'"))
    .toBeNull(); // log_entries keep no cursor
  expect(await outboxCount()).toBe(0);
  expect(await dec4()).toHaveLength(10); // no duplicates from re-reading
});

it('re-reading the window still never overwrites a row queued in the outbox', async () => {
  await pull();
  const ribs = remote.log_entries.find((r) => r.food_name === 'Pork ribs')!;
  await mockDb.runAsync('UPDATE log_entries SET kcal = 1, updated_at = ? WHERE sync_uuid = ?',
    '2000-01-01T00:00:00.000Z', ribs.sync_uuid); // older than remote, but queued
  await mockDb.runAsync(
    "INSERT INTO sync_outbox (table_name, row_key, queued_at, attempts) VALUES ('log_entries', ?, 'x', 0)",
    ribs.sync_uuid
  );
  await pull();
  const local = await mockDb.getFirstAsync<Row>(
    'SELECT kcal FROM log_entries WHERE sync_uuid = ?', ribs.sync_uuid
  );
  expect(local!.kcal).toBe(1);
});
