import { db } from './db';
import { newId } from '../lib/id';
import { estimate1RM, setVolumeKg } from '../lib/volume';
import type { PersonalRecord, WorkoutSet } from './schema';

/**
 * Personal records — specification 8.7.
 *
 * Computed when a session is saved, comparing against the whole history of that
 * exercise. Warm-up sets NEVER produce a record.
 *
 * One row is kept per exercise and kind: the current best. That is all the
 * summary and the exercise card need, and it keeps the table from growing a row
 * per session forever.
 */

export interface AchievedRecord {
  exerciseId: string;
  exerciseName: string;
  kind: PersonalRecord['kind'];
  value: number;
  atWeightKg: number | null;
}

const KIND_LABELS: Record<PersonalRecord['kind'], string> = {
  max_weight: 'Peso máximo',
  best_1rm: 'Mejor 1RM estimado',
  max_volume_session: 'Volumen máximo en una sesión',
  max_reps: 'Repeticiones máximas',
};

export function recordLabel(kind: PersonalRecord['kind']): string {
  return KIND_LABELS[kind];
}

/** Sets that may produce a record: completed, and never a warm-up (8.7). */
function eligible(sets: WorkoutSet[]): WorkoutSet[] {
  return sets.filter((set) => set.isCompleted && set.type !== 'warmup');
}

/**
 * Compares this session against history and stores whatever it beat.
 * Returns the records achieved, for the golden badges of the summary (7.10).
 */
export async function detectRecords(workoutId: string): Promise<AchievedRecord[]> {
  const links = await db.workoutExercises.where('workoutId').equals(workoutId).toArray();
  if (links.length === 0) return [];

  const exercises = await db.exercises.bulkGet(links.map((link) => link.exerciseId));
  const achieved: AchievedRecord[] = [];
  const now = Date.now();

  for (const [index, link] of links.entries()) {
    const exercise = exercises[index];
    if (!exercise) continue;

    const sets = eligible(await db.workoutSets.where('workoutExerciseId').equals(link.id).toArray());
    if (sets.length === 0) continue;

    const existing = await db.personalRecords.where('exerciseId').equals(exercise.id).toArray();
    const best = new Map(existing.map((record) => [record.kind, record]));

    const candidates: { kind: PersonalRecord['kind']; value: number; atWeightKg: number | null }[] = [];

    const maxWeight = Math.max(...sets.map((set) => set.weightKg ?? 0));
    if (maxWeight > 0) candidates.push({ kind: 'max_weight', value: maxWeight, atWeightKg: null });

    const best1rm = sets
      .map((set) => estimate1RM(set.weightKg, set.reps))
      .filter((value): value is number => value !== null);
    if (best1rm.length > 0) {
      candidates.push({ kind: 'best_1rm', value: Math.max(...best1rm), atWeightKg: null });
    }

    const sessionVolume = sets.reduce((total, set) => total + setVolumeKg(exercise.type, set), 0);
    if (sessionVolume > 0) {
      candidates.push({ kind: 'max_volume_session', value: sessionVolume, atWeightKg: null });
    }

    // "Most reps at a weight already used before" (8.7): the weight has to have
    // appeared in an earlier session, otherwise every new weight would be a
    // record the first time it is touched.
    const previousWeights = await weightsUsedBefore(exercise.id, workoutId);
    const repCandidates = sets
      .filter((set) => set.weightKg !== null && previousWeights.has(set.weightKg))
      .map((set) => ({ reps: set.reps ?? 0, weightKg: set.weightKg! }))
      .sort((a, b) => b.reps - a.reps);
    const topReps = repCandidates[0];
    if (topReps && topReps.reps > 0) {
      candidates.push({ kind: 'max_reps', value: topReps.reps, atWeightKg: topReps.weightKg });
    }

    for (const candidate of candidates) {
      const current = best.get(candidate.kind);
      if (current && current.value >= candidate.value) continue;

      const record: PersonalRecord = {
        id: current?.id ?? newId(),
        exerciseId: exercise.id,
        kind: candidate.kind,
        value: candidate.value,
        atWeightKg: candidate.atWeightKg,
        workoutId,
        achievedAt: now,
      };

      await db.personalRecords.put(record);
      achieved.push({
        exerciseId: exercise.id,
        exerciseName: link.exerciseNameSnapshot,
        kind: candidate.kind,
        value: candidate.value,
        atWeightKg: candidate.atWeightKg,
      });
    }
  }

  return achieved;
}

/**
 * Rebuilds the records of the given exercises from scratch — specification 7.12.
 *
 * Called after deleting a session, because a record that was set in that session
 * must not survive it. Rebuilding from the whole history is the only way to be
 * sure: there is no way to "undo" a record from the record row alone.
 */
export async function recalculateRecords(exerciseIds: string[]): Promise<void> {
  for (const exerciseId of exerciseIds) {
    await db.personalRecords.where('exerciseId').equals(exerciseId).delete();

    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) continue;

    const links = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray();
    const workouts = await db.workouts.bulkGet(links.map((link) => link.workoutId));
    const finished = links
      .map((link, index) => ({ link, workout: workouts[index] }))
      .filter((entry) => entry.workout?.status === 'finished')
      .sort((a, b) => (a.workout!.startedAt ?? 0) - (b.workout!.startedAt ?? 0));

    // Replayed oldest first, so `achievedAt` and `workoutId` end up pointing at
    // the session where each record was actually set.
    for (const entry of finished) {
      await detectRecords(entry.workout!.id);
    }
  }
}

/** Every weight this exercise was completed with in earlier finished sessions. */
async function weightsUsedBefore(exerciseId: string, exceptWorkoutId: string): Promise<Set<number>> {
  const links = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray();
  const older = links.filter((link) => link.workoutId !== exceptWorkoutId);
  if (older.length === 0) return new Set();

  const workouts = await db.workouts.bulkGet(older.map((link) => link.workoutId));
  const finished = older.filter((_, index) => workouts[index]?.status === 'finished');
  if (finished.length === 0) return new Set();

  const sets = await db.workoutSets
    .where('workoutExerciseId')
    .anyOf(finished.map((link) => link.id))
    .toArray();

  return new Set(
    eligible(sets)
      .map((set) => set.weightKg)
      .filter((weight): weight is number => weight !== null),
  );
}
