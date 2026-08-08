/**
 * Data model — specification section 4.
 *
 * Hard rules that the rest of the app depends on:
 * - Every id is a `string` produced by `crypto.randomUUID()`.
 * - Every weight is stored in KILOGRAMS. Pounds are presentation only.
 * - Images live in `MediaAsset.blob` as Blobs, never as base64.
 */

// ---------- Editable catalogs ----------

export interface MuscleGroup {
  id: string;
  name: string; // "Pecho", "Espalda alta", ...
  isDefault: boolean; // seeded ones cannot be deleted, only renamed
  order: number;
}

export interface Equipment {
  id: string;
  name: string; // "Barra", "Mancuerna", ...
  isDefault: boolean;
  order: number;
}

// ---------- Exercises ----------

export type ExerciseType =
  | 'weight_reps' // weight x reps
  | 'bodyweight_reps' // reps only (bodyweight)
  | 'weighted_bodyweight' // bodyweight + extra weight
  | 'assisted_bodyweight' // bodyweight with assistance (weight is subtracted)
  | 'duration' // time only (plank)
  | 'distance_duration' // distance + time (cardio)
  | 'weight_duration' // weight x time (farmer's walk)
  | 'tempo_ladder'; // tempo ladder (see section 8.4)

export interface Exercise {
  id: string;
  name: string;
  primaryMuscleGroupId: string;
  otherMuscleGroupIds: string[]; // optional, may be empty
  equipmentId: string | null;
  type: ExerciseType;
  allowsPartials: boolean; // enables the partial-reps column
  isUnilateral: boolean; // logged per side (see 8.5)
  /**
   * The unit this exercise's weights are TYPED in (see 8.9). `null` means "use
   * the global unit from Settings", which is what every new exercise gets.
   * Storage is always kilograms regardless; this is input and display only.
   */
  weightUnit: Unit | null;
  notes: string; // fixed technique notes for the exercise
  mediaIds: string[]; // THE source of display order; max 5 (see 7.8)
  coverMediaId: string | null; // which one shows in the circle
  ladderConfig: LadderConfig | null; // only when type === 'tempo_ladder'
  isArchived: boolean; // soft delete
  createdAt: number;
  updatedAt: number;
}

export interface LadderConfig {
  startSeconds: number; // default 1
  peakSeconds: number; // default 5
  step: number; // default 1
  repeatPeak: boolean; // default false -> 9 rounds (see 8.4)
}

export interface MediaAsset {
  id: string;
  exerciseId: string;
  blob: Blob; // compressed image, or the original GIF
  posterBlob: Blob; // static frame for the circle; for JPG/PNG a small version
  mimeType: string;
  isAnimated: boolean; // true for GIF
  width: number;
  height: number;
  bytes: number;
  order: number; // informational only — NEVER used for sorting (see 7.8)
  createdAt: number;
}

// ---------- Routines (templates) ----------

export interface RoutineFolder {
  id: string;
  name: string;
  order: number;
  isCollapsed: boolean;
}

export interface Routine {
  id: string;
  name: string;
  folderId: string | null; // null = loose, outside any folder
  notes: string;
  order: number;
  createdAt: number;
  updatedAt: number;
  lastPerformedAt: number | null;
}

export interface RoutineExercise {
  id: string;
  routineId: string;
  exerciseId: string;
  order: number;
  notes: string; // note for this exercise inside this routine
  restSeconds: number | null; // null = no automatic rest
  supersetGroupId: string | null;
  targetSets: RoutineSet[];
}

export type SetType = 'normal' | 'warmup' | 'failure' | 'drop';

export interface RoutineSet {
  id: string;
  order: number;
  type: SetType;
  targetWeightKg: number | null; // ALWAYS kilograms internally
  targetReps: number | null;
  targetSeconds: number | null;
  targetDistanceM: number | null;
}

export interface SupersetGroup {
  id: string;
  routineId: string;
  label: string; // "A", "B", "C"...
  colorIndex: number; // index into the superset palette
}

// ---------- Sessions (history) ----------

export interface Workout {
  id: string;
  routineId: string | null; // null when it was an empty workout
  routineNameSnapshot: string; // kept in case the routine is deleted
  startedAt: number;
  finishedAt: number | null;
  activeSeconds: number; // real duration, pauses excluded
  pausedSeconds: number;
  /**
   * When the current pause started (9.1). Null when running. On resume the
   * interval is added to `pausedSeconds` and this goes back to null.
   */
  pausedAt: number | null;
  /**
   * Timestamp the running rest ends, and how long it was set for (9.2, 9.3).
   * Stored rather than kept in memory so the countdown survives locking the
   * phone or closing the app: what is shown on return is recomputed from the
   * clock, never from a counter.
   */
  restEndsAt: number | null;
  restTotalSeconds: number | null;
  status: 'active' | 'paused' | 'finished' | 'discarded';
  totalVolumeKg: number;
  totalSets: number;
  notes: string;
}

export interface WorkoutExercise {
  id: string;
  workoutId: string;
  exerciseId: string;
  exerciseNameSnapshot: string;
  order: number;
  notes: string;
  restSeconds: number | null;
  supersetLabel: string | null;
  supersetColorIndex: number | null;
}

export interface WorkoutSet {
  id: string;
  workoutExerciseId: string;
  /**
   * Not unique for unilateral exercises: the left/right pair shares one
   * `order` and is told apart by `side` (see 8.5).
   */
  order: number;
  type: SetType;
  weightKg: number | null;
  reps: number | null;
  seconds: number | null;
  distanceM: number | null;
  partialReps: number | null; // only when the exercise allows partials
  side: 'left' | 'right' | null; // only when the exercise is unilateral
  ladderSeconds: number | null; // only for tempo ladders
  /**
   * Which unit this weight was typed in (see 8.9). `weightKg` still holds the
   * value in kilograms; this only records how it was written, so history and the
   * ANTERIOR column read back in the same unit even if the exercise's unit
   * changes later.
   */
  weightUnit: Unit;
  isCompleted: boolean;
  completedAt: number | null;
}

// ---------- Records ----------

export interface PersonalRecord {
  id: string;
  exerciseId: string;
  kind: 'max_weight' | 'best_1rm' | 'max_volume_session' | 'max_reps';
  value: number;
  /** Only for kind 'max_reps': at which weight it was achieved. Null otherwise. */
  atWeightKg: number | null;
  workoutId: string;
  achievedAt: number;
}

// ---------- Settings ----------

export type Unit = 'kg' | 'lb';

export interface Settings {
  id: 'singleton';
  unit: Unit;
  defaultRestSeconds: number; // default 90
  timerSoundEnabled: boolean;
  timerVibrationEnabled: boolean;
  setCheckSoundEnabled: boolean;
  keepScreenAwake: boolean; // default true
  countWarmupInVolume: boolean; // default true (see 8.6)
  /**
   * Drops a backup zip into the phone's Downloads folder every time a workout is
   * saved (11.bis). Off by default: it is the user's call whether to fill the
   * Downloads folder with zips.
   */
  autoBackupOnFinish: boolean;
  lastBackupAt: number | null;
}
