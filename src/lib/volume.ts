import type { ExerciseType, WorkoutSet } from '../db/schema';

/**
 * Volume, totals and progress metrics — specification 8.6 and 8.6.bis.
 *
 * Everything here works in kilograms. Turning the result into the user's unit is
 * the caller's job, and it is ALWAYS the global unit: a total that mixed a
 * dumbbell exercise in pounds with a machine in kilos would be adding pears to
 * apples (8.9).
 */

/** Section 8.6, the complete table. Anything not weight × reps contributes 0. */
export function setVolumeKg(type: ExerciseType, set: WorkoutSet): number {
  switch (type) {
    case 'weight_reps':
    case 'weighted_bodyweight':
    case 'tempo_ladder':
      return (set.weightKg ?? 0) * (set.reps ?? 0);
    case 'bodyweight_reps':
    case 'assisted_bodyweight':
    case 'duration':
    case 'distance_duration':
    case 'weight_duration':
      return 0;
  }
}

/**
 * Which sets count (8.6): only the ones actually completed. Warm-ups count when
 * the setting says so — the default, as the user asked.
 */
export function countsForVolume(set: WorkoutSet, countWarmup: boolean): boolean {
  if (!set.isCompleted) return false;
  if (set.type === 'warmup' && !countWarmup) return false;
  return true;
}

export interface Totals {
  volumeKg: number;
  sets: number;
  reps: number;
  partialReps: number;
  seconds: number;
  distanceM: number;
}

export function emptyTotals(): Totals {
  return { volumeKg: 0, sets: 0, reps: 0, partialReps: 0, seconds: 0, distanceM: 0 };
}

export function addSetToTotals(
  totals: Totals,
  type: ExerciseType,
  set: WorkoutSet,
  countWarmup: boolean,
): Totals {
  if (!countsForVolume(set, countWarmup)) return totals;

  return {
    volumeKg: totals.volumeKg + setVolumeKg(type, set),
    sets: totals.sets + 1,
    reps: totals.reps + (set.reps ?? 0),
    // Partials count in the rep tally but are shown apart, e.g. "8 + 4p" (8.5).
    partialReps: totals.partialReps + (set.partialReps ?? 0),
    seconds: totals.seconds + (set.seconds ?? 0),
    distanceM: totals.distanceM + (set.distanceM ?? 0),
  };
}

/** Epley, only between 1 and 12 reps — outside that range it is not honest (8.6). */
export function estimate1RM(weightKg: number | null, reps: number | null): number | null {
  if (weightKg === null || reps === null) return null;
  if (reps < 1 || reps > 12) return null;
  return weightKg * (1 + reps / 30);
}

export type MetricKind = 'volume' | 'reps' | 'seconds' | 'distance';

/** Section 8.6.bis: every type has a main metric, so no exercise is left without a chart. */
export function mainMetric(type: ExerciseType): { kind: MetricKind; label: string } {
  switch (type) {
    case 'weight_reps':
    case 'weighted_bodyweight':
    case 'tempo_ladder':
      return { kind: 'volume', label: 'Volumen' };
    case 'bodyweight_reps':
    case 'assisted_bodyweight':
      return { kind: 'reps', label: 'Repeticiones' };
    case 'duration':
    case 'weight_duration':
      return { kind: 'seconds', label: 'Tiempo total' };
    case 'distance_duration':
      return { kind: 'distance', label: 'Distancia' };
  }
}

/** The value of that main metric for one exercise in one session. */
export function metricValue(kind: MetricKind, totals: Totals): number {
  switch (kind) {
    case 'volume':
      return totals.volumeKg;
    case 'reps':
      return totals.reps;
    case 'seconds':
      return totals.seconds;
    case 'distance':
      return totals.distanceM;
  }
}
