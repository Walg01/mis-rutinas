import { useMemo, useState, type ReactNode } from 'react';
import { Check, Info, Search, X } from 'lucide-react';
import MediaCircle from './MediaCircle';
import ExerciseDetail from './ExerciseDetail';
import ExerciseForm from './ExerciseForm';
import Sheet from './Sheet';
import {
  useEquipment,
  useExercises,
  useMuscleGroups,
  useRecentExerciseIds,
} from '../db/hooks';
import type { Exercise } from '../db/schema';

interface Props {
  onCancel: () => void;
  /** `asSuperset` is true when the user tapped "Añadir como superserie" (8.8). */
  onAdd: (exercises: Exercise[], asSuperset: boolean) => void;
}

type OpenFilter = 'none' | 'equipment' | 'muscle';

/**
 * Section 7.4 — Añadir ejercicio.
 *
 * A full-screen layer rather than a route, because the routine being edited only
 * exists in memory until Guardar: navigating away would throw it out.
 *
 * Multiple selection is the point of this screen. With two or more picked, the
 * "Añadir como superserie" button appears next to plain "Añadir" (8.8).
 */
export default function ExercisePicker({ onCancel, onAdd }: Props) {
  const exercises = useExercises();
  const muscleGroups = useMuscleGroups();
  const equipment = useEquipment();
  const recentIds = useRecentExerciseIds();

  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<string | null>(null);
  const [equipmentFilter, setEquipmentFilter] = useState<string | null>(null);
  const [openFilter, setOpenFilter] = useState<OpenFilter>('none');
  const [selected, setSelected] = useState<string[]>([]);
  /** Which exercise's card the (i) opened, as a layer over the picker. */
  const [infoFor, setInfoFor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const muscleName = useMemo(
    () => new Map((muscleGroups ?? []).map((group) => [group.id, group.name])),
    [muscleGroups],
  );

  const visible = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('es');
    return (exercises ?? []).filter((exercise) => {
      if (needle && !exercise.name.toLocaleLowerCase('es').includes(needle)) return false;
      if (equipmentFilter && exercise.equipmentId !== equipmentFilter) return false;
      if (muscleFilter && exercise.primaryMuscleGroupId !== muscleFilter) return false;
      return true;
    });
  }, [exercises, search, equipmentFilter, muscleFilter]);

  /** Recently trained, filtered like the rest of the list (7.4). */
  const recent = useMemo(() => {
    if (!recentIds || recentIds.length === 0) return [];
    return recentIds
      .map((id) => visible.find((exercise) => exercise.id === id))
      .filter((exercise): exercise is Exercise => exercise !== undefined);
  }, [recentIds, visible]);

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function chosen(): Exercise[] {
    // In tap order, so "Añadir como superserie" builds the group in the order
    // the user picked them.
    return selected
      .map((id) => (exercises ?? []).find((exercise) => exercise.id === id))
      .filter((exercise): exercise is Exercise => exercise !== undefined);
  }

  return (
    // `layer-full`, never `inset-0`: the shared bottom safe-area rule (section 6).
    <div className="layer-full z-30 flex flex-col bg-bg">
      <header className="flex items-center justify-between gap-2 border-b border-border px-2 py-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 rounded-button px-3 text-sub text-text-secondary"
        >
          Cancelar
        </button>
        <h2 className="text-body font-semibold text-text">Añadir ejercicio</h2>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="min-h-11 rounded-button px-3 text-sub font-semibold text-accent"
        >
          Crear
        </button>
      </header>

      <div className="space-y-3 border-b border-border px-4 py-3">
        <label className="flex items-center gap-2 rounded-field border border-border bg-surface px-3">
          <Search size={18} className="shrink-0 text-text-tertiary" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar ejercicio"
            aria-label="Buscar ejercicio"
            className="h-11 w-full bg-transparent text-sub text-text outline-none placeholder:text-text-tertiary"
          />
        </label>

        <div className="flex gap-2">
          <FilterChip
            label={
              equipmentFilter
                ? (equipment?.find((item) => item.id === equipmentFilter)?.name ?? 'Equipamiento')
                : 'Todo el equipamiento'
            }
            isActive={equipmentFilter !== null}
            onOpen={() => setOpenFilter('equipment')}
            onClear={() => setEquipmentFilter(null)}
          />
          <FilterChip
            label={muscleFilter ? (muscleName.get(muscleFilter) ?? 'Músculo') : 'Todos los músculos'}
            isActive={muscleFilter !== null}
            onOpen={() => setOpenFilter('muscle')}
            onClear={() => setMuscleFilter(null)}
          />
        </div>
      </div>

      {/* Bottom padding clears the floating button so the last row stays reachable. */}
      <div className="flex-1 overflow-y-auto overscroll-contain pb-40">
        {visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-sub text-text-secondary">
            {exercises && exercises.length === 0
              ? 'Aún no tienes ejercicios. Crea el primero para empezar a armar tus rutinas.'
              : 'Ningún ejercicio coincide con la búsqueda.'}
          </p>
        ) : (
          <>
            {recent.length > 0 && (
              <>
                <SectionHeading>Recientes</SectionHeading>
                <ul className="divide-y divide-border">
                  {recent.map((exercise) => (
                    <PickerRow
                      key={`recent-${exercise.id}`}
                      exercise={exercise}
                      muscleName={muscleName}
                      isSelected={selected.includes(exercise.id)}
                      onToggle={() => toggle(exercise.id)}
                      onInfo={() => setInfoFor(exercise.id)}
                    />
                  ))}
                </ul>
              </>
            )}

            <SectionHeading>Todos los ejercicios</SectionHeading>
            <ul className="divide-y divide-border">
              {visible.map((exercise) => (
                <PickerRow
                  key={exercise.id}
                  exercise={exercise}
                  muscleName={muscleName}
                  isSelected={selected.includes(exercise.id)}
                  onToggle={() => toggle(exercise.id)}
                  onInfo={() => setInfoFor(exercise.id)}
                />
              ))}
            </ul>
          </>
        )}
      </div>

      {/*
        Floating over the list rather than pinned to the very bottom edge: on
        Android the browser's collapsing address bar sits on top of that edge and
        would hide the button, which makes the whole picker look broken.
      */}
      {selected.length > 0 && (
        <div className="pb-safe pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 px-4 pt-10">
          {selected.length >= 2 && (
            <button
              type="button"
              onClick={() => onAdd(chosen(), true)}
              className="pointer-events-auto min-h-12 w-full rounded-button border border-accent bg-bg px-3 text-sub font-semibold text-accent shadow-lg"
            >
              Añadir como superserie
            </button>
          )}
          <button
            type="button"
            onClick={() => onAdd(chosen(), false)}
            className="pointer-events-auto min-h-12 w-full rounded-button bg-accent px-3 text-body font-semibold text-white shadow-lg"
          >
            Añadir {selected.length} {selected.length === 1 ? 'ejercicio' : 'ejercicios'}
          </button>
        </div>
      )}

      {infoFor && <ExerciseDetail exerciseId={infoFor} onClose={() => setInfoFor(null)} />}

      {/*
        Creating an exercise is a LAYER too, never a navigation: nothing reached
        from the routine editor may unmount the routine being built. The new
        exercise comes back already selected, which is why the user went looking
        for it in the first place.
      */}
      {creating && (
        <ExerciseForm
          overlay={{
            onSaved: (newExerciseId) => {
              setSelected((current) =>
                current.includes(newExerciseId) ? current : [...current, newExerciseId],
              );
              setCreating(false);
            },
            onCancel: () => setCreating(false),
          }}
        />
      )}

      {openFilter === 'equipment' && (
        <Sheet title="Equipamiento" onClose={() => setOpenFilter('none')}>
          <OptionList
            options={[
              { id: null, name: 'Todo el equipamiento' },
              ...(equipment ?? []).map((item) => ({ id: item.id, name: item.name })),
            ]}
            selectedId={equipmentFilter}
            onSelect={(id) => {
              setEquipmentFilter(id);
              setOpenFilter('none');
            }}
          />
        </Sheet>
      )}

      {openFilter === 'muscle' && (
        <Sheet title="Grupo muscular" onClose={() => setOpenFilter('none')}>
          <OptionList
            options={[
              { id: null, name: 'Todos los músculos' },
              ...(muscleGroups ?? []).map((group) => ({ id: group.id, name: group.name })),
            ]}
            selectedId={muscleFilter}
            onSelect={(id) => {
              setMuscleFilter(id);
              setOpenFilter('none');
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="bg-surface px-4 py-2 text-caption font-semibold tracking-wide text-text-secondary uppercase">
      {children}
    </h3>
  );
}

/**
 * One row of the picker — specification 7.4.
 *
 * THE WHOLE ROW selects, photo circle included. Nothing inside it navigates:
 * here the circle is part of the selection area, not a way into the image
 * viewer. That is the documented exception to 7.7.
 *
 * The (i) is the only other target, and it opens the exercise card as a layer.
 */
function PickerRow({
  exercise,
  muscleName,
  isSelected,
  onToggle,
  onInfo,
}: {
  exercise: Exercise;
  muscleName: Map<string, string>;
  isSelected: boolean;
  onToggle: () => void;
  onInfo: () => void;
}) {
  return (
    <li
      className={['flex items-center gap-1 pr-1', isSelected ? 'bg-accent-soft' : 'bg-bg'].join(' ')}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={isSelected}
        className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-left"
      >
        <span className="relative shrink-0">
          <MediaCircle mediaId={exercise.coverMediaId} size={44} name={exercise.name} />
          {isSelected && (
            <span
              className="absolute inset-0 flex items-center justify-center rounded-full border border-accent bg-accent-soft/90"
              aria-hidden="true"
            >
              <Check size={24} strokeWidth={3} className="text-accent" />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={[
              'block truncate text-body font-semibold',
              isSelected ? 'text-accent' : 'text-text',
            ].join(' ')}
          >
            {exercise.name}
          </span>
          <span className="block truncate text-caption text-text-secondary">
            {muscleName.get(exercise.primaryMuscleGroupId) ?? 'Sin grupo muscular'}
          </span>
        </span>
      </button>

      {/* Section 7.4: the (i) is the ONLY thing that opens the detail. */}
      <button
        type="button"
        onClick={onInfo}
        aria-label={`Ver la ficha de ${exercise.name}`}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-tertiary active:bg-surface-2"
      >
        <Info size={20} aria-hidden="true" />
      </button>
    </li>
  );
}

function FilterChip({
  label,
  isActive,
  onOpen,
  onClear,
}: {
  label: string;
  isActive: boolean;
  onOpen: () => void;
  onClear: () => void;
}) {
  return (
    <span
      className={[
        'flex min-h-11 flex-1 items-center rounded-button border text-caption font-semibold',
        isActive
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-border bg-bg text-text-secondary',
      ].join(' ')}
    >
      <button type="button" onClick={onOpen} className="min-h-11 flex-1 truncate px-3 py-2 text-left">
        {label}
      </button>
      {isActive && (
        <button
          type="button"
          onClick={onClear}
          aria-label={`Quitar filtro ${label}`}
          className="flex size-10 items-center justify-center"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

function OptionList({
  options,
  selectedId,
  onSelect,
}: {
  options: { id: string | null; name: string }[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <ul className="divide-y divide-border">
      {options.map((option) => (
        <li key={option.id ?? 'all'}>
          <button
            type="button"
            onClick={() => onSelect(option.id)}
            className={[
              'w-full px-4 py-3.5 text-left text-sub',
              option.id === selectedId ? 'font-semibold text-accent' : 'text-text',
            ].join(' ')}
          >
            {option.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
