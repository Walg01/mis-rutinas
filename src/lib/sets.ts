import { newId } from './id';
import { buildLadderSequence } from './exerciseTypes';
import type { Exercise, ExerciseType, RoutineSet, SetType, Unit } from '../db/schema';

/**
 * Set numbering, the tap cycle and the per-type columns — specification 8.1,
 * 8.2 and 8.9.
 */

/** Which editable columns a type shows, beyond the set marker (8.1). */
export interface ColumnSpec {
  weight: 'none' | 'plain' | 'plus' | 'minus';
  reps: boolean;
  seconds: boolean;
  distance: boolean;
  /** Tempo ladders show a read-only TEMPO column fed by the sequence (8.4). */
  tempo: boolean;
  /** What the first column is called: SERIE, or RONDA for ladders. */
  markerLabel: string;
}

const COLUMNS: Record<ExerciseType, ColumnSpec> = {
  weight_reps: { weight: 'plain', reps: true, seconds: false, distance: false, tempo: false, markerLabel: 'SERIE' },
  bodyweight_reps: { weight: 'none', reps: true, seconds: false, distance: false, tempo: false, markerLabel: 'SERIE' },
  weighted_bodyweight: { weight: 'plus', reps: true, seconds: false, distance: false, tempo: false, markerLabel: 'SERIE' },
  assisted_bodyweight: { weight: 'minus', reps: true, seconds: false, distance: false, tempo: false, markerLabel: 'SERIE' },
  duration: { weight: 'none', reps: false, seconds: true, distance: false, tempo: false, markerLabel: 'SERIE' },
  distance_duration: { weight: 'none', reps: false, seconds: true, distance: true, tempo: false, markerLabel: 'SERIE' },
  weight_duration: { weight: 'plain', reps: false, seconds: true, distance: false, tempo: false, markerLabel: 'SERIE' },
  tempo_ladder: { weight: 'plain', reps: true, seconds: false, distance: false, tempo: true, markerLabel: 'RONDA' },
};

export function columnsFor(type: ExerciseType): ColumnSpec {
  return COLUMNS[type];
}

/** The `+`/`−` prefix the weight header carries for the bodyweight types (8.1). */
export function weightPrefix(spec: ColumnSpec): string {
  if (spec.weight === 'plus') return '+';
  if (spec.weight === 'minus') return '−';
  return '';
}

/**
 * What the first column prints for each set — specification 8.2.
 *
 * Only `normal` and `failure` consume a number. `failure` shows the letter F but
 * still takes its place in the count, so warm-up, warm-up, normal, normal,
 * failure, normal reads `C · C · 1 · 2 · F · 4`.
 */
export function setMarkers(sets: Pick<RoutineSet, 'type'>[]): string[] {
  let number = 0;
  return sets.map((set) => {
    switch (set.type) {
      case 'warmup':
        return 'C';
      case 'drop':
        return 'D';
      case 'failure':
        number += 1;
        return 'F';
      case 'normal':
        number += 1;
        return String(number);
    }
  });
}

/** Tailwind text colour for a marker (design tokens, section 6). */
export function markerColor(type: SetType): string {
  switch (type) {
    case 'warmup':
      return 'text-warmup';
    case 'failure':
      return 'text-failure';
    case 'drop':
      return 'text-drop';
    case 'normal':
      return 'text-text';
  }
}

/**
 * The tap cycle: `número → C → F → número` (8.2).
 *
 * Drop sets are deliberately NOT in the cycle — with sweaty hands every extra
 * tap is a chance to get it wrong, and drop sets are rare. Tapping a D returns
 * it to the normal cycle; D is only ever assigned from the long-press menu.
 */
export function nextSetType(current: SetType): SetType {
  switch (current) {
    case 'normal':
      return 'warmup';
    case 'warmup':
      return 'failure';
    case 'failure':
      return 'normal';
    case 'drop':
      return 'normal';
  }
}

export const SET_TYPE_LABELS: Record<SetType, string> = {
  normal: 'Normal',
  warmup: 'Calentamiento',
  failure: 'Al fallo',
  drop: 'Drop set',
};

/** A blank target set, ready to be typed into. */
export function emptyRoutineSet(order: number, type: SetType = 'normal'): RoutineSet {
  return {
    id: newId(),
    order,
    type,
    targetWeightKg: null,
    targetReps: null,
    targetSeconds: null,
    targetDistanceM: null,
  };
}

/**
 * The sets an exercise starts with when it is dropped into a routine.
 * A tempo ladder arrives with its whole sequence already laid out (8.4); every
 * other type starts with a single empty set.
 */
export function initialSetsFor(exercise: Exercise): RoutineSet[] {
  if (exercise.type === 'tempo_ladder' && exercise.ladderConfig) {
    return buildLadderSequence(exercise.ladderConfig).map((_, index) => emptyRoutineSet(index));
  }
  return [emptyRoutineSet(0)];
}

/**
 * The tempo shown on round N of a ladder, e.g. `3s / 3s`. Rounds added by hand
 * beyond the generated sequence have no tempo of their own (8.4).
 */
export function ladderTempoFor(exercise: Exercise, index: number): string | null {
  if (exercise.type !== 'tempo_ladder' || !exercise.ladderConfig) return null;
  const seconds = buildLadderSequence(exercise.ladderConfig)[index];
  return seconds === undefined ? null : `${seconds}s / ${seconds}s`;
}

/** Renumbers `order` after an insert, a delete or a drag. */
export function reindex(sets: RoutineSet[]): RoutineSet[] {
  return sets.map((set, index) => ({ ...set, order: index }));
}

/**
 * The unit an exercise's weights are typed in (8.9): its own, or the global one
 * from Settings when it has no preference of its own.
 */
export function effectiveUnit(exercise: Exercise | undefined, globalUnit: Unit): Unit {
  return exercise?.weightUnit ?? globalUnit;
}
