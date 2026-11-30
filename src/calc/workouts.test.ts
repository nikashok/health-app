/**
 * Unit tests for training rollups (derived, display-only).
 */
import {
  averageWeeklyMinutes,
  trainingTotals,
  weekStart,
  weeklyTraining,
  type WorkoutLike,
} from './workouts';

const w = (
  done_on: string,
  kind: string,
  duration_min: number,
  kcal_burned: number | null = null
): WorkoutLike => ({ done_on, kind, duration_min, kcal_burned });

describe('weekStart', () => {
  test('weeks run Monday to Sunday', () => {
    // 2026-11-30 is a Monday.
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sunday
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // next Monday
    expect(weekStart('2026-12-03')).toBe('2026-11-30'); // Thursday
  });

  test('crosses month and year boundaries', () => {
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // Friday
    expect(weekStart('2026-03-01')).toBe('2026-02-23'); // Sunday
  });
});

describe('trainingTotals', () => {
  test('sums sessions and minutes', () => {
    const t = trainingTotals([w('2026-11-30', 'run', 30), w('2026-12-01', 'yoga', 45)]);
    expect(t.sessions).toBe(2);
    expect(t.minutes).toBe(75);
  });

  test('strength days are distinct days, not sessions', () => {
    const t = trainingTotals([
      w('2026-11-30', 'strength', 40),
      w('2026-11-30', 'strength', 20),
      w('2026-12-02', 'strength', 50),
      w('2026-12-03', 'run', 30),
    ]);
    expect(t.strengthDays).toBe(2);
  });

  test('kcal burned skips blanks instead of counting them as zero', () => {
    const t = trainingTotals([
      w('2026-11-30', 'run', 30, 300),
      w('2026-12-01', 'walk', 40, null),
      w('2026-12-02', 'strength', 50, 0),
    ]);
    expect(t.kcalBurned).toBe(300);
    expect(t.kcalSessions).toBe(2); // the 0 is a real value; the null is unknown
  });

  test('empty input is all zeros', () => {
    expect(trainingTotals([])).toEqual({
      sessions: 0,
      minutes: 0,
      strengthDays: 0,
      kcalBurned: 0,
      kcalSessions: 0,
    });
  });
});

describe('weeklyTraining', () => {
  const today = '2026-12-03'; // Thursday; week starts 2026-11-30

  test('returns `weeks` calendar weeks, oldest first, ending with the current week', () => {
    const s = weeklyTraining([], today, 4);
    expect(s.map((x) => x.weekStart)).toEqual([
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
    ]);
    expect(s.every((x) => x.sessions === 0 && x.minutes === 0)).toBe(true);
  });

  test('buckets sessions by Monday-start week; Sunday belongs to the week before Monday', () => {
    const s = weeklyTraining(
      [w('2026-11-29', 'run', 30), w('2026-11-30', 'run', 20), w('2026-12-03', 'walk', 10)],
      today,
      2
    );
    expect(s[0]).toMatchObject({ weekStart: '2026-11-23', sessions: 1, minutes: 30 });
    expect(s[1]).toMatchObject({ weekStart: '2026-11-30', sessions: 2, minutes: 30 });
  });

  test('ignores sessions outside the window', () => {
    const s = weeklyTraining([w('2026-01-05', 'run', 30)], today, 4);
    expect(s.reduce((n, x) => n + x.sessions, 0)).toBe(0);
  });
});

describe('averageWeeklyMinutes', () => {
  const today = '2026-12-03';

  test('excludes the current, unfinished week', () => {
    const s = weeklyTraining(
      [w('2026-11-23', 'run', 60), w('2026-11-30', 'run', 600)],
      today,
      2
    );
    expect(averageWeeklyMinutes(s)).toEqual({ avg: 60, weeks: 1 });
  });

  test('starts counting at the first week with a session (earlier weeks are not zeros)', () => {
    const s = weeklyTraining(
      [w('2026-11-16', 'run', 90), w('2026-11-17', 'yoga', 30)], // week of 16 Nov: 120
      today,
      8
    );
    // Finished weeks from 16 Nov: 16 Nov (120) and 23 Nov (0) → 60/week over 2 weeks.
    expect(averageWeeklyMinutes(s)).toEqual({ avg: 60, weeks: 2 });
  });

  test('null when no finished week has a session', () => {
    expect(averageWeeklyMinutes(weeklyTraining([], today, 8))).toBeNull();
    expect(averageWeeklyMinutes(weeklyTraining([w('2026-12-01', 'run', 30)], today, 8))).toBeNull();
  });
});
