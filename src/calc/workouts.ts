/**
 * Training rollups — pure, derived for display, never stored (rule 5).
 *
 * Input is workout rows only; nothing here reads log_entries or targets, and nothing
 * returned here feeds calorie math. kcal_burned is the user's own optional figure: it is
 * summed only over sessions that have one (a blank is "unknown", not 0), and the count of
 * such sessions travels with the sum so the UI can say how much of the week it covers.
 */
import { addDays } from './insights';

/** The fields a rollup needs (a Workout row satisfies this). */
export interface WorkoutLike {
  done_on: string; // YYYY-MM-DD
  kind: string;
  duration_min: number;
  kcal_burned: number | null;
}

export interface TrainingTotals {
  sessions: number;
  minutes: number;
  /** Distinct days with at least one strength session. */
  strengthDays: number;
  /** Sum of kcal_burned over sessions that have one. */
  kcalBurned: number;
  /** How many sessions had a kcal_burned value. */
  kcalSessions: number;
}

export interface TrainingWeek extends TrainingTotals {
  weekStart: string; // Monday, YYYY-MM-DD
}

/** Monday of the week containing `iso` (weeks run Monday–Sunday). */
export function weekStart(iso: string): string {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(iso, -((dow + 6) % 7));
}

/** Totals over any set of sessions. */
export function trainingTotals(workouts: readonly WorkoutLike[]): TrainingTotals {
  const strength = new Set<string>();
  let minutes = 0;
  let kcalBurned = 0;
  let kcalSessions = 0;
  for (const w of workouts) {
    minutes += w.duration_min;
    if (w.kind === 'strength') strength.add(w.done_on);
    if (w.kcal_burned != null) {
      kcalBurned += w.kcal_burned;
      kcalSessions++;
    }
  }
  return { sessions: workouts.length, minutes, strengthDays: strength.size, kcalBurned, kcalSessions };
}

/**
 * The last `weeks` calendar weeks ending with the current one (oldest first). Weeks with
 * no sessions are present with zeros, so a chart always has `weeks` slots.
 */
export function weeklyTraining(
  workouts: readonly WorkoutLike[],
  todayISO: string,
  weeks = 8
): TrainingWeek[] {
  const current = weekStart(todayISO);
  const starts: string[] = [];
  for (let i = weeks - 1; i >= 0; i--) starts.push(addDays(current, -7 * i));
  const byWeek = new Map<string, WorkoutLike[]>(starts.map((s) => [s, []]));
  for (const w of workouts) byWeek.get(weekStart(w.done_on))?.push(w);
  return starts.map((s) => ({ weekStart: s, ...trainingTotals(byWeek.get(s)!) }));
}

/**
 * Average minutes per week over FINISHED weeks (the current week is still in progress),
 * counted from the first week with a session — weeks before you started logging
 * workouts are not "zero weeks". Null until there is a finished week to average.
 */
export function averageWeeklyMinutes(
  series: readonly TrainingWeek[]
): { avg: number; weeks: number } | null {
  const finished = series.slice(0, -1);
  const first = finished.findIndex((w) => w.sessions > 0);
  if (first < 0) return null;
  const counted = finished.slice(first);
  return { avg: counted.reduce((s, w) => s + w.minutes, 0) / counted.length, weeks: counted.length };
}
