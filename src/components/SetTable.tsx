import { useEffect, useRef, useState } from 'react';
import Sheet from './Sheet';
import {
  SET_TYPE_LABELS,
  columnsFor,
  emptyRoutineSet,
  ladderTempoFor,
  markerColor,
  nextSetType,
  reindex,
  setMarkers,
  weightPrefix,
} from '../lib/sets';
import { displayToKg, kgToDisplay } from '../lib/units';
import { newId } from '../lib/id';
import { formatMmSs } from '../lib/format';
import type { Exercise, RoutineSet, SetType, Unit } from '../db/schema';

interface Props {
  exercise: Exercise;
  sets: RoutineSet[];
  /** The unit this exercise is typed in right now (8.9). */
  unit: Unit;
  onToggleUnit: () => void;
  /**
   * Takes a recipe rather than a finished array on purpose: two taps landing in
   * the same frame — a fat-fingered double tap on "+ Añadir serie" — would both
   * read the same stale snapshot and one of the sets would silently vanish.
   */
  onChange: (recipe: (sets: RoutineSet[]) => RoutineSet[]) => void;
}

const SET_TYPES: SetType[] = ['normal', 'warmup', 'failure', 'drop'];
const LONG_PRESS_MS = 500;

/**
 * The set table of a routine template — specification 8.1, 8.2 and 8.9.
 *
 * Columns that belong to a live workout are absent here on purpose: there is no
 * ANTERIOR (nothing was done yet), no check (nothing to complete) and no P
 * column, because partial reps are recorded per performed set, not per target.
 * A unilateral exercise also keeps ONE target row: the left/right split happens
 * when the workout starts (8.5).
 */
export default function SetTable({ exercise, sets, unit, onToggleUnit, onChange }: Props) {
  const spec = columnsFor(exercise.type);
  const markers = setMarkers(sets);
  const [menuIndex, setMenuIndex] = useState<number | null>(null);

  const columns = [
    '44px',
    spec.tempo ? '76px' : null,
    spec.weight !== 'none' ? '1fr' : null,
    spec.reps ? '1fr' : null,
    spec.seconds ? '1fr' : null,
    spec.distance ? '1fr' : null,
  ].filter((column): column is string => column !== null);

  function patchSet(index: number, changes: Partial<RoutineSet>) {
    onChange((current) =>
      current.map((set, position) => (position === index ? { ...set, ...changes } : set)),
    );
  }

  function addSet() {
    onChange((current) => [...current, emptyRoutineSet(current.length)]);
  }

  /**
   * The next type is derived INSIDE the update from whatever the set is at that
   * moment. Reading it from the rendered set would make a quick double tap
   * advance the cycle only once: both taps would see the same starting type.
   */
  function cycleType(index: number) {
    onChange((current) =>
      current.map((set, position) =>
        position === index ? { ...set, type: nextSetType(set.type) } : set,
      ),
    );
  }

  function insertAbove(index: number) {
    onChange((current) => {
      const next = [...current];
      next.splice(index, 0, emptyRoutineSet(index));
      return reindex(next);
    });
    setMenuIndex(null);
  }

  function duplicateSet(index: number) {
    onChange((current) => {
      const source = current[index];
      if (!source) return current;
      const next = [...current];
      next.splice(index + 1, 0, { ...source, id: newId() });
      return reindex(next);
    });
    setMenuIndex(null);
  }

  function removeSet(index: number) {
    onChange((current) => reindex(current.filter((_, position) => position !== index)));
    setMenuIndex(null);
  }

  return (
    <div className="space-y-2">
      <div
        className="grid items-center gap-2 px-1 text-micro font-semibold tracking-wide text-text-secondary uppercase"
        style={{ gridTemplateColumns: columns.join(' ') }}
      >
        <span className="text-center">{spec.markerLabel}</span>
        {spec.tempo && <span className="text-center">Tempo</span>}
        {spec.weight !== 'none' && (
          // Section 8.9: the header is the unit switch. It is a real 44px target
          // because it is tapped mid-set, between a dumbbell rack and a machine.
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
        {spec.distance && <span className="text-center">Distancia</span>}
      </div>

      {sets.map((set, index) => (
        <div
          key={set.id}
          className="grid items-center gap-2"
          style={{ gridTemplateColumns: columns.join(' ') }}
        >
          <MarkerButton
            label={markers[index]!}
            type={set.type}
            onTap={() => cycleType(index)}
            onLongPress={() => setMenuIndex(index)}
          />

          {spec.tempo && (
            <span className="tabular text-center text-caption text-text-secondary">
              {ladderTempoFor(exercise, index) ?? '—'}
            </span>
          )}

          {spec.weight !== 'none' && (
            <NumericCell
              value={set.targetWeightKg === null ? null : kgToDisplay(set.targetWeightKg, unit)}
              onChange={(value) =>
                patchSet(index, {
                  targetWeightKg: value === null ? null : displayToKg(value, unit),
                })
              }
              placeholder="0"
              decimal
            />
          )}

          {spec.reps && (
            <NumericCell
              value={set.targetReps}
              onChange={(value) => patchSet(index, { targetReps: value })}
              placeholder="0"
            />
          )}

          {spec.seconds && (
            <TimeCell
              value={set.targetSeconds}
              onChange={(value) => patchSet(index, { targetSeconds: value })}
            />
          )}

          {spec.distance && (
            <NumericCell
              value={set.targetDistanceM}
              onChange={(value) => patchSet(index, { targetDistanceM: value })}
              placeholder="m"
              decimal
            />
          )}
        </div>
      ))}

      <button
        type="button"
        onClick={addSet}
        className="min-h-11 w-full rounded-button bg-surface-2 px-4 py-2.5 text-sub font-semibold text-text-secondary"
      >
        + Añadir serie
      </button>

      {menuIndex !== null && sets[menuIndex] && (
        <Sheet title={`Serie ${markers[menuIndex]}`} onClose={() => setMenuIndex(null)}>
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
                    patchSet(menuIndex, { type });
                    setMenuIndex(null);
                  }}
                  className={[
                    'min-h-11 rounded-button border px-3 text-sub font-semibold',
                    sets[menuIndex]!.type === type
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border text-text',
                  ].join(' ')}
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
                onClick={() => insertAbove(menuIndex)}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Insertar serie arriba
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => duplicateSet(menuIndex)}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Duplicar serie
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => removeSet(menuIndex)}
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
 * The set marker: a tap cycles `número → C → F → número`, a long press opens the
 * menu where the drop set lives (8.2).
 */
function MarkerButton({
  label,
  type,
  onTap,
  onLongPress,
}: {
  label: string;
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
        // Swallow the click that follows a long press, or the type would both
        // open the menu and cycle.
        if (fired.current) return;
        onTap();
      }}
      className={[
        'tabular h-11 rounded-button bg-surface text-body font-semibold',
        markerColor(type),
      ].join(' ')}
    >
      {label}
    </button>
  );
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

/**
 * A numeric cell that keeps what the user typed while they type it.
 *
 * The local text is only overwritten when the value changes from OUTSIDE — a
 * unit switch, for example — so typing `45,` does not get rewritten to `45`
 * under the cursor.
 */
function NumericCell({
  value,
  onChange,
  placeholder,
  decimal = false,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder: string;
  decimal?: boolean;
}) {
  const [text, setText] = useState(value === null ? '' : formatNumber(value));

  useEffect(() => {
    const typed = parseNumber(text);
    const same = typed === null ? value === null : value !== null && Math.abs(typed - value) < 0.005;
    if (!same) setText(value === null ? '' : formatNumber(value));
    // Watching `value` alone is the point: local edits must not trigger this.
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
      className="tabular h-11 w-full rounded-field border border-border bg-surface text-center text-body font-semibold text-text outline-none placeholder:font-normal placeholder:text-text-tertiary focus:border-accent"
    />
  );
}

/** Time cell: accepts `90` or `1:30`, always shows `mm:ss`. */
function TimeCell({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const [text, setText] = useState(value === null ? '' : formatMmSs(value));

  useEffect(() => {
    setText(value === null ? '' : formatMmSs(value));
  }, [value]);

  function commit(raw: string) {
    const trimmed = raw.trim();
    if (trimmed === '') {
      onChange(null);
      return;
    }

    if (trimmed.includes(':')) {
      const [minutes, seconds] = trimmed.split(':');
      const total = (Number.parseInt(minutes ?? '0', 10) || 0) * 60 + (Number.parseInt(seconds ?? '0', 10) || 0);
      onChange(total);
      return;
    }

    const seconds = Number.parseInt(trimmed, 10);
    onChange(Number.isFinite(seconds) ? seconds : null);
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      value={text}
      placeholder="mm:ss"
      onChange={(event) => setText(event.target.value)}
      onBlur={(event) => commit(event.target.value)}
      className="tabular h-11 w-full rounded-field border border-border bg-surface text-center text-body font-semibold text-text outline-none placeholder:font-normal placeholder:text-text-tertiary focus:border-accent"
    />
  );
}
