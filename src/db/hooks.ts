import { useLiveQuery } from 'dexie-react-hooks';
import { db, SETTINGS_ID } from './db';
import type {
  Equipment,
  Exercise,
  MediaAsset,
  MuscleGroup,
  PersonalRecord,
  Routine,
  RoutineFolder,
  Settings,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from './schema';

/**
 * Reactive reads. `useLiveQuery` re-renders on its own whenever the underlying
 * rows change, from anywhere in the app — that is why this project needs no
 * global state library.
 *
 * All of these return `undefined` on the very first render, before IndexedDB has
 * answered. Callers must handle that.
 */

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => db.settings.get(SETTINGS_ID), []);
}

export function useMuscleGroups(): MuscleGroup[] | undefined {
  return useLiveQuery(() => db.muscleGroups.orderBy('order').toArray(), []);
}

export function useEquipment(): Equipment[] | undefined {
  return useLiveQuery(() => db.equipment.orderBy('order').toArray(), []);
}

/** Patches the settings singleton. Any screen can call this directly. */
export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  await db.settings.update(SETTINGS_ID, patch);
}

/**
 * The session in progress, if there is one (9.1). Every screen watches this:
 * it is what makes the minimized workout bar appear on all three tabs, and what
 * stops a second session from being started by accident.
 */
export function useActiveWorkout(): Workout | null | undefined {
  return useLiveQuery(async () => {
    const rows = await db.workouts.toArray();
    return rows.find((workout) => workout.status === 'active' || workout.status === 'paused') ?? null;
  }, []);
}

export function useWorkout(workoutId: string | undefined): Workout | null | undefined {
  return useLiveQuery(
    async () => (workoutId ? ((await db.workouts.get(workoutId)) ?? null) : null),
    [workoutId],
  );
}

export interface WorkoutExerciseDetail {
  link: WorkoutExercise;
  exercise: Exercise | undefined;
  sets: WorkoutSet[];
}

/** The whole session, joined and ordered, ready to render (7.9). */
export function useWorkoutDetail(workoutId: string | undefined): WorkoutExerciseDetail[] | undefined {
  return useLiveQuery(async () => {
    if (!workoutId) return [];

    const links = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('order');
    if (links.length === 0) return [];

    const [exercises, sets] = await Promise.all([
      db.exercises.bulkGet(links.map((link) => link.exerciseId)),
      db.workoutSets
        .where('workoutExerciseId')
        .anyOf(links.map((link) => link.id))
        .toArray(),
    ]);

    return links.map((link, index) => ({
      link,
      exercise: exercises[index],
      sets: sets
        .filter((set) => set.workoutExerciseId === link.id)
        // Left before right within the same order, so the I/D pair reads in
        // the order the body works (8.5).
        .sort((a, b) => a.order - b.order || (a.side === 'left' ? -1 : 1)),
    }));
  }, [workoutId]);
}

/** Finished sessions, newest first — the history list of 7.12. */
export function useFinishedWorkouts(): Workout[] | undefined {
  return useLiveQuery(async () => {
    const rows = await db.workouts.orderBy('startedAt').reverse().toArray();
    return rows.filter((workout) => workout.status === 'finished');
  }, []);
}

/**
 * Everything needed to draw the global charts (12): sessions, their sets, and
 * the exercises behind them. One read, so the four charts and the heat map all
 * describe the same data.
 */
export interface ProgressData {
  workouts: Workout[];
  sets: WorkoutSet[];
  linkById: Map<string, WorkoutExercise>;
  exerciseById: Map<string, Exercise>;
}

export function useProgressData(): ProgressData | undefined {
  return useLiveQuery(async () => {
    const workouts = (await db.workouts.toArray()).filter(
      (workout) => workout.status === 'finished',
    );
    const links = await db.workoutExercises
      .where('workoutId')
      .anyOf(workouts.map((workout) => workout.id))
      .toArray();
    const [sets, exercises] = await Promise.all([
      db.workoutSets
        .where('workoutExerciseId')
        .anyOf(links.map((link) => link.id))
        .toArray(),
      db.exercises.toArray(),
    ]);

    return {
      workouts,
      sets,
      linkById: new Map(links.map((link) => [link.id, link])),
      exerciseById: new Map(exercises.map((exercise) => [exercise.id, exercise])),
    };
  }, []);
}

/** Every finished session of one exercise, for the charts of its card (12). */
export function useExerciseSessions(
  exerciseId: string | undefined,
): { workout: Workout; sets: WorkoutSet[] }[] | undefined {
  return useLiveQuery(async () => {
    if (!exerciseId) return [];

    const links = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray();
    if (links.length === 0) return [];

    const [workouts, sets] = await Promise.all([
      db.workouts.bulkGet(links.map((link) => link.workoutId)),
      db.workoutSets
        .where('workoutExerciseId')
        .anyOf(links.map((link) => link.id))
        .toArray(),
    ]);

    return links
      .map((link, index) => ({
        workout: workouts[index],
        sets: sets.filter((set) => set.workoutExerciseId === link.id),
      }))
      .filter((entry): entry is { workout: Workout; sets: WorkoutSet[] } => entry.workout !== undefined);
  }, [exerciseId]);
}

export function usePersonalRecords(exerciseId: string | undefined): PersonalRecord[] | undefined {
  return useLiveQuery(
    async () => (exerciseId ? db.personalRecords.where('exerciseId').equals(exerciseId).toArray() : []),
    [exerciseId],
  );
}

/** Spanish alphabetical order — `ñ` and accents land where a Spanish speaker looks. */
function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, 'es');
}

/**
 * The exercise library. Archived ones are filtered in memory on purpose:
 * `isArchived` is a boolean and IndexedDB cannot index booleans (see db.ts).
 */
export function useExercises(): Exercise[] | undefined {
  return useLiveQuery(async () => {
    const rows = await db.exercises.toArray();
    return rows.filter((exercise) => !exercise.isArchived).sort(byName);
  }, []);
}

/** Section 7.5: the soft-deleted ones, listed in Ajustes for restore or purge. */
export function useArchivedExercises(): Exercise[] | undefined {
  return useLiveQuery(async () => {
    const rows = await db.exercises.toArray();
    return rows.filter((exercise) => exercise.isArchived).sort(byName);
  }, []);
}

/** `undefined` while loading, `null` when the id does not exist. */
export function useExercise(id: string | undefined): Exercise | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.exercises.get(id)) ?? null) : null), [id]);
}

/**
 * The exercise's images, in the order `mediaIds` dictates (section 7.8) — never
 * in `MediaAsset.order` order.
 */
export function useExerciseMedia(exercise: Exercise | null | undefined): MediaAsset[] | undefined {
  const mediaIds = exercise?.mediaIds ?? [];

  return useLiveQuery(async () => {
    if (mediaIds.length === 0) return [];
    const assets = await db.mediaAssets.bulkGet(mediaIds);
    return assets.filter((asset): asset is MediaAsset => asset !== undefined);
  }, [mediaIds.join(',')]);
}

/** How many recently used exercises the "Recientes" section shows (7.4). */
const RECENT_LIMIT = 8;
/** How far back to look for them before giving up. */
const RECENT_WORKOUT_SCAN = 20;

/**
 * Ids of the last exercises actually trained, newest first — the "Recientes"
 * section of 7.4.
 *
 * Empty until phase 4 records the first workout, and that is fine: the section
 * simply does not render. The query is real, so it fills itself the day there
 * is history.
 */
export function useRecentExerciseIds(): string[] | undefined {
  return useLiveQuery(async () => {
    const workouts = await db.workouts
      .orderBy('startedAt')
      .reverse()
      .filter((workout) => workout.status === 'finished')
      .limit(RECENT_WORKOUT_SCAN)
      .toArray();

    const ids: string[] = [];
    for (const workout of workouts) {
      const rows = await db.workoutExercises.where('workoutId').equals(workout.id).sortBy('order');
      for (const row of rows) {
        if (ids.length >= RECENT_LIMIT) break;
        if (!ids.includes(row.exerciseId)) ids.push(row.exerciseId);
      }
      if (ids.length >= RECENT_LIMIT) break;
    }
    return ids;
  }, []);
}

/** Every exercise by id, for screens that need to resolve names and units. */
export function useExerciseMap(): Map<string, Exercise> | undefined {
  return useLiveQuery(async () => {
    const rows = await db.exercises.toArray();
    return new Map(rows.map((exercise) => [exercise.id, exercise]));
  }, []);
}

export function useRoutineFolders(): RoutineFolder[] | undefined {
  return useLiveQuery(() => db.routineFolders.orderBy('order').toArray(), []);
}

export interface RoutineSummary {
  routine: Routine;
  /** Exercise names in order, for the two-line preview on the card (7.2). */
  exerciseNames: string[];
}

/**
 * The routine cards of the Entrenar screen, each with the list of exercises it
 * contains. Names come from the exercise rows, so renaming an exercise updates
 * every card that uses it.
 */
export function useRoutineSummaries(): RoutineSummary[] | undefined {
  return useLiveQuery(async () => {
    const [routines, links, exercises] = await Promise.all([
      db.routines.orderBy('order').toArray(),
      db.routineExercises.toArray(),
      db.exercises.toArray(),
    ]);

    const names = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
    const byRoutine = new Map<string, typeof links>();
    for (const link of links) {
      const list = byRoutine.get(link.routineId);
      if (list) list.push(link);
      else byRoutine.set(link.routineId, [link]);
    }

    return routines.map((routine) => ({
      routine,
      exerciseNames: (byRoutine.get(routine.id) ?? [])
        .sort((a, b) => a.order - b.order)
        .map((link) => names.get(link.exerciseId) ?? 'Ejercicio borrado'),
    }));
  }, []);
}
