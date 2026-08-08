import { db } from './db';
import { recalculateRecords } from './records';

/**
 * Session history — specification 7.12.
 *
 * HISTORY IS IMMUTABLE. Nothing here edits a weight, a rep, a check, a set or an
 * exercise of a past session: records, charts and value preloading all depend on
 * it being a faithful record of what happened.
 *
 * Exactly two things are allowed: editing the free-text note, and deleting a
 * whole session.
 */

/** The only editable field of a past session (7.12). */
export async function updateSessionNote(workoutId: string, notes: string): Promise<void> {
  await db.workouts.update(workoutId, { notes });
}

/**
 * Deletes a whole session and recomputes the records of every exercise it
 * touched (7.12): a personal record set in this session must not outlive it.
 */
export async function deleteSession(workoutId: string): Promise<void> {
  const links = await db.workoutExercises.where('workoutId').equals(workoutId).toArray();
  const exerciseIds = [...new Set(links.map((link) => link.exerciseId))];

  await db.transaction('rw', db.workouts, db.workoutExercises, db.workoutSets, async () => {
    await db.workoutSets
      .where('workoutExerciseId')
      .anyOf(links.map((link) => link.id))
      .delete();
    await db.workoutExercises.where('workoutId').equals(workoutId).delete();
    await db.workouts.delete(workoutId);
  });

  await recalculateRecords(exerciseIds);
}
