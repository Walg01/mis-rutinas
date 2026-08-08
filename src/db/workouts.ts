import { db } from './db';
import { newId } from '../lib/id';
import { effectiveUnit } from '../lib/sets';
import { findPreviousValues, keysFor } from '../lib/preload';
import { addSetToTotals, emptyTotals, setVolumeKg } from '../lib/volume';
import { elapsedSeconds } from '../lib/clock';
import type {
  Exercise,
  RoutineExercise,
  Unit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from './schema';

/**
 * Everything that writes a live session — specification 7.9, 8.3, 9.1 and 9.4.
 *
 * AUTOSAVE (9.4): there is no "save" step during a workout. Every function here
 * writes to IndexedDB immediately, so closing the app at any moment loses
 * nothing. Typing is debounced by 300 ms in `setSetValues`; checks are never
 * debounced, because a check is the one thing that must not lag behind the hand
 * that pressed it.
 */

/** Section 9.1: only one active or paused session may exist at a time. */
export async function getActiveWorkout(): Promise<Workout | undefined> {
  const rows = await db.workouts.toArray();
  return rows.find((workout) => workout.status === 'active' || workout.status === 'paused');
}

function newWorkout(routineId: string | null, name: string): Workout {
  return {
    id: newId(),
    routineId,
    routineNameSnapshot: name,
    startedAt: Date.now(),
    finishedAt: null,
    activeSeconds: 0,
    pausedSeconds: 0,
    pausedAt: null,
    restEndsAt: null,
    restTotalSeconds: null,
    status: 'active',
    totalVolumeKg: 0,
    totalSets: 0,
    notes: '',
  };
}

interface NewSetOptions {
  workoutExerciseId: string;
  order: number;
  type: WorkoutSet['type'];
  side: 'left' | 'right' | null;
  unit: Unit;
  ladderSeconds: number | null;
}

function blankSet(options: NewSetOptions): WorkoutSet {
  return {
    id: newId(),
    workoutExerciseId: options.workoutExerciseId,
    order: options.order,
    type: options.type,
    weightKg: null,
    reps: null,
    seconds: null,
    distanceM: null,
    partialReps: null,
    side: options.side,
    ladderSeconds: options.ladderSeconds,
    weightUnit: options.unit,
    isCompleted: false,
    completedAt: null,
  };
}

/**
 * Builds the sets for one exercise of the session.
 *
 * A unilateral exercise turns ONE target set into TWO rows sharing the same
 * `order`, told apart by `side` (8.5). Then history is laid on top: preloaded
 * values first, template targets only where history has nothing to say (8.3).
 */
async function buildSets(
  workoutExerciseId: string,
  exercise: Exercise,
  targets: RoutineExercise['targetSets'],
  routineId: string | null,
  unit: Unit,
): Promise<WorkoutSet[]> {
  const sides: ('left' | 'right' | null)[] = exercise.isUnilateral ? ['left', 'right'] : [null];

  const sets: WorkoutSet[] = [];
  targets.forEach((target, index) => {
    for (const side of sides) {
      sets.push(
        blankSet({
          workoutExerciseId,
          order: index,
          type: target.type,
          side,
          unit,
          ladderSeconds: null,
        }),
      );
    }
  });

  const previous = await findPreviousValues(exercise.id, routineId);
  const keys = keysFor(sets);

  return sets.map((set, index) => {
    const fromHistory = previous.values.get(keys[index]!);
    if (fromHistory) {
      return {
        ...set,
        weightKg: fromHistory.weightKg,
        reps: fromHistory.reps,
        seconds: fromHistory.seconds,
        distanceM: fromHistory.distanceM,
      };
    }

    // Step 5 of 8.3: nothing in history, fall back to the template's targets.
    const target = targets[set.order];
    return {
      ...set,
      weightKg: target?.targetWeightKg ?? null,
      reps: target?.targetReps ?? null,
      seconds: target?.targetSeconds ?? null,
      distanceM: target?.targetDistanceM ?? null,
    };
  });
}

/** Starts a session from a routine, preloaded and ready to train (7.2, 8.3). */
export async function startWorkoutFromRoutine(routineId: string): Promise<string | null> {
  const routine = await db.routines.get(routineId);
  if (!routine) return null;

  const [links, groups, settings] = await Promise.all([
    db.routineExercises.where('routineId').equals(routineId).sortBy('order'),
    db.supersetGroups.where('routineId').equals(routineId).toArray(),
    db.settings.toArray(),
  ]);
  const globalUnit: Unit = settings[0]?.unit ?? 'kg';

  const exercises = await db.exercises.bulkGet(links.map((link) => link.exerciseId));
  const workout = newWorkout(routineId, routine.name);

  const workoutExercises: WorkoutExercise[] = [];
  const workoutSets: WorkoutSet[] = [];

  for (const [index, link] of links.entries()) {
    const exercise = exercises[index];
    if (!exercise) continue;

    const group = groups.find((candidate) => candidate.id === link.supersetGroupId);
    const workoutExercise: WorkoutExercise = {
      id: newId(),
      workoutId: workout.id,
      exerciseId: exercise.id,
      exerciseNameSnapshot: exercise.name,
      order: index,
      notes: link.notes,
      restSeconds: link.restSeconds,
      supersetLabel: group?.label ?? null,
      supersetColorIndex: group?.colorIndex ?? null,
    };

    workoutExercises.push(workoutExercise);
    workoutSets.push(
      ...(await buildSets(
        workoutExercise.id,
        exercise,
        link.targetSets,
        routineId,
        effectiveUnit(exercise, globalUnit),
      )),
    );
  }

  await db.transaction(
    'rw',
    db.workouts,
    db.workoutExercises,
    db.workoutSets,
    db.routines,
    async () => {
      await db.workouts.add(workout);
      await db.workoutExercises.bulkAdd(workoutExercises);
      await db.workoutSets.bulkAdd(workoutSets);
      await db.routines.update(routineId, { lastPerformedAt: workout.startedAt });
    },
  );

  return workout.id;
}

/** Starts a session with nothing in it; exercises are added as they are done. */
export async function startEmptyWorkout(): Promise<string> {
  const workout = newWorkout(null, 'Entrenamiento vacío');
  await db.workouts.add(workout);
  return workout.id;
}

/** Adds exercises mid-session, preloaded exactly like the ones started with. */
export async function addExercisesToWorkout(
  workoutId: string,
  exercises: Exercise[],
): Promise<void> {
  const [workout, existing, settings] = await Promise.all([
    db.workouts.get(workoutId),
    db.workoutExercises.where('workoutId').equals(workoutId).sortBy('order'),
    db.settings.toArray(),
  ]);
  if (!workout) return;

  const globalUnit: Unit = settings[0]?.unit ?? 'kg';
  const workoutExercises: WorkoutExercise[] = [];
  const workoutSets: WorkoutSet[] = [];

  for (const [index, exercise] of exercises.entries()) {
    const workoutExercise: WorkoutExercise = {
      id: newId(),
      workoutId,
      exerciseId: exercise.id,
      exerciseNameSnapshot: exercise.name,
      order: existing.length + index,
      notes: '',
      restSeconds: settings[0]?.defaultRestSeconds ?? 90,
      supersetLabel: null,
      supersetColorIndex: null,
    };

    workoutExercises.push(workoutExercise);
    // One empty target set: added mid-workout there is no template to copy.
    workoutSets.push(
      ...(await buildSets(
        workoutExercise.id,
        exercise,
        [{ id: newId(), order: 0, type: 'normal', targetWeightKg: null, targetReps: null, targetSeconds: null, targetDistanceM: null }],
        workout.routineId,
        effectiveUnit(exercise, globalUnit),
      )),
    );
  }

  await db.transaction('rw', db.workoutExercises, db.workoutSets, async () => {
    await db.workoutExercises.bulkAdd(workoutExercises);
    await db.workoutSets.bulkAdd(workoutSets);
  });
}

export async function removeWorkoutExercise(workoutExerciseId: string): Promise<void> {
  await db.transaction('rw', db.workoutExercises, db.workoutSets, async () => {
    await db.workoutSets.where('workoutExerciseId').equals(workoutExerciseId).delete();
    await db.workoutExercises.delete(workoutExerciseId);
  });
}

/**
 * Adds one more set to an exercise, mirroring the last one's type and sides.
 * Transactional for the same reason as `adjustRest`: two quick taps must add two
 * sets, not two sets fighting over the same `order`.
 */
export async function addSetToWorkoutExercise(workoutExerciseId: string): Promise<void> {
  await db.transaction('rw', db.workoutSets, async () => {
    const sets = await db.workoutSets
      .where('workoutExerciseId')
      .equals(workoutExerciseId)
      .sortBy('order');
    const last = sets.at(-1);
    const nextOrder = last ? last.order + 1 : 0;
    const unilateral = sets.some((set) => set.side !== null);
    const unit: Unit = last?.weightUnit ?? 'kg';

    const sides: ('left' | 'right' | null)[] = unilateral ? ['left', 'right'] : [null];
    await db.workoutSets.bulkAdd(
      sides.map((side) =>
        blankSet({ workoutExerciseId, order: nextOrder, type: 'normal', side, unit, ladderSeconds: null }),
      ),
    );
  });
}

export async function removeWorkoutSet(setId: string): Promise<void> {
  await db.workoutSets.delete(setId);
}

export async function setSetType(setId: string, type: WorkoutSet['type']): Promise<void> {
  await db.workoutSets.update(setId, { type });
}

/**
 * Debounced writes for the fields being typed into (9.4, 300 ms).
 *
 * The pending value is kept per field, so typing a weight does not cancel the
 * reps that were typed a moment earlier in the same row.
 */
const pending = new Map<string, number>();

export function setSetValues(setId: string, patch: Partial<WorkoutSet>): void {
  for (const [field, value] of Object.entries(patch)) {
    const key = `${setId}:${field}`;
    const timer = pending.get(key);
    if (timer !== undefined) window.clearTimeout(timer);

    pending.set(
      key,
      window.setTimeout(() => {
        pending.delete(key);
        void db.workoutSets.update(setId, { [field]: value });
      }, 300),
    );
  }
}

/** Writes immediately, for the values that must not wait (checks, menus). */
export async function setSetValuesNow(setId: string, patch: Partial<WorkoutSet>): Promise<void> {
  await db.workoutSets.update(setId, patch);
}

export async function toggleSetCompleted(setId: string, isCompleted: boolean): Promise<void> {
  await db.workoutSets.update(setId, {
    isCompleted,
    completedAt: isCompleted ? Date.now() : null,
  });
}

// ---------- Rest timer ----------

export async function startRest(workoutId: string, seconds: number): Promise<void> {
  await db.workouts.update(workoutId, {
    restEndsAt: Date.now() + seconds * 1000,
    restTotalSeconds: seconds,
  });
}

/**
 * The −15s / +15s buttons. Never lets the rest go below five seconds.
 *
 * Read and write happen inside ONE transaction because tapping −15 twice fast is
 * completely normal, and outside a transaction both taps would read the same
 * starting value and the second would simply overwrite the first — fifteen
 * seconds taken off instead of thirty.
 */
export async function adjustRest(workoutId: string, deltaSeconds: number): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const workout = await db.workouts.get(workoutId);
    if (!workout || workout.restEndsAt === null) return;

    const endsAt = Math.max(Date.now() + 5000, workout.restEndsAt + deltaSeconds * 1000);
    await db.workouts.update(workoutId, {
      restEndsAt: endsAt,
      restTotalSeconds: Math.max(5, (workout.restTotalSeconds ?? 0) + deltaSeconds),
    });
  });
}

export async function clearRest(workoutId: string): Promise<void> {
  await db.workouts.update(workoutId, { restEndsAt: null, restTotalSeconds: null });
}

// ---------- Session state ----------

export async function pauseWorkout(workoutId: string): Promise<void> {
  await db.workouts.update(workoutId, { status: 'paused', pausedAt: Date.now() });
}

/**
 * Section 9.1: the pause interval is added to `pausedSeconds` on resume.
 * Transactional so a double tap cannot add the same interval twice.
 */
export async function resumeWorkout(workoutId: string): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const workout = await db.workouts.get(workoutId);
    if (!workout || workout.pausedAt === null) {
      await db.workouts.update(workoutId, { status: 'active' });
      return;
    }

    const paused = Math.floor((Date.now() - workout.pausedAt) / 1000);
    await db.workouts.update(workoutId, {
      status: 'active',
      pausedAt: null,
      pausedSeconds: workout.pausedSeconds + paused,
    });
  });
}

export async function updateWorkoutNotes(workoutId: string, notes: string): Promise<void> {
  await db.workouts.update(workoutId, { notes });
}

/** Section 9.1: discarded sessions never appear in the history. */
export async function discardWorkout(workoutId: string): Promise<void> {
  await db.workouts.update(workoutId, {
    status: 'discarded',
    finishedAt: Date.now(),
    restEndsAt: null,
    restTotalSeconds: null,
  });
}

export async function countIncompleteSets(workoutId: string): Promise<number> {
  const links = await db.workoutExercises.where('workoutId').equals(workoutId).toArray();
  const sets = await db.workoutSets
    .where('workoutExerciseId')
    .anyOf(links.map((link) => link.id))
    .toArray();
  return sets.filter((set) => !set.isCompleted).length;
}

/**
 * Closes the session (7.10).
 *
 * Unmarked sets are dropped, as 8.6 requires: only what was actually completed
 * is history. Totals are computed once, here, so every later screen reads a
 * number instead of recomputing one.
 */
export async function finishWorkout(workoutId: string, notes: string): Promise<void> {
  const workout = await db.workouts.get(workoutId);
  if (!workout) return;

  const [links, settings] = await Promise.all([
    db.workoutExercises.where('workoutId').equals(workoutId).toArray(),
    db.settings.toArray(),
  ]);
  const countWarmup = settings[0]?.countWarmupInVolume ?? true;

  const sets = await db.workoutSets
    .where('workoutExerciseId')
    .anyOf(links.map((link) => link.id))
    .toArray();

  const exercises = await db.exercises.bulkGet(links.map((link) => link.exerciseId));
  const typeByLink = new Map(
    links.map((link, index) => [link.id, exercises[index]?.type ?? 'weight_reps'] as const),
  );

  let totals = emptyTotals();
  for (const set of sets) {
    totals = addSetToTotals(totals, typeByLink.get(set.workoutExerciseId)!, set, countWarmup);
  }

  const now = Date.now();
  await db.transaction('rw', db.workouts, db.workoutSets, async () => {
    await db.workoutSets.bulkDelete(sets.filter((set) => !set.isCompleted).map((set) => set.id));
    await db.workouts.update(workoutId, {
      status: 'finished',
      finishedAt: now,
      activeSeconds: elapsedSeconds(workout, now),
      pausedAt: null,
      restEndsAt: null,
      restTotalSeconds: null,
      totalVolumeKg: totals.volumeKg,
      totalSets: totals.sets,
      notes,
    });
  });
}

/** Re-exported so the summary can show a per-set figure without duplicating 8.6. */
export { setVolumeKg };
