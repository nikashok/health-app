import {
  afterFilter,
  localToday,
  logWindow,
  customFoodParams,
  entryParams,
  pullSince,
  shouldApplyRemote,
  toLocalIso,
} from './pullMerge';

const NOW = '2026-12-04T22:00:00.000Z';

describe('pullSince', () => {
  it('starts from the beginning without a cursor', () => {
    expect(pullSince(null)).toBeNull();
    expect(pullSince('garbage')).toBeNull();
  });
  it('re-reads an overlap window behind the cursor', () => {
    expect(pullSince('2026-12-04 21:22:19.212747+00', 60 * 60 * 1000)).toBe(
      '2026-12-04T20:22:19.212Z'
    );
  });
});

describe('shouldApplyRemote', () => {
  const r = '2026-12-04T21:22:19.212747+00:00';
  it('inserts rows that are not local', () => {
    expect(shouldApplyRemote(r, null, false)).toBe(true);
  });
  it('never overwrites a local row queued for push', () => {
    expect(shouldApplyRemote(r, null, true)).toBe(false);
    expect(shouldApplyRemote(r, { updated_at: '2000-01-01T00:00:00Z' }, true)).toBe(false);
  });
  it('is last-write-wins on updated_at', () => {
    expect(shouldApplyRemote(r, { updated_at: '2026-12-04T21:00:00.000Z' }, false)).toBe(true);
    expect(shouldApplyRemote(r, { updated_at: '2026-12-04T21:30:00.000Z' }, false)).toBe(false);
    expect(shouldApplyRemote(r, { updated_at: '2026-12-04T21:22:19.212Z' }, false)).toBe(false);
  });
});

describe('entryParams', () => {
  const remote = {
    sync_uuid: 'e5410084-affada70-efdca0df', log_date: '2026-12-04', meal_type: 'dinner',
    status: 'logged', food_code: 'CUST-MX8PORK1-RB', food_table: 'custom',
    food_name: 'Pork ribs', measure_name: 'piece', quantity: 2, grams_total: 80,
    kcal: 317.6, protein_g: 23.2, fat_g: 24, carb_g: 0, fibre_g: 0,
    created_at: '2026-12-04 21:22:19.212747+00', updated_at: '2026-12-04 21:22:19.212747+00',
  };
  it('copies the snapshot verbatim and normalises timestamps', () => {
    expect(entryParams(remote, NOW)).toEqual([
      '2026-12-04', 'dinner', 'logged', 'CUST-MX8PORK1-RB', 'custom', 'Pork ribs', 'piece',
      2, 80, 317.6, 23.2, 24, 0, 0, '2026-12-04T21:22:19.212Z', '2026-12-04T21:22:19.212Z',
    ]);
  });
  it('rejects rows local constraints would refuse', () => {
    expect(entryParams({ ...remote, meal_type: 'brunch' }, NOW)).toBeNull();
    expect(entryParams({ ...remote, status: 'eaten' }, NOW)).toBeNull();
    expect(entryParams({ ...remote, kcal: null }, NOW)).toBeNull();
    expect(entryParams({ ...remote, sync_uuid: null }, NOW)).toBeNull();
    expect(entryParams({ ...remote, log_date: '4/12/2026' }, NOW)).toBeNull();
  });
});

describe('customFoodParams', () => {
  it('requires name and calories', () => {
    expect(customFoodParams({ code: 'C', name: 'x', energy_kcal: null }, NOW)).toBeNull();
    expect(customFoodParams({ code: 'C', name: 'x', energy_kcal: 10 }, NOW)?.[1]).toBe(10);
  });
});

describe('afterFilter / toLocalIso', () => {
  it('quotes values containing PostgREST reserved characters', () => {
    expect(afterFilter('code', '2026-12-04T21:22:19.212747+00:00', 'CUST-1')).toBe(
      'updated_at.gt."2026-12-04T21:22:19.212747+00:00",' +
        'and(updated_at.eq."2026-12-04T21:22:19.212747+00:00",code.gt."CUST-1")'
    );
  });
  it('falls back on unparseable timestamps', () => {
    expect(toLocalIso(null, NOW)).toBe(NOW);
    expect(toLocalIso('nope', NOW)).toBe(NOW);
  });
});

describe('logWindow / localToday', () => {
  it('is today and the 6 days before, across month and year ends', () => {
    expect(logWindow('2026-12-05')).toEqual({ from: '2026-11-29', to: '2026-12-05' });
    expect(logWindow('2027-01-03')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(logWindow('2028-03-02')).toEqual({ from: '2028-02-25', to: '2028-03-02' });
  });
  it('uses the device-local calendar date', () => {
    expect(localToday(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
    expect(localToday(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01');
  });
});
