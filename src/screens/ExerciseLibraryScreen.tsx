import { useMemo, useState } from 'react';
import { Dumbbell, Plus, Search, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import ScreenHeader from '../components/ScreenHeader';
import EmptyState from '../components/EmptyState';
import MediaCircle from '../components/MediaCircle';
import Sheet from '../components/Sheet';
import {
  useEquipment,
  useExercises,
  useMuscleGroups,
  useRecentExerciseIds,
} from '../db/hooks';
import type { Exercise } from '../db/schema';

type OpenFilter = 'none' | 'equipment' | 'muscle';

/**
 * The exercise library — the standalone version of the picker described in
 * section 7.4. Search, the two filter chips, "Recientes" and "Todos los
 * ejercicios" all behave as specified.
 *
 * What is deliberately NOT here: multi-selection and the "Añadir como
 * superserie" button. Those exist to feed a routine, and routines are phase 3;
 * here a row simply opens the exercise. For the same reason there is no (i)
 * icon: the whole row already leads to the detail screen.
 */
export default function ExerciseLibraryScreen() {
  const navigate = useNavigate();
  const exercises = useExercises();
  const muscleGroups = useMuscleGroups();
  const equipment = useEquipment();

  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<string | null>(null);
  const [equipmentFilter, setEquipmentFilter] = useState<string | null>(null);
  const [openFilter, setOpenFilter] = useState<OpenFilter>('none');

  const muscleName = useMemo(
    () => new Map((muscleGroups ?? []).map((group) => [group.id, group.name])),
    [muscleGroups],
  );

  /**
   * Recently used, newest first. Empty until phase 4 records the first workout —
   * the section simply does not render, no placeholder needed. Shared with the
   * routine picker (7.4) so both lists agree on what "reciente" means.
   */
  const recentIds = useRecentExerciseIds();

  const visible = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('es');
    return (exercises ?? []).filter((exercise) => {
      if (needle && !exercise.name.toLocaleLowerCase('es').includes(needle)) return false;
      if (equipmentFilter && exercise.equipmentId !== equipmentFilter) return false;
      if (muscleFilter && exercise.primaryMuscleGroupId !== muscleFilter) return false;
      return true;
    });
  }, [exercises, search, equipmentFilter, muscleFilter]);

  const recent = useMemo(() => {
    if (!recentIds || recentIds.length === 0) return [];
    return recentIds
      .map((id) => visible.find((exercise) => exercise.id === id))
      .filter((exercise): exercise is Exercise => exercise !== undefined);
  }, [recentIds, visible]);

  const isEmptyLibrary = exercises !== undefined && exercises.length === 0;

  return (
    <>
      <ScreenHeader
        title="Ejercicios"
        backTo="/entrenar"
        backLabel="Volver a Entrenar"
        action={
          <Link
            to="/ejercicios/nuevo"
            className="flex h-11 items-center gap-1.5 rounded-button bg-accent px-3.5 text-sub font-semibold text-white"
          >
            <Plus size={18} aria-hidden="true" />
            Nuevo
          </Link>
        }
      />

      <div className="space-y-4 px-4">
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
            label={
              muscleFilter
                ? (muscleName.get(muscleFilter) ?? 'Músculo')
                : 'Todos los músculos'
            }
            isActive={muscleFilter !== null}
            onOpen={() => setOpenFilter('muscle')}
            onClear={() => setMuscleFilter(null)}
          />
        </div>

        {isEmptyLibrary ? (
          <div className="space-y-3">
            <EmptyState
              Icon={Dumbbell}
              text="Aún no tienes ejercicios. Crea el primero para empezar a armar tus rutinas."
            />
            <button
              type="button"
              onClick={() => navigate('/ejercicios/nuevo')}
              className="w-full rounded-button bg-accent px-4 py-3.5 text-body font-semibold text-white"
            >
              Crear ejercicio
            </button>
          </div>
        ) : visible.length === 0 ? (
          <p className="rounded-card border border-border bg-surface px-4 py-8 text-center text-sub text-text-secondary">
            Ningún ejercicio coincide con la búsqueda.
          </p>
        ) : (
          <>
            {recent.length > 0 && (
              <ExerciseSection title="Recientes" exercises={recent} muscleName={muscleName} />
            )}
            <ExerciseSection
              title="Todos los ejercicios"
              exercises={visible}
              muscleName={muscleName}
            />
          </>
        )}
      </div>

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
    </>
  );
}

/** Section 7.4: an active chip is painted accent and carries an X to clear it. */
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
        isActive ? 'border-accent bg-accent-soft text-accent' : 'border-border bg-bg text-text-secondary',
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
      {options.map((option) => {
        const isSelected = option.id === selectedId;
        return (
          <li key={option.id ?? 'all'}>
            <button
              type="button"
              onClick={() => onSelect(option.id)}
              className={[
                'w-full px-4 py-3.5 text-left text-sub',
                isSelected ? 'font-semibold text-accent' : 'text-text',
              ].join(' ')}
            >
              {option.name}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ExerciseSection({
  title,
  exercises,
  muscleName,
}: {
  title: string;
  exercises: Exercise[];
  muscleName: Map<string, string>;
}) {
  return (
    <section>
      <h2 className="mb-2 text-caption font-semibold tracking-wide text-text-secondary uppercase">
        {title}
      </h2>
      <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
        {exercises.map((exercise) => (
          <ExerciseRow key={exercise.id} exercise={exercise} muscleName={muscleName} />
        ))}
      </ul>
    </section>
  );
}

function ExerciseRow({
  exercise,
  muscleName,
}: {
  exercise: Exercise;
  muscleName: Map<string, string>;
}) {
  const navigate = useNavigate();

  return (
    <li className="flex items-center gap-3 bg-bg pr-3 pl-3">
      {/*
        Section 7.7: tapping the circle opens the viewer from ANYWHERE the circle
        appears. With no images there is nothing to view, so it stays inert.
      */}
      {exercise.mediaIds.length > 0 ? (
        <button
          type="button"
          onClick={() => navigate(`/ejercicios/${exercise.id}/visor`)}
          aria-label={`Ver imágenes de ${exercise.name}`}
          className="py-2"
        >
          <MediaCircle mediaId={exercise.coverMediaId} size={44} name={exercise.name} />
        </button>
      ) : (
        <span className="py-2">
          <MediaCircle mediaId={null} size={44} name={exercise.name} />
        </span>
      )}

      <Link to={`/ejercicios/${exercise.id}`} className="min-w-0 flex-1 py-3">
        <p className="truncate text-body font-semibold text-accent">{exercise.name}</p>
        <p className="truncate text-caption text-text-secondary">
          {muscleName.get(exercise.primaryMuscleGroupId) ?? 'Sin grupo muscular'}
        </p>
      </Link>
    </li>
  );
}
