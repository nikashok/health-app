/**
 * Workout names and display helpers — one copy for the Workout screen, Today, Diary and
 * Progress (mirrors src/ui/meals.ts).
 */
import type { Workout, WorkoutEffort, WorkoutKind } from '@/types/db';

import { int } from './format';

export const WORKOUT_KINDS: { value: WorkoutKind; label: string }[] = [
  { value: 'strength', label: 'Strength' },
  { value: 'walk', label: 'Walk' },
  { value: 'run', label: 'Run' },
  { value: 'cycle', label: 'Cycle' },
  { value: 'swim', label: 'Swim' },
  { value: 'yoga', label: 'Yoga' },
  { value: 'sport', label: 'Sport' },
  { value: 'other', label: 'Other' },
];

export const KIND_LABELS = Object.fromEntries(
  WORKOUT_KINDS.map((k) => [k.value, k.label])
) as Record<WorkoutKind, string>;

export const EFFORT_OPTS: { value: WorkoutEffort; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'hard', label: 'Hard' },
];

export const EFFORT_LABELS: Record<WorkoutEffort, string> = {
  easy: 'Easy',
  moderate: 'Moderate',
  hard: 'Hard',
};

/** One plain sentence per effort level, so the rating means the same thing every time. */
export const EFFORT_HINTS: Record<WorkoutEffort, string> = {
  easy: 'Easy: you could hold a full conversation.',
  moderate: 'Moderate: breathing harder, you can still talk in short sentences.',
  hard: 'Hard: only a few words at a time.',
};

/** "45 min" or "1 h 30 min". */
export function minutesText(min: number): string {
  if (min < 60) return `${int(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Row title: "Strength". Falls back to the raw kind if a backup carries an unknown one. */
export function workoutTitle(w: Pick<Workout, 'kind'>): string {
  return KIND_LABELS[w.kind] ?? w.kind;
}

/**
 * Row subtitle: "45 min · Moderate · ~280 kcal burnt · Push day". The burn figure always
 * says "burnt" and carries "~", so it can't be read as food eaten.
 */
export function workoutDetail(w: Workout): string {
  return [
    minutesText(w.duration_min),
    EFFORT_LABELS[w.effort] ?? w.effort,
    w.kcal_burned != null ? `~${int(w.kcal_burned)} kcal burnt` : null,
    w.note?.trim() ? w.note.trim() : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
