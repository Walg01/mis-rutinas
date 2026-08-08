import { db } from './db';
import { newId } from '../lib/id';
import { normalizeOrder, pruneGroups } from '../lib/supersets';
import type { Routine, RoutineExercise, RoutineFolder, SupersetGroup } from './schema';

/**
 * Routines, folders and supersets — specification 7.2, 7.3 and 8.8.
 *
 * The editor works on a draft held in React state and writes it in one
 * transaction when the user taps Guardar, which is what the Cancelar / Guardar
 * header of 7.3 promises: nothing is written until you say so.
 */

export interface RoutineDraft {
  name: string;
  notes: string;
  folderId: string | null;
  exercises: RoutineExercise[];
  groups: SupersetGroup[];
}

// ---------- Folders ----------

export async function createFolder(name: string): Promise<string> {
  const folders = await db.routineFolders.toArray();
  const folder: RoutineFolder = {
    id: newId(),
    name,
    order: folders.length,
    isCollapsed: false,
  };
  await db.routineFolders.add(folder);
  return folder.id;
}

export async function renameFolder(id: string, name: string): Promise<void> {
  await db.routineFolders.update(id, { name });
}

export async function setFolderCollapsed(id: string, isCollapsed: boolean): Promise<void> {
  await db.routineFolders.update(id, { isCollapsed });
}

/** Deleting a folder never deletes routines: they just come out of it. */
export async function deleteFolder(id: string): Promise<void> {
  await db.transaction('rw', db.routineFolders, db.routines, async () => {
    await db.routines.where('folderId').equals(id).modify({ folderId: null });
    await db.routineFolders.delete(id);
  });
}

export async function reorderFolders(ids: string[]): Promise<void> {
  await db.transaction('rw', db.routineFolders, async () => {
    await Promise.all(ids.map((id, order) => db.routineFolders.update(id, { order })));
  });
}

// ---------- Routines ----------

/** Everything the editor needs, in one read. */
export async function loadRoutineDraft(routineId: string): Promise<RoutineDraft | null> {
  const routine = await db.routines.get(routineId);
  if (!routine) return null;

  const [exercises, groups] = await Promise.all([
    db.routineExercises.where('routineId').equals(routineId).sortBy('order'),
    db.supersetGroups.where('routineId').equals(routineId).toArray(),
  ]);

  return {
    name: routine.name,
    notes: routine.notes,
    folderId: routine.folderId,
    exercises,
    groups,
  };
}

/**
 * Writes a whole routine at once. Children are replaced rather than diffed:
 * a routine holds a handful of rows, and a wholesale rewrite cannot leave an
 * orphan behind the way a partial update can.
 */
export async function saveRoutine(
  routineId: string | null,
  draft: RoutineDraft,
): Promise<string> {
  const cleaned = pruneGroups(normalizeOrder(draft.exercises), draft.groups);
  const now = Date.now();

  return db.transaction(
    'rw',
    db.routines,
    db.routineExercises,
    db.supersetGroups,
    async () => {
      let id = routineId;

      if (id === null) {
        const existing = await db.routines.count();
        const routine: Routine = {
          id: newId(),
          name: draft.name,
          folderId: draft.folderId,
          notes: draft.notes,
          order: existing,
          createdAt: now,
          updatedAt: now,
          lastPerformedAt: null,
        };
        await db.routines.add(routine);
        id = routine.id;
      } else {
        await db.routines.update(id, {
          name: draft.name,
          notes: draft.notes,
          folderId: draft.folderId,
          updatedAt: now,
        });
        await db.routineExercises.where('routineId').equals(id).delete();
        await db.supersetGroups.where('routineId').equals(id).delete();
      }

      await db.supersetGroups.bulkAdd(cleaned.groups.map((group) => ({ ...group, routineId: id })));
      await db.routineExercises.bulkAdd(
        cleaned.exercises.map((exercise) => ({ ...exercise, routineId: id })),
      );

      return id;
    },
  );
}

export async function deleteRoutine(routineId: string): Promise<void> {
  await db.transaction('rw', db.routines, db.routineExercises, db.supersetGroups, async () => {
    await db.routineExercises.where('routineId').equals(routineId).delete();
    await db.supersetGroups.where('routineId').equals(routineId).delete();
    await db.routines.delete(routineId);
  });
}

/**
 * Copies a routine, its exercises and its supersets under fresh ids. New ids are
 * mandatory: reusing them would make the copy and the original share rows.
 */
export async function duplicateRoutine(routineId: string): Promise<string | null> {
  return db.transaction('rw', db.routines, db.routineExercises, db.supersetGroups, async () => {
    const source = await db.routines.get(routineId);
    if (!source) return null;

    const [exercises, groups] = await Promise.all([
      db.routineExercises.where('routineId').equals(routineId).sortBy('order'),
      db.supersetGroups.where('routineId').equals(routineId).toArray(),
    ]);

    const now = Date.now();
    const copyId = newId();
    const count = await db.routines.count();

    await db.routines.add({
      ...source,
      id: copyId,
      name: `${source.name} (copia)`,
      order: count,
      createdAt: now,
      updatedAt: now,
      lastPerformedAt: null,
    });

    const groupIdMap = new Map(groups.map((group) => [group.id, newId()]));
    await db.supersetGroups.bulkAdd(
      groups.map((group) => ({ ...group, id: groupIdMap.get(group.id)!, routineId: copyId })),
    );
    await db.routineExercises.bulkAdd(
      exercises.map((exercise) => ({
        ...exercise,
        id: newId(),
        routineId: copyId,
        supersetGroupId:
          exercise.supersetGroupId === null
            ? null
            : (groupIdMap.get(exercise.supersetGroupId) ?? null),
        targetSets: exercise.targetSets.map((set) => ({ ...set, id: newId() })),
      })),
    );

    return copyId;
  });
}

export async function moveRoutineToFolder(
  routineId: string,
  folderId: string | null,
): Promise<void> {
  await db.routines.update(routineId, { folderId, updatedAt: Date.now() });
}

export async function reorderRoutines(ids: string[]): Promise<void> {
  await db.transaction('rw', db.routines, async () => {
    await Promise.all(ids.map((id, order) => db.routines.update(id, { order })));
  });
}
