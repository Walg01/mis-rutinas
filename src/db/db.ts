import { Dexie, type Table } from 'dexie';
import type {
  Equipment,
  Exercise,
  MediaAsset,
  MuscleGroup,
  PersonalRecord,
  Routine,
  RoutineExercise,
  RoutineFolder,
  Settings,
  SupersetGroup,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from './schema';

/**
 * The single IndexedDB database for the whole app.
 *
 * Declared with the `as Dexie & {...}` form rather than by subclassing.
 * With `useDefineForClassFields: true` a subclass field declaration would be
 * re-defined as `undefined` after `super()` runs, wiping the table objects
 * Dexie had just attached. This form has no such trap.
 *
 * Index rules worth remembering:
 * - IndexedDB keys may only be number, string, Date, ArrayBuffer or arrays of
 *   those. BOOLEANS ARE NOT VALID KEYS, so `isArchived`, `isCompleted` and
 *   `isDefault` are deliberately NOT indexed — indexing them would silently
 *   drop rows from the index. They are filtered in memory instead, which is
 *   free at this app's scale (one user, hundreds of rows).
 * - A compound index skips any record where one of its parts is null, so
 *   `[routineId+startedAt]` does not contain empty workouts (`routineId: null`).
 *   That is fine: it is only ever queried with a real routine id.
 */
/** The settings row is a singleton; this is its only valid primary key. */
export const SETTINGS_ID = 'singleton';

export const db = new Dexie('mis-rutinas') as Dexie & {
  muscleGroups: Table<MuscleGroup, string>;
  equipment: Table<Equipment, string>;
  exercises: Table<Exercise, string>;
  mediaAssets: Table<MediaAsset, string>;
  routineFolders: Table<RoutineFolder, string>;
  routines: Table<Routine, string>;
  routineExercises: Table<RoutineExercise, string>;
  supersetGroups: Table<SupersetGroup, string>;
  workouts: Table<Workout, string>;
  workoutExercises: Table<WorkoutExercise, string>;
  workoutSets: Table<WorkoutSet, string>;
  personalRecords: Table<PersonalRecord, string>;
  settings: Table<Settings, string>;
};

db.version(1).stores({
  muscleGroups: 'id, order, name',
  equipment: 'id, order, name',
  exercises: 'id, name, primaryMuscleGroupId, equipmentId, type, updatedAt, *otherMuscleGroupIds',
  mediaAssets: 'id, exerciseId',
  routineFolders: 'id, order',
  routines: 'id, folderId, order, updatedAt, lastPerformedAt',
  routineExercises: 'id, routineId, exerciseId, order, [routineId+order]',
  supersetGroups: 'id, routineId',
  workouts: 'id, routineId, status, startedAt, finishedAt, [routineId+startedAt], [status+startedAt]',
  workoutExercises: 'id, workoutId, exerciseId, order, [workoutId+order], [exerciseId+workoutId]',
  workoutSets: 'id, workoutExerciseId, order, [workoutExerciseId+order]',
  personalRecords: 'id, exerciseId, kind, achievedAt, [exerciseId+kind]',
  settings: 'id',
});

/**
 * Version 2 — per-exercise weight unit (specification 8.9).
 *
 * No index changes: both new fields are plain data, never queried by key. Dexie
 * only needs the tables that actually change, so the untouched eleven are not
 * repeated here.
 *
 * `weightUnit: null` on an existing exercise means "use the global unit", which
 * is exactly how those exercises behaved before this version — the upgrade
 * changes no behaviour, it only makes the field explicit.
 */
db.version(2)
  .stores({
    exercises: 'id, name, primaryMuscleGroupId, equipmentId, type, updatedAt, *otherMuscleGroupIds',
    workoutSets: 'id, workoutExerciseId, order, [workoutExerciseId+order]',
  })
  .upgrade(async (tx) => {
    await tx
      .table('exercises')
      .toCollection()
      .modify((exercise) => {
        exercise.weightUnit = null;
      });

    // Anything already recorded was necessarily typed in the global unit,
    // because there was no other unit to type it in.
    const settings = await tx.table('settings').get(SETTINGS_ID);
    const previousUnit: string = settings?.unit ?? 'kg';
    await tx
      .table('workoutSets')
      .toCollection()
      .modify((set) => {
        set.weightUnit = previousUnit;
      });
  });

/**
 * Version 3 — pause and rest timestamps on the workout (9.1, 9.3).
 *
 * Again data only, no index changes. There are no stored workouts yet when this
 * ships, but the upgrade is written anyway: a migration that assumes an empty
 * table is a migration that breaks the first time it meets real data.
 */
db.version(3)
  .stores({
    workouts:
      'id, routineId, status, startedAt, finishedAt, [routineId+startedAt], [status+startedAt]',
  })
  .upgrade(async (tx) => {
    await tx
      .table('workouts')
      .toCollection()
      .modify((workout) => {
        workout.pausedAt = null;
        workout.restEndsAt = null;
        workout.restTotalSeconds = null;
      });
  });

/** Version 4 — the automatic backup switch (11.bis). Off for existing installs. */
db.version(4)
  .stores({ settings: 'id' })
  .upgrade(async (tx) => {
    await tx
      .table('settings')
      .toCollection()
      .modify((settings) => {
        settings.autoBackupOnFinish = false;
      });
  });
