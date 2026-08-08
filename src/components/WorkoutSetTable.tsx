import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import Sheet from './Sheet';
import {
  SET_TYPE_LABELS,
  columnsFor,
  markerColor,
  nextSetType,
  weightPrefix,
} from '../lib/sets';
import {
  addSetToWorkoutExercise,
  removeWorkoutSet,
  setSetType,
  setSetValues,
  setSetValuesNow,
  toggleSetCompleted,
} from '../db/workouts';
import { displayToKg, formatWeight, kgToDisplay } from '../lib/units';
import { formatMmSs } from '../lib/format';
import { matchKey } from '../lib/preload';
import type { PreviousMap } from '../lib/preload';
import type { Exercise, SetType, Unit, WorkoutSet } from '../db/schema';

interface Props {
  exercise: Exercise;
  sets: WorkoutSet[];
  unit: Unit;
  onToggleUnit: () => void;
  /** What was done last time, for the ANTERIOR column (8.3). */
  previous: PreviousMap;
  /** Fires when a set is checked, so the card can start the rest (8.8). */
  onCompleted: (set: WorkoutSet) => void;
}

const LONG_PRESS_MS = 500;
const SET_TYPES: SetType[] = ['normal', 'warmup', 'failure', 'drop'];

/**
 * The set table DURING a workout — specification 7.9, 8.1, 8.2 and 8.3.
 *
 * What it adds over the routine version: the ANTERIOR column, the check, the
 * partials column, and the left/right split of a unilateral exercise.
 *
 * The typography carries the state: a preloaded value that has not been
 * confirmed is LIGHT GREY, and the moment the set is checked it becomes SOLID
 * AND BOLD. So a glance down the column tells you what you have actually done
 * today and what is still just a suggestion from last time.
 *
 * Narrow screens (8.1): ANTERIOR is the first column to go, and it does not
 * vanish — it becomes the grey placeholder inside the weight box. The check and
 * the number boxes are never shrunk.
 */
export default function WorkoutSetTable({
  exercise,
  sets,
  unit,
  onToggleUnit,
  previous,
  onCompleted,
}: Props) {
  const spec = columnsFor(exercise.type);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const isNarrow = useNarrowScreen();
  const showPrevious = !isNarrow;

  const columns = [
    '44px',
    showPrevious ? 'minmax(56px, 1fr)' : null,
    spec.weight !== 'none' ? 'minmax(64px, 1fr)' : null,
    spec.reps ? 'minmax(56px, 1fr)' : null,
    spec.seconds ? 'minmax(64px, 1fr)' : null,
    spec.distance ? 'minmax(64px, 1fr)' : null,
    exercise.allowsPartials ? '48px' : null,
    '44px',
  ].filter((column): column is string => column !== null);

  /** Set markers count per side: the I and the D of one set share a number. */
  const markers = buildMarkers(sets);

  return (
    <div className="space-y-1.5">
      <div
        className="grid items-center gap-1.5 px-1 text-micro font-semibold tracking-wide text-text-secondary uppercase"
        style={{ gridTemplateColumns: columns.join(' ') }}
      >
        <span className="text-center">{spec.markerLabel}</span>
        {showPrevious && <span className="text-center">Anterior</span>}
        {spec.weight !== 'none' && (
          <button
            type="button"
            onClick={onToggleUnit}
            aria-label={`Cambiar la unidad de ${exercise.name}. Ahora en ${unit === 'kg' ? 'kilos' : 'libras'}`}
            className="mx-auto flex h-11 items-center gap-1 rounded-button px-2 text-micro font-semibold tracking-wide text-accent uppercase active:bg-accent-soft"
          >
            {weightPrefix(spec)}
            {unit}
            <span aria-hidden="true" className="text-text-tertiary">
              ⇄
            </span>
          </button>
        )}
        {spec.reps && <span className="text-center">Reps</span>}
        {spec.seconds && <span className="text-center">Tiempo</span>}
        {spec.distance && <span className="text-center">Dist.</span>}
        {exercise.allowsPartials && <span className="text-center">P</span>}
        <span aria-hidden="true" />
      </div>

      {sets.map((set, index) => {
        const key = markers[index]!.key;
        const last = previous.get(key);
        const previousText = describePrevious(last, exercise, unit);

        return (
          <div
            key={set.id}
            className={[
              'grid items-center gap-1.5 rounded-field px-1 py-0.5',
              set.isCompleted ? 'bg-success-soft' : '',
            ].join(' ')}
            style={{ gridTemplateColumns: columns.join(' ') }}
          >
            <MarkerButton
              label={markers[index]!.label}
              side={set.side}
              type={set.type}
              onTap={() => void setSetType(set.id, nextSetType(set.type))}
              onLongPress={() => setMenuFor(set.id)}
            />

            {showPrevious && (
              <span className="tabular truncate text-center text-caption text-text-tertiary">
                {previousText ?? '—'}
              </span>
            )}

            {spec.weight !== 'none' && (
              <ValueCell
                set={set}
                value={set.weightKg === null ? null : kgToDisplay(set.weightKg, unit)}
                placeholder={isNarrow ? (previousText ?? '0') : '0'}
                decimal
                onChange={(value) =>
                  setSetValues(set.id, {
                    weightKg: value === null ? null : displayToKg(value, unit),
                    weightUnit: unit,
                  })
                }
              />
            )}

            {spec.reps && (
              <ValueCell
                set={set}
                value={set.reps}
                placeholder="0"
                onChange={(value) => setSetValues(set.id, { reps: value })}
              />
            )}

            {spec.seconds && (
              <TimeCell
                set={set}
                onChange={(value) => setSetValues(set.id, { seconds: value })}
              />
            )}

            {spec.distance && (
              <ValueCell
                set={set}
                value={set.distanceM}
                placeholder="m"
                decimal
                onChange={(value) => setSetValues(set.id, { distanceM: value })}
              />
            )}

            {exercise.allowsPartials && (
              <ValueCell
                set={set}
                value={set.partialReps}
                placeholder="p"
                onChange={(value) => setSetValues(set.id, { partialReps: value })}
              />
            )}

            <button
              type="button"
              role="checkbox"
              aria-checked={set.isCompleted}
              aria-label={`Completar serie ${markers[index]!.label}`}
              onClick={() => {
                const next = !set.isCompleted;
                void toggleSetCompleted(set.id, next);
                if (next) onCompleted(set);
              }}
              // 40x40 real, never shrunk: this is the critical target with
              // sweaty hands (8.1).
              className={[
                'flex size-10 items-center justify-center rounded-field border',
                set.isCompleted
                  ? 'border-success bg-success text-white'
                  : 'border-border bg-surface text-text-tertiary',
              ].join(' ')}
            >
              <Check size={22} strokeWidth={3} aria-hidden="true" />
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => void addSetToWorkoutExercise(sets[0]?.workoutExerciseId ?? '')}
        className="min-h-11 w-full rounded-button bg-surface-2 px-4 py-2.5 text-sub font-semibold text-text-secondary"
      >
        + Añadir serie
      </button>

      {menuFor && (
        <Sheet title="Serie" onClose={() => setMenuFor(null)}>
          <div className="p-4">
            <p className="mb-2 text-caption font-semibold tracking-wide text-text-secondary uppercase">
              Cambiar tipo
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SET_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    void setSetType(menuFor, type);
                    setMenuFor(null);
                  }}
                  className="min-h-11 rounded-button border border-border px-3 text-sub font-semibold text-text"
                >
                  {SET_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>

          <ul className="divide-y divide-border border-t border-border">
            <li>
              <button
                type="button"
                onClick={() => {
                  void setSetValuesNow(menuFor, {
                    weightKg: null,
                    reps: null,
                    seconds: null,
                    distanceM: null,
                    partialReps: null,
                  });
                  setMenuFor(null);
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Vaciar la serie
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  void removeWorkoutSet(menuFor);
                  setMenuFor(null);
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-failure"
              >
                Eliminar serie
              </button>
            </li>
          </ul>
        </Sheet>
      )}
    </div>
  );
}

/**
 * Below this width ANTERIOR does not fit as its own column (8.1).
 *
 * The threshold is deliberately low. Measured, the widest layout — marker 44 +
 * anterior 56 + weight 64 + reps 56 + partials 48 + check 44, plus gaps — comes
 * to about 356 px, so an ordinary 360 or 375 px phone shows the column. Only
 * genuinely narrow screens sacrifice it, and even then the value survives as the
 * placeholder inside the weight box.
 */
function useNarrowScreen(): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 339px)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(max-width: 339px)');
    const update = () => setNarrow(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return narrow;
}

interface Marker {
  label: string;
  key: string;
}

/**
 * Numbers the sets per 8.2 and builds the history key of 8.3 at the same time,
 * so both always agree on what "warm-up 1" means.
 */
function buildMarkers(sets: WorkoutSet[]): Marker[] {
  let number = 0;
  const ordinals = new Map<string, number>();
  let lastOrder: number | null = null;

  return sets.map((set) => {
    // The left/right pair is ONE set: it takes one number between the two.
    if (set.order !== lastOrder) {
      lastOrder = set.order;
      if (set.type === 'normal' || set.type === 'failure') number += 1;
    }

    const bucket = `${set.type}#${set.side ?? '-'}`;
    const ordinal = (ordinals.get(bucket) ?? 0) + 1;
    ordinals.set(bucket, ordinal);

    const label =
      set.type === 'warmup' ? 'C' : set.type === 'drop' ? 'D' : set.type === 'failure' ? 'F' : String(number);

    return { label, key: matchKey(set.type, ordinal, set.side) };
  });
}

/** `62 kg × 7`, in the unit it was typed in (8.9). */
function describePrevious(
  value: { weightKg: number | null; reps: number | null; seconds: number | null; distanceM: number | null; weightUnit: Unit } | undefined,
  exercise: Exercise,
  unit: Unit,
): string | null {
  if (!value) return null;

  const spec = columnsFor(exercise.type);
  const parts: string[] = [];

  if (spec.weight !== 'none' && value.weightKg !== null) {
    parts.push(formatWeight(value.weightKg, value.weightUnit ?? unit));
  }
  if (spec.reps && value.reps !== null) parts.push(`× ${value.reps}`);
  if (spec.seconds && value.seconds !== null) parts.push(formatMmSs(value.seconds));
  if (spec.distance && value.distanceM !== null) parts.push(`${value.distanceM} m`);

  return parts.length > 0 ? parts.join(' ') : null;
}

function MarkerButton({
  label,
  side,
  type,
  onTap,
  onLongPress,
}: {
  label: string;
  side: 'left' | 'right' | null;
  type: SetType;
  onTap: () => void;
  onLongPress: () => void;
}) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);

  function start() {
    fired.current = false;
    timer.current = window.setTimeout(() => {
      fired.current = true;
      onLongPress();
    }, LONG_PRESS_MS);
  }

  function cancel() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }

  useEffect(() => cancel, []);

  return (
    <button
      type="button"
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(event) => event.preventDefault()}
      onClick={() => {
        if (fired.current) return;
        onTap();
      }}
      className={['tabular h-11 rounded-button bg-surface text-body font-semibold', markerColor(type)].join(' ')}
    >
      {label}
      {side && (
        <span className="ml-0.5 text-micro text-text-secondary">{side === 'left' ? 'I' : 'D'}</span>
      )}
    </button>
  );
}

function cellClasses(isCompleted: boolean): string {
  return [
    'tabular h-11 w-full rounded-field border text-center text-body outline-none focus:border-accent',
    // The whole point: a suggestion is grey and light, what you did is solid.
    isCompleted
      ? 'border-success bg-success-soft font-bold text-text'
      : 'border-border bg-surface font-normal text-text-tertiary',
  ].join(' ');
}

function parseNumber(text: string): number | null {
  const normalized = text.replace(',', '.').trim();
  if (normalized === '') return null;
  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

function ValueCell({
  set,
  value,
  placeholder,
  decimal = false,
  onChange,
}: {
  set: WorkoutSet;
  value: number | null;
  placeholder: string;
  decimal?: boolean;
  onChange: (value: number | null) => void;
}) {
  const [text, setText] = useState(value === null ? '' : formatNumber(value));

  useEffect(() => {
    const typed = parseNumber(text);
    const same = typed === null ? value === null : value !== null && Math.abs(typed - value) < 0.005;
    if (!same) setText(value === null ? '' : formatNumber(value));
    // Only when the value changes from outside — a unit switch, for instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      value={text}
      placeholder={placeholder}
      onChange={(event) => {
        setText(event.target.value);
        onChange(parseNumber(event.target.value));
      }}
      className={cellClasses(set.isCompleted)}
    />
  );
}

function TimeCell({ set, onChange }: { set: WorkoutSet; onChange: (value: number | null) => void }) {
  const [text, setText] = useState(set.seconds === null ? '' : formatMmSs(set.seconds));

  useEffect(() => {
    setText(set.seconds === null ? '' : formatMmSs(set.seconds));
  }, [set.seconds]);

  return (
    <input
      type="text"
      inputMode="numeric"
      value={text}
      placeholder="mm:ss"
      onChange={(event) => setText(event.target.value)}
      onBlur={(event) => {
        const raw = event.target.value.trim();
        if (raw === '') {
          onChange(null);
          return;
        }
        if (raw.includes(':')) {
          const [minutes, seconds] = raw.split(':');
          onChange((Number.parseInt(minutes ?? '0', 10) || 0) * 60 + (Number.parseInt(seconds ?? '0', 10) || 0));
          return;
        }
        const seconds = Number.parseInt(raw, 10);
        onChange(Number.isFinite(seconds) ? seconds : null);
      }}
      className={cellClasses(set.isCompleted)}
    />
  );
}
