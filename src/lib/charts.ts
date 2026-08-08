import { formatShortDate } from './format';
import { addSetToTotals, emptyTotals, estimate1RM, metricValue, mainMetric } from './volume';
import type { Totals } from './volume';
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from '../db/schema';

/**
 * Chart data — specification 12.
 *
 * The charts themselves only draw; every decision about what counts, over what
 * period and in what unit is made here, so the eight of them cannot disagree
 * with each other.
 */

export type Range = '1M' | '3M' | '6M' | '1A' | 'TODO';

export const RANGES: { value: Range; label: string }[] = [
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: '1A', label: '1A' },
  { value: 'TODO', label: 'Todo' },
];

const DAY = 24 * 60 * 60 * 1000;

/** Earliest timestamp included in a range. `null` means "everything". */
export function rangeStart(range: Range, now: number = Date.now()): number | null {
  switch (range) {
    case '1M':
      return now - 30 * DAY;
    case '3M':
      return now - 91 * DAY;
    case '6M':
      return now - 182 * DAY;
    case '1A':
      return now - 365 * DAY;
    case 'TODO':
      return null;
  }
}

export function inRange(timestamp: number, range: Range, now: number = Date.now()): boolean {
  const start = rangeStart(range, now);
  return start === null || timestamp >= start;
}

export interface SessionPoint {
  workoutId: string;
  at: number;
  /** `12 mar`, the x-axis format of section 12. */
  label: string;
  volumeKg: number;
  minutes: number;
}

/** Charts 1 and 2: one point per finished session, oldest first. */
export function sessionPoints(workouts: Workout[]): SessionPoint[] {
  return workouts
    .filter((workout) => workout.status === 'finished')
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((workout) => ({
      workoutId: workout.id,
      at: workout.startedAt,
      label: formatShortDate(workout.startedAt),
      volumeKg: workout.totalVolumeKg,
      minutes: Math.round(workout.activeSeconds / 60),
    }));
}

export interface WeekPoint {
  label: string;
  workouts: number;
}

/** Chart 3: workouts per week, the consistency one. */
export function weeklyCounts(workouts: Workout[], range: Range): WeekPoint[] {
  const buckets = new Map<number, number>();

  for (const workout of workouts) {
    if (workout.status !== 'finished') continue;
    if (!inRange(workout.startedAt, range)) continue;
    const monday = startOfWeek(workout.startedAt);
    buckets.set(monday, (buckets.get(monday) ?? 0) + 1);
  }

  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([monday, count]) => ({ label: formatShortDate(monday), workouts: count }));
}

/** Monday 00:00 of the week a timestamp falls in. */
export function startOfWeek(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  // getDay(): 0 is Sunday. In Spain the week starts on Monday.
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return date.getTime();
}

export function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export interface MusclePoint {
  name: string;
  sets: number;
}

/**
 * Chart 4: sets per muscle group.
 *
 * It counts SETS, not kilos, which is why exercises with zero volume still show
 * up here — a session of pull-ups is not an empty session (8.6.bis).
 */
export function setsByMuscleGroup(
  sets: WorkoutSet[],
  linkById: Map<string, WorkoutExercise>,
  exerciseById: Map<string, Exercise>,
  muscleName: Map<string, string>,
): MusclePoint[] {
  const counts = new Map<string, number>();

  for (const set of sets) {
    if (!set.isCompleted) continue;
    const link = linkById.get(set.workoutExerciseId);
    if (!link) continue;
    const exercise = exerciseById.get(link.exerciseId);
    if (!exercise) continue;

    const name = muscleName.get(exercise.primaryMuscleGroupId) ?? 'Otro';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([name, count]) => ({ name, sets: count }))
    .sort((a, b) => b.sets - a.sets);
}

export interface HeatCell {
  day: number;
  volumeKg: number;
}

/** Chart 5: the 26-week consistency heat map. */
export function heatmapCells(workouts: Workout[], weeks = 26, now: number = Date.now()): HeatCell[] {
  const byDay = new Map<number, number>();
  for (const workout of workouts) {
    if (workout.status !== 'finished') continue;
    const day = startOfDay(workout.startedAt);
    byDay.set(day, (byDay.get(day) ?? 0) + Math.max(workout.totalVolumeKg, 1));
  }

  const cells: HeatCell[] = [];
  const firstMonday = startOfWeek(now) - (weeks - 1) * 7 * DAY;
  for (let index = 0; index < weeks * 7; index += 1) {
    const day = firstMonday + index * DAY;
    cells.push({ day, volumeKg: byDay.get(startOfDay(day)) ?? 0 });
  }
  return cells;
}

export interface ExercisePoint {
  at: number;
  label: string;
  /** Chart 6: heaviest set of the session. */
  bestWeightKg: number | null;
  /** Chart 7: best estimated 1RM of the session. */
  best1rm: number | null;
  /** Chart 8: the main metric of the exercise's type (8.6.bis). */
  metric: number;
  isRecord: boolean;
}

/**
 * Charts 6, 7 and 8 for one exercise, session by session.
 *
 * Warm-ups never count towards the best weight or the 1RM: they are not
 * performances (8.7).
 */
export function exercisePoints(
  exercise: Exercise,
  sessions: { workout: Workout; sets: WorkoutSet[] }[],
  countWarmup: boolean,
): ExercisePoint[] {
  const metric = mainMetric(exercise.type);

  const points = sessions
    .filter((session) => session.workout.status === 'finished')
    .sort((a, b) => a.workout.startedAt - b.workout.startedAt)
    .map((session) => {
      let totals: Totals = emptyTotals();
      let bestWeight: number | null = null;
      let best1rm: number | null = null;

      for (const set of session.sets) {
        totals = addSetToTotals(totals, exercise.type, set, countWarmup);
        if (!set.isCompleted || set.type === 'warmup') continue;

        if (set.weightKg !== null && (bestWeight === null || set.weightKg > bestWeight)) {
          bestWeight = set.weightKg;
        }
        const estimated = estimate1RM(set.weightKg, set.reps);
        if (estimated !== null && (best1rm === null || estimated > best1rm)) best1rm = estimated;
      }

      return {
        at: session.workout.startedAt,
        label: formatShortDate(session.workout.startedAt),
        bestWeightKg: bestWeight,
        best1rm,
        metric: metricValue(metric.kind, totals),
        isRecord: false,
      };
    });

  // Section 12: dots only on records. A point is a record when it beats
  // everything before it.
  let running = -Infinity;
  for (const point of points) {
    const value = point.bestWeightKg ?? point.metric;
    if (value > running) {
      point.isRecord = true;
      running = value;
    }
  }

  return points;
}

/** Section 12: which of the three exercise charts apply to a type. */
export function exerciseChartsFor(exercise: Exercise): { weight: boolean; oneRm: boolean } {
  const hasWeight =
    exercise.type === 'weight_reps' ||
    exercise.type === 'weighted_bodyweight' ||
    exercise.type === 'assisted_bodyweight' ||
    exercise.type === 'weight_duration' ||
    exercise.type === 'tempo_ladder';

  const oneRm =
    exercise.type === 'weight_reps' ||
    exercise.type === 'weighted_bodyweight' ||
    exercise.type === 'tempo_ladder';

  return { weight: hasWeight, oneRm };
}
