import { db } from '../db/db';
import type { Unit, WorkoutSet } from '../db/schema';

/**
 * Value preloading — specification 8.3, "la función más usada".
 *
 * The promise it has to keep: if on Monday you logged bench press at 100 lb × 10
 * in the routine "PUSH", the next Monday PUSH opens with 100 lb and 10 already
 * written and editable.
 *
 * The lookup order is fixed:
 *   1. the most recent finished session of THIS routine containing the exercise;
 *   2. failing that, the most recent session of ANY routine with it;
 *   3. failing that, the target values saved in the template;
 *   4. failing that, empty fields.
 *
 * Steps 3 and 4 belong to the caller, which is the only one holding the
 * template. This module answers steps 1 and 2.
 */

export interface PreviousValue {
  weightKg: number | null;
  reps: number | null;
  seconds: number | null;
  distanceM: number | null;
  /** The unit it was typed in, so ANTERIOR reads back the way it was written (8.9). */
  weightUnit: Unit;
}

export type PreviousMap = Map<string, PreviousValue>;

/**
 * Sets are matched BY ORDER AND BY TYPE (8.3): set 1 with set 1, warm-up 1 with
 * warm-up 1. For a unilateral exercise the side is part of the identity too
 * (8.5), because left and right carry different weights.
 *
 * The ordinal is counted within each type, which is what makes "warm-up 1" mean
 * the first warm-up rather than the first set overall.
 */
export function matchKey(type: string, ordinalWithinType: number, side: string | null): string {
  return `${type}#${ordinalWithinType}#${side ?? '-'}`;
}

/** Builds the keys for a list of sets in order. */
export function keysFor(sets: Pick<WorkoutSet, 'type' | 'side'>[]): string[] {
  const seen = new Map<string, number>();
  return sets.map((set) => {
    // Left and right share an ordinal: they are the same set, logged per side.
    const bucket = `${set.type}#${set.side ?? '-'}`;
    const next = (seen.get(bucket) ?? 0) + 1;
    seen.set(bucket, next);
    return matchKey(set.type, next, set.side);
  });
}

export interface PreviousLookup {
  values: PreviousMap;
  source: 'same-routine' | 'any-routine' | 'none';
}

/**
 * What was done last time with this exercise.
 *
 * Sessions are read through the exercise, not the calendar: the number of
 * workouts containing one given exercise is small, and this way the search never
 * walks the whole history.
 */
export async function findPreviousValues(
  exerciseId: string,
  routineId: string | null,
): Promise<PreviousLookup> {
  const links = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray();
  if (links.length === 0) return { values: new Map(), source: 'none' };

  const workouts = await db.workouts.bulkGet(links.map((link) => link.workoutId));
  const finished = links
    .map((link, index) => ({ link, workout: workouts[index] }))
    .filter(
      (entry): entry is { link: (typeof links)[number]; workout: NonNullable<(typeof workouts)[number]> } =>
        entry.workout !== undefined && entry.workout.status === 'finished',
    )
    .sort((a, b) => b.workout.startedAt - a.workout.startedAt);

  if (finished.length === 0) return { values: new Map(), source: 'none' };

  // Step 1, then step 2.
  const sameRoutine =
    routineId === null ? undefined : finished.find((entry) => entry.workout.routineId === routineId);
  const chosen = sameRoutine ?? finished[0]!;

  const sets = await db.workoutSets
    .where('workoutExerciseId')
    .equals(chosen.link.id)
    .sortBy('order');

  // Only what was actually completed is worth repeating.
  const done = sets.filter((set) => set.isCompleted);
  const keys = keysFor(done);

  const values: PreviousMap = new Map();
  done.forEach((set, index) => {
    values.set(keys[index]!, {
      weightKg: set.weightKg,
      reps: set.reps,
      seconds: set.seconds,
      distanceM: set.distanceM,
      weightUnit: set.weightUnit,
    });
  });

  return { values, source: sameRoutine ? 'same-routine' : 'any-routine' };
}
