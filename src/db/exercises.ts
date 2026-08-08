import { db } from './db';
import { newId } from '../lib/id';
import type { ProcessedImage } from '../lib/images';
import type { Exercise, ExerciseType, LadderConfig, MediaAsset, Unit } from './schema';

/**
 * Every write to `exercises` and `mediaAssets` goes through this file.
 *
 * Two invariants it exists to protect (section 7.8):
 * - `Exercise.mediaIds` is the ONLY source of image order. `MediaAsset.order` is
 *   written for courtesy and never read.
 * - `coverMediaId` always points at an id that is still in `mediaIds`, or is null.
 */

/** Section 7.8: five images per exercise, hard limit. */
export const MAX_MEDIA_PER_EXERCISE = 5;

/** The editable half of an exercise — everything the form in 7.5 owns. */
export interface ExerciseDraft {
  name: string;
  primaryMuscleGroupId: string;
  otherMuscleGroupIds: string[];
  equipmentId: string | null;
  type: ExerciseType;
  allowsPartials: boolean;
  isUnilateral: boolean;
  notes: string;
  ladderConfig: LadderConfig | null;
}

export async function createExercise(draft: ExerciseDraft): Promise<string> {
  const now = Date.now();
  const exercise: Exercise = {
    ...draft,
    id: newId(),
    mediaIds: [],
    coverMediaId: null,
    // Null means "follow the global unit" (8.9). It is not part of the form:
    // the unit is changed from the weight column header, where the user is
    // actually looking at the numbers.
    weightUnit: null,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.exercises.add(exercise);
  return exercise.id;
}

/**
 * Section 8.9: changing the unit from the weight column header sticks to the
 * exercise, whether it was tapped while editing a routine or mid-workout. The
 * unit is a property of the iron being lifted, not of today's session.
 */
export async function setExerciseWeightUnit(id: string, weightUnit: Unit): Promise<void> {
  await db.exercises.update(id, { weightUnit, updatedAt: Date.now() });
}

/**
 * Section 7.5: editing changes the exercise and future routines. Already
 * recorded history is untouched — that is what `exerciseNameSnapshot` is for.
 */
export async function updateExercise(id: string, draft: ExerciseDraft): Promise<void> {
  await db.exercises.update(id, { ...draft, updatedAt: Date.now() });
}

/** Soft delete (section 7.5). History and charts keep working. */
export async function archiveExercise(id: string): Promise<void> {
  await db.exercises.update(id, { isArchived: true, updatedAt: Date.now() });
}

export async function restoreExercise(id: string): Promise<void> {
  await db.exercises.update(id, { isArchived: false, updatedAt: Date.now() });
}

/**
 * The permanent delete offered in "Ejercicios archivados". This one does remove
 * the images, as section 10 requires.
 */
export async function deleteExerciseForever(id: string): Promise<void> {
  await db.transaction('rw', db.exercises, db.mediaAssets, async () => {
    await db.mediaAssets.where('exerciseId').equals(id).delete();
    await db.exercises.delete(id);
  });
}

/** How many routines use this exercise — the count in the warning of section 13. */
export async function countRoutinesUsing(exerciseId: string): Promise<number> {
  const rows = await db.routineExercises.where('exerciseId').equals(exerciseId).toArray();
  return new Set(rows.map((row) => row.routineId)).size;
}

export interface AddMediaResult {
  added: number;
  /** Files dropped because the exercise already holds five images. */
  skipped: number;
}

/**
 * Appends processed images and keeps `mediaIds` authoritative. The first image
 * an exercise ever gets also becomes its cover, so the circle is never empty
 * when there is something to show.
 */
export async function addMediaAssets(
  exerciseId: string,
  images: ProcessedImage[],
): Promise<AddMediaResult> {
  return db.transaction('rw', db.exercises, db.mediaAssets, async () => {
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) throw new Error('El ejercicio ya no existe.');

    const room = Math.max(0, MAX_MEDIA_PER_EXERCISE - exercise.mediaIds.length);
    const accepted = images.slice(0, room);
    if (accepted.length === 0) {
      return { added: 0, skipped: images.length };
    }

    const now = Date.now();
    const assets: MediaAsset[] = accepted.map((image, index) => ({
      ...image,
      id: newId(),
      exerciseId,
      order: exercise.mediaIds.length + index,
      createdAt: now,
    }));

    await db.mediaAssets.bulkAdd(assets);

    const mediaIds = [...exercise.mediaIds, ...assets.map((asset) => asset.id)];
    await db.exercises.update(exerciseId, {
      mediaIds,
      coverMediaId: exercise.coverMediaId ?? mediaIds[0] ?? null,
      updatedAt: now,
    });

    return { added: accepted.length, skipped: images.length - accepted.length };
  });
}

export async function removeMediaAsset(exerciseId: string, mediaId: string): Promise<void> {
  await db.transaction('rw', db.exercises, db.mediaAssets, async () => {
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) return;

    const mediaIds = exercise.mediaIds.filter((id) => id !== mediaId);
    // Deleting the cover promotes the next image rather than leaving a dangling id.
    const coverMediaId =
      exercise.coverMediaId === mediaId ? (mediaIds[0] ?? null) : exercise.coverMediaId;

    await db.mediaAssets.delete(mediaId);
    await db.exercises.update(exerciseId, { mediaIds, coverMediaId, updatedAt: Date.now() });
  });
}

export async function setCoverMedia(exerciseId: string, mediaId: string): Promise<void> {
  await db.exercises.update(exerciseId, { coverMediaId: mediaId, updatedAt: Date.now() });
}

/**
 * Rewrites the display order (section 7.8). `MediaAsset.order` is refreshed as a
 * courtesy so an exported backup reads sensibly, but nothing sorts by it.
 */
export async function reorderMedia(exerciseId: string, mediaIds: string[]): Promise<void> {
  await db.transaction('rw', db.exercises, db.mediaAssets, async () => {
    await db.exercises.update(exerciseId, { mediaIds, updatedAt: Date.now() });
    await Promise.all(
      mediaIds.map((mediaId, index) => db.mediaAssets.update(mediaId, { order: index })),
    );
  });
}
