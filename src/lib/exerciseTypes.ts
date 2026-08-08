import type { ExerciseType, LadderConfig } from '../db/schema';

/**
 * The eight exercise types (section 4) with the Spanish labels the pickers show,
 * plus the tempo-ladder maths from section 8.4.
 */

interface TypeOption {
  value: ExerciseType;
  label: string;
  /** A familiar example, so the user can pick without reading the spec. */
  hint: string;
}

export const EXERCISE_TYPE_OPTIONS: TypeOption[] = [
  { value: 'weight_reps', label: 'Peso × repeticiones', hint: 'Press de banca, sentadilla' },
  { value: 'bodyweight_reps', label: 'Solo repeticiones', hint: 'Dominadas, fondos' },
  { value: 'weighted_bodyweight', label: 'Peso corporal + peso extra', hint: 'Dominadas con lastre' },
  { value: 'assisted_bodyweight', label: 'Peso corporal asistido', hint: 'Dominadas en máquina de ayuda' },
  { value: 'duration', label: 'Solo tiempo', hint: 'Plancha' },
  { value: 'distance_duration', label: 'Distancia + tiempo', hint: 'Cinta, remo, bicicleta' },
  { value: 'weight_duration', label: 'Peso × tiempo', hint: 'Caminata del granjero' },
  { value: 'tempo_ladder', label: 'Escalera de tempo', hint: 'Rondas que suben y bajan de tempo' },
];

export function exerciseTypeLabel(type: ExerciseType): string {
  return EXERCISE_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type;
}

/** Section 8.4: start 1, peak 5, step 1, peak not repeated -> 9 rounds. */
export const DEFAULT_LADDER_CONFIG: LadderConfig = {
  startSeconds: 1,
  peakSeconds: 5,
  step: 1,
  repeatPeak: false,
};

/**
 * The round-by-round tempo sequence, e.g. `1,2,3,4,5,4,3,2,1`.
 * Values are sanitised here so a half-typed form cannot produce an endless loop.
 */
export function buildLadderSequence(config: LadderConfig): number[] {
  const start = Math.max(1, Math.round(config.startSeconds));
  const peak = Math.max(start, Math.round(config.peakSeconds));
  const step = Math.max(1, Math.round(config.step));

  const up: number[] = [];
  for (let seconds = start; seconds < peak; seconds += step) up.push(seconds);

  const top = config.repeatPeak ? [peak, peak] : [peak];
  return [...up, ...top, ...[...up].reverse()];
}

/** `1s → 2s → 3s → 4s → 5s → 4s → 3s → 2s → 1s`, the preview from section 7.5. */
export function formatLadderPreview(config: LadderConfig): string {
  return buildLadderSequence(config)
    .map((seconds) => `${seconds}s`)
    .join(' → ');
}
