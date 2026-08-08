import { useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  FolderPlus,
  GripVertical,
  MoreVertical,
  Plus,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import ScreenHeader from '../components/ScreenHeader';
import EmptyState from '../components/EmptyState';
import Sheet from '../components/Sheet';
import ConfirmDialog from '../components/ConfirmDialog';
import PromptDialog from '../components/PromptDialog';
import {
  createFolder,
  deleteFolder,
  deleteRoutine,
  duplicateRoutine,
  moveRoutineToFolder,
  renameFolder,
  reorderFolders,
  reorderRoutines,
  setFolderCollapsed,
} from '../db/routines';
import {
  useActiveWorkout,
  useExercises,
  useRoutineFolders,
  useRoutineSummaries,
} from '../db/hooks';
import { discardWorkout, startEmptyWorkout, startWorkoutFromRoutine } from '../db/workouts';
import type { RoutineFolder } from '../db/schema';
import type { RoutineSummary } from '../db/hooks';

type Dialog =
  | { kind: 'busy'; start: () => void }
  | { kind: 'newFolder' }
  | { kind: 'renameFolder'; folder: RoutineFolder }
  | { kind: 'deleteFolder'; folder: RoutineFolder }
  | { kind: 'routineMenu'; summary: RoutineSummary }
  | { kind: 'moveRoutine'; summary: RoutineSummary }
  | { kind: 'deleteRoutine'; summary: RoutineSummary }
  | null;

/**
 * Section 7.2 — Entrenar.
 *
 * Routines and folders are real now. Starting a workout is phase 4, so those
 * buttons stay disabled with a note saying when they light up — a dead button
 * should read as "not built yet", not as "broken".
 */
export default function TrainScreen() {
  const navigate = useNavigate();
  const exercises = useExercises();
  const folders = useRoutineFolders();
  const summaries = useRoutineSummaries();

  const [dialog, setDialog] = useState<Dialog>(null);
  const activeWorkout = useActiveWorkout();

  /**
   * Section 9.1: only one session at a time. Starting another while one is
   * running never silently replaces it — it asks, and "Continuar el anterior"
   * is the safe default.
   */
  function guardStart(start: () => void) {
    if (activeWorkout) setDialog({ kind: 'busy', start });
    else start();
  }

  async function beginRoutine(routineId: string) {
    const workoutId = await startWorkoutFromRoutine(routineId);
    if (workoutId) navigate('/entrenamiento');
  }

  async function beginEmpty() {
    await startEmptyWorkout();
    navigate('/entrenamiento');
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  );

  if (folders === undefined || summaries === undefined) return null;

  const loose = summaries.filter((item) => item.routine.folderId === null);
  const hasAnything = folders.length > 0 || summaries.length > 0;

  function handleFolderDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const ids = folders!.map((folder) => folder.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;

    void reorderFolders(arrayMove(ids, from, to));
  }

  function handleRoutineDragEnd(event: DragEndEvent, list: RoutineSummary[]) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const ids = list.map((item) => item.routine.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;

    void reorderRoutines(arrayMove(ids, from, to));
  }

  return (
    <>
      <ScreenHeader title="Entrenar" />

      <div className="space-y-6 px-4">
        <Link
          to="/ejercicios"
          className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3.5"
        >
          <span className="flex items-center gap-3">
            <Dumbbell size={20} className="text-accent" aria-hidden="true" />
            <span className="text-body font-semibold text-text">Ejercicios</span>
          </span>
          <span className="flex items-center gap-1 text-sub text-text-secondary">
            <span className="tabular">{exercises?.length ?? 0}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </span>
        </Link>

        <button
          type="button"
          onClick={() => guardStart(() => void beginEmpty())}
          className="w-full rounded-button bg-accent px-4 py-3.5 text-body font-semibold text-white"
        >
          Iniciar entrenamiento vacío
        </button>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-caption font-semibold tracking-wide text-text-secondary uppercase">
              Rutinas
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/rutinas/nueva')}
                className="flex h-11 items-center gap-1.5 rounded-button border border-border px-3 text-caption font-semibold text-accent"
              >
                <Plus size={16} aria-hidden="true" />
                Nueva rutina
              </button>
              <button
                type="button"
                onClick={() => setDialog({ kind: 'newFolder' })}
                aria-label="Nueva carpeta"
                className="flex size-11 items-center justify-center rounded-button border border-border text-accent"
              >
                <FolderPlus size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          {!hasAnything ? (
            <EmptyState
              Icon={ClipboardList}
              text="Crea tu primera rutina y tenla lista para el gimnasio."
            />
          ) : (
            <div className="space-y-4">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleFolderDragEnd}
              >
                <SortableContext
                  items={folders.map((folder) => folder.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-3">
                    {folders.map((folder) => {
                      const inside = summaries.filter(
                        (item) => item.routine.folderId === folder.id,
                      );
                      return (
                        <SortableFolder
                          key={folder.id}
                          folder={folder}
                          count={inside.length}
                          onToggle={() => void setFolderCollapsed(folder.id, !folder.isCollapsed)}
                          onRename={() => setDialog({ kind: 'renameFolder', folder })}
                          onDelete={() => setDialog({ kind: 'deleteFolder', folder })}
                          onNewRoutine={() => navigate(`/rutinas/nueva?carpeta=${folder.id}`)}
                        >
                          {!folder.isCollapsed && (
                            <DndContext
                              sensors={sensors}
                              collisionDetection={closestCenter}
                              onDragEnd={(event) => handleRoutineDragEnd(event, inside)}
                            >
                              <SortableContext
                                items={inside.map((item) => item.routine.id)}
                                strategy={verticalListSortingStrategy}
                              >
                                <div className="space-y-2 pt-2">
                                  {inside.length === 0 ? (
                                    <p className="px-1 py-2 text-caption text-text-tertiary">
                                      Esta carpeta está vacía.
                                    </p>
                                  ) : (
                                    inside.map((item) => (
                                      <SortableRoutine
                                        key={item.routine.id}
                                        summary={item}
                                        onMenu={() =>
                                          setDialog({ kind: 'routineMenu', summary: item })
                                        }
                                        onStart={() =>
                                          guardStart(() => void beginRoutine(item.routine.id))
                                        }
                                      />
                                    ))
                                  )}
                                </div>
                              </SortableContext>
                            </DndContext>
                          )}
                        </SortableFolder>
                      );
                    })}
                  </div>
                </SortableContext>
              </DndContext>

              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={(event) => handleRoutineDragEnd(event, loose)}
              >
                <SortableContext
                  items={loose.map((item) => item.routine.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2">
                    {loose.map((item) => (
                      <SortableRoutine
                        key={item.routine.id}
                        summary={item}
                        onMenu={() => setDialog({ kind: 'routineMenu', summary: item })}
                        onStart={() => guardStart(() => void beginRoutine(item.routine.id))}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>
          )}

        </section>
      </div>

      {dialog?.kind === 'busy' && (
        <ConfirmDialog
          title="Ya tienes un entrenamiento en curso"
          message="Solo puede haber uno a la vez. Puedes volver al que tienes empezado o descartarlo y empezar este."
          confirmLabel="Continuar el anterior"
          cancelLabel="Descartarlo y empezar este"
          onConfirm={() => {
            setDialog(null);
            navigate('/entrenamiento');
          }}
          onCancel={() => {
            const start = dialog.start;
            if (activeWorkout) void discardWorkout(activeWorkout.id);
            setDialog(null);
            start();
          }}
        />
      )}

      {dialog?.kind === 'newFolder' && (
        <PromptDialog
          title="Nueva carpeta"
          label="Nombre de la carpeta"
          placeholder="Empuje / Tirón / Pierna"
          confirmLabel="Crear"
          onConfirm={(value) => {
            void createFolder(value);
            setDialog(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'renameFolder' && (
        <PromptDialog
          title="Renombrar carpeta"
          label="Nombre de la carpeta"
          initialValue={dialog.folder.name}
          onConfirm={(value) => {
            void renameFolder(dialog.folder.id, value);
            setDialog(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'deleteFolder' && (
        <ConfirmDialog
          title={`¿Borrar la carpeta «${dialog.folder.name}»?`}
          message="Las rutinas que hay dentro no se borran: salen de la carpeta y quedan sueltas."
          confirmLabel="Borrar carpeta"
          destructive
          onConfirm={() => {
            void deleteFolder(dialog.folder.id);
            setDialog(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'routineMenu' && (
        <Sheet title={dialog.summary.routine.name} onClose={() => setDialog(null)}>
          <ul className="divide-y divide-border">
            <li>
              <button
                type="button"
                onClick={() => navigate(`/rutinas/${dialog.summary.routine.id}`)}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Editar
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  void duplicateRoutine(dialog.summary.routine.id);
                  setDialog(null);
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Duplicar
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setDialog({ kind: 'moveRoutine', summary: dialog.summary })}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Mover a carpeta
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setDialog({ kind: 'deleteRoutine', summary: dialog.summary })}
                className="w-full px-4 py-3.5 text-left text-sub text-failure"
              >
                Borrar
              </button>
            </li>
          </ul>
        </Sheet>
      )}

      {dialog?.kind === 'moveRoutine' && (
        <Sheet title="Mover a carpeta" onClose={() => setDialog(null)}>
          <ul className="divide-y divide-border">
            <li>
              <button
                type="button"
                onClick={() => {
                  void moveRoutineToFolder(dialog.summary.routine.id, null);
                  setDialog(null);
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Fuera de cualquier carpeta
              </button>
            </li>
            {folders.map((folder) => (
              <li key={folder.id}>
                <button
                  type="button"
                  onClick={() => {
                    void moveRoutineToFolder(dialog.summary.routine.id, folder.id);
                    setDialog(null);
                  }}
                  className="w-full px-4 py-3.5 text-left text-sub text-text"
                >
                  {folder.name}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {dialog?.kind === 'deleteRoutine' && (
        <ConfirmDialog
          title={`¿Borrar «${dialog.summary.routine.name}»?`}
          message="Se borra la plantilla. Los entrenamientos que ya hiciste con ella se conservan en el historial."
          confirmLabel="Borrar"
          destructive
          onConfirm={() => {
            void deleteRoutine(dialog.summary.routine.id);
            setDialog(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}

function SortableFolder({
  folder,
  count,
  onToggle,
  onRename,
  onDelete,
  onNewRoutine,
  children,
}: {
  folder: RoutineFolder;
  count: number;
  onToggle: () => void;
  onRename: () => void;
  onDelete: () => void;
  onNewRoutine: () => void;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: folder.id,
  });
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className={[
        'rounded-card border bg-surface p-2',
        isDragging ? 'border-accent' : 'border-border',
      ].join(' ')}
    >
      <div className="flex items-center gap-1">
        <span
          {...attributes}
          {...listeners}
          aria-label={`Reordenar la carpeta ${folder.name}`}
          className="flex size-11 shrink-0 touch-none items-center justify-center text-text-tertiary"
        >
          <GripVertical size={18} aria-hidden="true" />
        </span>

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!folder.isCollapsed}
          className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
        >
          {folder.isCollapsed ? (
            <ChevronRight size={18} className="shrink-0 text-text-secondary" aria-hidden="true" />
          ) : (
            <ChevronDown size={18} className="shrink-0 text-text-secondary" aria-hidden="true" />
          )}
          <span className="truncate text-body font-semibold text-text">{folder.name}</span>
          <span className="tabular shrink-0 text-caption text-text-tertiary">{count}</span>
        </button>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label={`Opciones de la carpeta ${folder.name}`}
          className="flex size-11 shrink-0 items-center justify-center text-text-secondary"
        >
          <MoreVertical size={18} aria-hidden="true" />
        </button>
      </div>

      {children}

      {menuOpen && (
        <Sheet title={folder.name} onClose={() => setMenuOpen(false)}>
          <ul className="divide-y divide-border">
            <li>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNewRoutine();
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Nueva rutina aquí
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onRename();
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Renombrar
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete();
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-failure"
              >
                Borrar carpeta
              </button>
            </li>
          </ul>
        </Sheet>
      )}
    </div>
  );
}

function SortableRoutine({
  summary,
  onMenu,
  onStart,
}: {
  summary: RoutineSummary;
  onMenu: () => void;
  onStart: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: summary.routine.id,
  });

  return (
    <article
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className={[
        'rounded-card border bg-bg p-3',
        isDragging ? 'border-accent' : 'border-border',
      ].join(' ')}
    >
      <div className="flex items-start gap-1">
        <span
          {...attributes}
          {...listeners}
          aria-label={`Reordenar la rutina ${summary.routine.name}`}
          className="flex size-11 shrink-0 touch-none items-center justify-center text-text-tertiary"
        >
          <GripVertical size={18} aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1 pt-2">
          <h3 className="truncate text-body font-semibold text-text">{summary.routine.name}</h3>
          {/* Two lines of exercises, then it clips — section 7.2. */}
          <p className="line-clamp-2 text-caption text-text-secondary">
            {summary.exerciseNames.length > 0
              ? summary.exerciseNames.join(', ')
              : 'Sin ejercicios todavía'}
          </p>
        </div>

        <button
          type="button"
          onClick={onMenu}
          aria-label={`Opciones de ${summary.routine.name}`}
          className="flex size-11 shrink-0 items-center justify-center text-text-secondary"
        >
          <MoreVertical size={18} aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        onClick={onStart}
        className="mt-2 w-full rounded-button bg-accent px-4 py-2.5 text-sub font-semibold text-white"
      >
        Empezar rutina
      </button>
    </article>
  );
}
