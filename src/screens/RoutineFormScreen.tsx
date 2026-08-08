import { useEffect, useRef, useState } from 'react';
import { GripVertical, MoreVertical, Plus } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import FormHeader from '../components/FormHeader';
import MediaCircle from '../components/MediaCircle';
import Sheet from '../components/Sheet';
import ConfirmDialog from '../components/ConfirmDialog';
import RestPicker from '../components/RestPicker';
import SetTable from '../components/SetTable';
import ExercisePicker from '../components/ExercisePicker';
import ImageViewer from '../components/ImageViewer';
import { loadRoutineDraft, saveRoutine } from '../db/routines';
import { setExerciseWeightUnit } from '../db/exercises';
import { useExerciseMap, useSettings } from '../db/hooks';
import { newId } from '../lib/id';
import { effectiveUnit, initialSetsFor } from '../lib/sets';
import { formatMmSs } from '../lib/format';
import {
  fromBlocks,
  nextSupersetColorIndex,
  nextSupersetLabel,
  normalizeOrder,
  pruneGroups,
  supersetStripeClass,
  supersetTextClass,
  toBlocks,
  type Block,
} from '../lib/supersets';
import type { Exercise, RoutineExercise, RoutineSet, SupersetGroup } from '../db/schema';

const LONG_PRESS_MS = 500;

type PickerMode = { kind: 'add' } | { kind: 'replace'; routineExerciseId: string } | null;

/**
 * Section 7.3 — Crear / editar rutina.
 *
 * The `key` is what makes going from one routine to another — or to a brand new
 * one — start from a clean slate. Without it React keeps the same component
 * instance across the route change and the previous routine's exercises would
 * bleed into the next one.
 */
export default function RoutineFormScreen() {
  const { routineId } = useParams();
  return <RoutineForm key={routineId ?? 'nueva'} routineId={routineId} />;
}

/**
 * The whole routine is edited in memory and written in one transaction when the
 * user taps Guardar, which is what the Cancelar / Guardar header promises.
 */
function RoutineForm({ routineId }: { routineId: string | undefined }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isEditing = routineId !== undefined;

  const settings = useSettings();
  const exerciseMap = useExerciseMap();

  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [folderId, setFolderId] = useState<string | null>(searchParams.get('carpeta'));
  /**
   * Exercises and superset groups live in ONE state atom because every edit
   * touches both: dropping an exercise can dissolve a group, and pruning a group
   * rewrites its exercises. Keeping them apart would let a render see half of a
   * change.
   */
  const [plan, setPlan] = useState<{ exercises: RoutineExercise[]; groups: SupersetGroup[] }>({
    exercises: [],
    groups: [],
  });
  const [loaded, setLoaded] = useState(!isEditing);
  const [dirty, setDirty] = useState(false);

  const { exercises, groups } = plan;

  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<PickerMode>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [supersetFor, setSupersetFor] = useState<string | null>(null);
  const [restFor, setRestFor] = useState<string | null>(null);
  const [viewerFor, setViewerFor] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    if (!isEditing || !routineId || loaded) return;

    let cancelled = false;
    void loadRoutineDraft(routineId).then((draft) => {
      if (cancelled || !draft) return;
      setName(draft.name);
      setNotes(draft.notes);
      setFolderId(draft.folderId);
      setPlan({ exercises: draft.exercises, groups: draft.groups });
      setLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, [isEditing, routineId, loaded]);

  /**
   * Every edit goes through here as a recipe over the CURRENT state, never over
   * a snapshot captured at render time: two taps inside the same frame must both
   * land. Order is normalised and empty groups pruned on every change, so
   * supersets can never end up scattered or half-empty (8.8).
   */
  function update(
    recipe: (current: { exercises: RoutineExercise[]; groups: SupersetGroup[] }) => {
      exercises: RoutineExercise[];
      groups: SupersetGroup[];
    },
  ) {
    setPlan((current) => {
      const next = recipe(current);
      return pruneGroups(normalizeOrder(next.exercises), next.groups);
    });
    setDirty(true);
  }

  function patchExercise(id: string, recipe: (item: RoutineExercise) => RoutineExercise) {
    update((current) => ({
      ...current,
      exercises: current.exercises.map((item) => (item.id === id ? recipe(item) : item)),
    }));
  }

  function addExercises(chosen: Exercise[], asSuperset: boolean) {
    update((current) => {
      const groupId = asSuperset && chosen.length >= 2 ? newId() : null;
      const groups = groupId
        ? [
            ...current.groups,
            {
              id: groupId,
              routineId: routineId ?? '',
              label: nextSupersetLabel(current.groups),
              colorIndex: nextSupersetColorIndex(current.groups),
            },
          ]
        : current.groups;

      const added: RoutineExercise[] = chosen.map((exercise, index) => ({
        id: newId(),
        routineId: routineId ?? '',
        exerciseId: exercise.id,
        order: current.exercises.length + index,
        notes: '',
        restSeconds: settings?.defaultRestSeconds ?? 90,
        supersetGroupId: groupId,
        targetSets: initialSetsFor(exercise),
      }));

      return { exercises: [...current.exercises, ...added], groups };
    });
    setPicker(null);
  }

  function replaceExercise(routineExerciseId: string, chosen: Exercise) {
    // Keep the sets: the user is swapping the movement, not starting over.
    patchExercise(routineExerciseId, (item) => ({ ...item, exerciseId: chosen.id }));
    setPicker(null);
  }

  function addToSuperset(routineExerciseId: string, groupId: string | null) {
    update((current) => {
      if (groupId !== null) {
        return {
          ...current,
          exercises: current.exercises.map((item) =>
            item.id === routineExerciseId ? { ...item, supersetGroupId: groupId } : item,
          ),
        };
      }

      const created: SupersetGroup = {
        id: newId(),
        routineId: routineId ?? '',
        label: nextSupersetLabel(current.groups),
        colorIndex: nextSupersetColorIndex(current.groups),
      };
      return {
        exercises: current.exercises.map((item) =>
          item.id === routineExerciseId ? { ...item, supersetGroupId: created.id } : item,
        ),
        groups: [...current.groups, created],
      };
    });
    setSupersetFor(null);
    setMenuFor(null);
  }

  async function toggleUnit(exercise: Exercise) {
    const current = effectiveUnit(exercise, settings?.unit ?? 'kg');
    // Permanent for the exercise, wherever it was tapped (decision Ñ.1, 8.9).
    await setExerciseWeightUnit(exercise.id, current === 'kg' ? 'lb' : 'kg');
  }

  async function handleSave() {
    const trimmed = name.trim();
    if (trimmed === '') {
      setError('Ponle un nombre a la rutina.');
      return;
    }
    if (exercises.length === 0) {
      setError('Añade al menos un ejercicio antes de guardar.');
      return;
    }

    await saveRoutine(routineId ?? null, {
      name: trimmed,
      notes: notes.trim(),
      folderId,
      exercises,
      groups,
    });
    navigate('/entrenar', { replace: true });
  }

  function handleCancel() {
    if (dirty) setConfirmCancel(true);
    else navigate(-1);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setIsReordering(false);
    if (!over || active.id === over.id) return;

    update((current) => {
      const blocks = toBlocks(current.exercises);
      const from = blocks.findIndex((block) => block.id === active.id);
      const to = blocks.findIndex((block) => block.id === over.id);
      if (from === -1 || to === -1) return current;

      // Blocks, not exercises: a superset moves as one piece (8.8).
      return { ...current, exercises: fromBlocks(arrayMove(blocks, from, to)) };
    });
  }

  if (!loaded || settings === undefined || exerciseMap === undefined) return null;

  const blocks = toBlocks(exercises);
  const menuTarget = exercises.find((item) => item.id === menuFor) ?? null;
  const restTarget = exercises.find((item) => item.id === restFor) ?? null;

  return (
    <>
      <FormHeader
        title={isEditing ? 'Editar rutina' : 'Nueva rutina'}
        onCancel={handleCancel}
        onSave={() => void handleSave()}
      />

      <div className="space-y-4 px-4 pt-4">
        <input
          type="text"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setDirty(true);
          }}
          placeholder="Nombre de la rutina"
          aria-label="Nombre de la rutina"
          className="h-12 w-full rounded-field border border-border bg-surface px-3 text-title font-semibold text-text outline-none placeholder:font-normal placeholder:text-text-tertiary focus:border-accent"
        />

        <textarea
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
            setDirty(true);
          }}
          rows={2}
          placeholder="Notas de la rutina"
          aria-label="Notas de la rutina"
          className="w-full rounded-field border border-border bg-surface px-3 py-2 text-sub text-text outline-none placeholder:text-text-tertiary focus:border-accent"
        />

        {isReordering ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-card border border-accent bg-accent-soft px-3 py-2">
              <p className="text-caption text-accent">
                Arrastra para cambiar el orden. Las superseries se mueven juntas.
              </p>
              <button
                type="button"
                onClick={() => setIsReordering(false)}
                className="min-h-11 shrink-0 px-2 text-sub font-semibold text-accent"
              >
                Listo
              </button>
            </div>

            <ReorderList
              blocks={blocks}
              groups={groups}
              exerciseMap={exerciseMap}
              onDragEnd={handleDragEnd}
            />
          </div>
        ) : (
          <div className="space-y-4">
            {blocks.map((block) => (
              <div key={block.id} className="space-y-3">
                {block.items.map((item) => {
                  const exercise = exerciseMap.get(item.exerciseId);
                  const group = groups.find((candidate) => candidate.id === item.supersetGroupId);

                  return (
                    <ExerciseCard
                      key={item.id}
                      item={item}
                      exercise={exercise}
                      group={group ?? null}
                      unit={effectiveUnit(exercise, settings.unit)}
                      onLongPress={() => setIsReordering(true)}
                      onMenu={() => setMenuFor(item.id)}
                      onOpenViewer={() => exercise && setViewerFor(exercise.id)}
                      onRest={() => setRestFor(item.id)}
                      onNotes={(value) =>
                        patchExercise(item.id, (current) => ({ ...current, notes: value }))
                      }
                      onSets={(recipe) =>
                        patchExercise(item.id, (current) => ({
                          ...current,
                          targetSets: recipe(current.targetSets),
                        }))
                      }
                      onToggleUnit={() => exercise && void toggleUnit(exercise)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {error && <p className="text-sub font-semibold text-failure">{error}</p>}

        <button
          type="button"
          onClick={() => setPicker({ kind: 'add' })}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-button bg-accent px-4 py-3 text-body font-semibold text-white"
        >
          <Plus size={18} aria-hidden="true" />
          Añadir ejercicio
        </button>

        {exercises.length > 0 && !isReordering && (
          <p className="text-caption text-text-tertiary">
            Mantén pulsado un ejercicio para reordenarlos.
          </p>
        )}
      </div>

      {picker && (
        <ExercisePicker
          onCancel={() => setPicker(null)}
          onAdd={(chosen, asSuperset) => {
            if (picker.kind === 'replace') {
              const first = chosen[0];
              if (first) replaceExercise(picker.routineExerciseId, first);
              return;
            }
            addExercises(chosen, asSuperset);
          }}
        />
      )}

      {viewerFor && <ImageViewer exerciseId={viewerFor} onClose={() => setViewerFor(null)} />}

      {restTarget && (
        <RestPicker
          value={restTarget.restSeconds}
          onChange={(seconds) =>
            patchExercise(restTarget.id, (current) => ({ ...current, restSeconds: seconds }))
          }
          onClose={() => setRestFor(null)}
        />
      )}

      {menuTarget && (
        <Sheet
          title={exerciseMap.get(menuTarget.exerciseId)?.name ?? 'Ejercicio'}
          onClose={() => setMenuFor(null)}
        >
          <ul className="divide-y divide-border">
            <MenuItem
              label="Añadir a superserie"
              onClick={() => {
                setSupersetFor(menuTarget.id);
                setMenuFor(null);
              }}
            />
            <MenuItem
              label="Quitar de superserie"
              disabled={menuTarget.supersetGroupId === null}
              onClick={() => {
                patchExercise(menuTarget.id, (current) => ({ ...current, supersetGroupId: null }));
                setMenuFor(null);
              }}
            />
            <MenuItem
              label="Cambiar descanso"
              onClick={() => {
                setRestFor(menuTarget.id);
                setMenuFor(null);
              }}
            />
            <MenuItem
              label="Notas"
              onClick={() => {
                const field = document.getElementById(`nota-${menuTarget.id}`);
                setMenuFor(null);
                field?.focus();
              }}
            />
            <MenuItem
              label="Reemplazar ejercicio"
              onClick={() => {
                setPicker({ kind: 'replace', routineExerciseId: menuTarget.id });
                setMenuFor(null);
              }}
            />
            <MenuItem
              label="Quitar de la rutina"
              destructive
              onClick={() => {
                update((current) => ({
                  ...current,
                  exercises: current.exercises.filter((item) => item.id !== menuTarget.id),
                }));
                setMenuFor(null);
              }}
            />
          </ul>
        </Sheet>
      )}

      {supersetFor && (
        <Sheet title="Añadir a superserie" onClose={() => setSupersetFor(null)}>
          <ul className="divide-y divide-border">
            <MenuItem label="Nueva superserie" onClick={() => addToSuperset(supersetFor, null)} />
            {groups.map((group) => (
              <MenuItem
                key={group.id}
                label={`Superserie ${group.label}`}
                onClick={() => addToSuperset(supersetFor, group.id)}
              />
            ))}
          </ul>
        </Sheet>
      )}

      {confirmCancel && (
        <ConfirmDialog
          title="¿Descartar los cambios?"
          message="Lo que has escrito en esta rutina se perderá."
          confirmLabel="Descartar"
          cancelLabel="Seguir editando"
          destructive
          onConfirm={() => navigate(-1)}
          onCancel={() => setConfirmCancel(false)}
        />
      )}
    </>
  );
}

function MenuItem({
  label,
  onClick,
  disabled = false,
  destructive = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={[
          'w-full px-4 py-3.5 text-left text-sub disabled:text-text-tertiary',
          destructive ? 'text-failure' : 'text-text',
        ].join(' ')}
      >
        {label}
      </button>
    </li>
  );
}

/**
 * One exercise inside the routine: stripe, circle, name, menu, note, rest and
 * the set table (7.3).
 */
function ExerciseCard({
  item,
  exercise,
  group,
  unit,
  onLongPress,
  onMenu,
  onOpenViewer,
  onRest,
  onNotes,
  onSets,
  onToggleUnit,
}: {
  item: RoutineExercise;
  exercise: Exercise | undefined;
  group: SupersetGroup | null;
  unit: 'kg' | 'lb';
  onLongPress: () => void;
  onMenu: () => void;
  onOpenViewer: () => void;
  onRest: () => void;
  onNotes: (value: string) => void;
  onSets: (recipe: (sets: RoutineSet[]) => RoutineSet[]) => void;
  onToggleUnit: () => void;
}) {
  const timer = useRef<number | null>(null);

  function start() {
    timer.current = window.setTimeout(onLongPress, LONG_PRESS_MS);
  }

  function cancel() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }

  useEffect(() => cancel, []);

  if (!exercise) {
    return (
      <div className="rounded-card border border-border bg-surface px-3 py-3">
        <p className="text-sub text-text-secondary">
          Este ejercicio ya no existe. Quítalo de la rutina desde el menú.
        </p>
      </div>
    );
  }

  return (
    <section className="flex gap-2">
      {group && (
        <span
          className={['w-1 shrink-0 rounded-full', supersetStripeClass(group.colorIndex)].join(' ')}
          aria-hidden="true"
        />
      )}

      <div className="min-w-0 flex-1 space-y-3">
        <header
          className="flex items-center gap-3"
          onPointerDown={start}
          onPointerUp={cancel}
          onPointerLeave={cancel}
          onPointerCancel={cancel}
        >
          <button type="button" onClick={onOpenViewer} aria-label={`Ver imágenes de ${exercise.name}`}>
            <MediaCircle mediaId={exercise.coverMediaId} size={44} name={exercise.name} />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold text-accent">{exercise.name}</p>
            {group && (
              <p className={['text-caption font-semibold', supersetTextClass(group.colorIndex)].join(' ')}>
                Superserie {group.label}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onMenu}
            aria-label={`Opciones de ${exercise.name}`}
            className="flex size-11 items-center justify-center rounded-button text-text-secondary active:bg-surface-2"
          >
            <MoreVertical size={20} aria-hidden="true" />
          </button>
        </header>

        <input
          id={`nota-${item.id}`}
          type="text"
          value={item.notes}
          onChange={(event) => onNotes(event.target.value)}
          placeholder="Nota para este ejercicio"
          aria-label={`Nota de ${exercise.name}`}
          className="h-11 w-full rounded-field border border-border bg-surface px-3 text-sub text-text outline-none placeholder:text-text-tertiary focus:border-accent"
        />

        <button
          type="button"
          onClick={onRest}
          className="tabular flex min-h-11 w-full items-center justify-between rounded-field bg-surface px-3 text-sub text-accent"
        >
          <span className="text-text-secondary">Descanso</span>
          <span className="font-semibold">
            {item.restSeconds === null ? 'DESACTIVADO' : formatMmSs(item.restSeconds)}
          </span>
        </button>

        <SetTable
          exercise={exercise}
          sets={item.targetSets}
          unit={unit}
          onToggleUnit={onToggleUnit}
          onChange={onSets}
        />
      </div>
    </section>
  );
}

/**
 * Reorder mode — specification 7.3: on a long press every exercise collapses to
 * a compact row so the whole order fits on screen at once.
 */
function ReorderList({
  blocks,
  groups,
  exerciseMap,
  onDragEnd,
}: {
  blocks: Block[];
  groups: SupersetGroup[];
  exerciseMap: Map<string, Exercise>;
  onDragEnd: (event: DragEndEvent) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    // Already in reorder mode, so dragging starts immediately.
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 8 } }),
  );

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
        <ul className="space-y-2">
          {blocks.map((block) => (
            <CompactBlock
              key={block.id}
              block={block}
              groups={groups}
              exerciseMap={exerciseMap}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function CompactBlock({
  block,
  groups,
  exerciseMap,
}: {
  block: Block;
  groups: SupersetGroup[];
  exerciseMap: Map<string, Exercise>;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });
  const group = groups.find((candidate) => candidate.id === block.supersetGroupId) ?? null;

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className={[
        'flex touch-none items-stretch gap-2 rounded-card border bg-bg',
        isDragging ? 'border-accent opacity-90' : 'border-border',
      ].join(' ')}
      {...attributes}
      {...listeners}
    >
      {group && (
        <span
          className={['my-2 w-1 shrink-0 rounded-full', supersetStripeClass(group.colorIndex)].join(' ')}
          aria-hidden="true"
        />
      )}

      <div className="min-w-0 flex-1 divide-y divide-border">
        {block.items.map((item) => {
          const exercise = exerciseMap.get(item.exerciseId);
          return (
            <div key={item.id} className="flex items-center gap-3 px-2 py-2">
              <MediaCircle
                mediaId={exercise?.coverMediaId ?? null}
                size={44}
                name={exercise?.name ?? '?'}
              />
              <p className="min-w-0 flex-1 truncate text-sub font-semibold text-text">
                {exercise?.name ?? 'Ejercicio borrado'}
              </p>
            </div>
          );
        })}
      </div>

      <span className="flex w-11 items-center justify-center text-text-tertiary" aria-hidden="true">
        <GripVertical size={20} />
      </span>
    </li>
  );
}
