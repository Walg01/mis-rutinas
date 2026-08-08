import { Suspense, lazy, useState } from 'react';
import { ArchiveRestore, ChevronLeft, Images, Pencil } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import ScreenHeader from './ScreenHeader';
import MediaCircle from './MediaCircle';
import ImageViewer from './ImageViewer';
/** Same reason as the Progreso route: the charts arrive when they are needed. */
const ExerciseProgress = lazy(() => import('./ExerciseProgress'));
import { restoreExercise } from '../db/exercises';
import { useEquipment, useExercise, useMuscleGroups } from '../db/hooks';
import { exerciseTypeLabel, formatLadderPreview } from '../lib/exerciseTypes';

interface Props {
  exerciseId: string | undefined;
  /**
   * When provided, the detail renders as a layer on top of whatever opened it
   * instead of as a screen. This is how the exercise picker shows a card from
   * inside the routine editor: navigating to the detail route would unmount the
   * editor and throw away the routine being built.
   *
   * In this mode the actions that would navigate away — Editar and Gestionar
   * imágenes — are left out for the same reason.
   */
  onClose?: () => void;
}

/**
 * Section 7.6 — Detalle del ejercicio.
 *
 * The progress chart and the personal records belong to phase 5; the note at the
 * bottom says so instead of showing an empty chart.
 */
export default function ExerciseDetail({ exerciseId, onClose }: Props) {
  const navigate = useNavigate();
  const exercise = useExercise(exerciseId);
  const muscleGroups = useMuscleGroups();
  const equipment = useEquipment();
  const [viewerOpen, setViewerOpen] = useState(false);

  const isOverlay = onClose !== undefined;

  if (exercise === undefined) return null;

  if (exercise === null) {
    return (
      <Frame isOverlay={isOverlay} onClose={onClose}>
        <div className="px-4 pt-10">
          <p className="text-sub text-text-secondary">Ese ejercicio ya no existe.</p>
          {!isOverlay && (
            <Link to="/ejercicios" className="mt-3 inline-block text-sub font-semibold text-accent">
              Ir a Ejercicios
            </Link>
          )}
        </div>
      </Frame>
    );
  }

  const names = new Map((muscleGroups ?? []).map((group) => [group.id, group.name]));
  const primaryMuscle = names.get(exercise.primaryMuscleGroupId) ?? '—';
  const otherMuscles = exercise.otherMuscleGroupIds
    .map((id) => names.get(id))
    .filter((name): name is string => name !== undefined);
  const equipmentName = exercise.equipmentId
    ? ((equipment ?? []).find((item) => item.id === exercise.equipmentId)?.name ?? '—')
    : 'Sin equipamiento';

  const hasImages = exercise.mediaIds.length > 0;

  return (
    <Frame isOverlay={isOverlay} onClose={onClose} title={exercise.name}>
      {!isOverlay && (
        <ScreenHeader
          title={exercise.name}
          backTo="/ejercicios"
          backLabel="Volver a Ejercicios"
          action={
            <Link
              to={`/ejercicios/${exercise.id}/editar`}
              aria-label="Editar ejercicio"
              className="flex h-11 items-center gap-1.5 rounded-button border border-border px-3 text-sub font-semibold text-accent"
            >
              <Pencil size={16} aria-hidden="true" />
              Editar
            </Link>
          }
        />
      )}

      <div className="space-y-6 px-4 pb-6">
        {exercise.isArchived && (
          <div className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-3 py-3">
            <p className="text-caption text-text-secondary">
              Este ejercicio está archivado: no aparece en la biblioteca.
            </p>
            <button
              type="button"
              onClick={() => void restoreExercise(exercise.id)}
              className="flex shrink-0 items-center gap-1.5 text-sub font-semibold text-accent"
            >
              <ArchiveRestore size={16} aria-hidden="true" />
              Restaurar
            </button>
          </div>
        )}

        <div className="flex items-center gap-4">
          {/* Section 7.7: the cover circle opens the full-screen viewer. */}
          {hasImages ? (
            <button
              type="button"
              onClick={() =>
                isOverlay ? setViewerOpen(true) : navigate(`/ejercicios/${exercise.id}/visor`)
              }
              aria-label={`Ver imágenes de ${exercise.name}`}
            >
              <MediaCircle mediaId={exercise.coverMediaId} size={96} name={exercise.name} />
            </button>
          ) : (
            <MediaCircle mediaId={null} size={96} name={exercise.name} />
          )}

          <div className="min-w-0">
            {isOverlay ? (
              <p className="text-caption text-text-tertiary">
                {hasImages
                  ? `${exercise.mediaIds.length} de 5 imágenes · toca la foto para verlas`
                  : 'Sin imágenes todavía'}
              </p>
            ) : (
              <>
                <Link
                  to={`/ejercicios/${exercise.id}/imagenes`}
                  className="flex items-center gap-2 text-sub font-semibold text-accent"
                >
                  <Images size={18} aria-hidden="true" />
                  Gestionar imágenes
                </Link>
                <p className="mt-1 text-caption text-text-tertiary">
                  {hasImages ? `${exercise.mediaIds.length} de 5 imágenes` : 'Sin imágenes todavía'}
                </p>
              </>
            )}
          </div>
        </div>

        <dl className="divide-y divide-border overflow-hidden rounded-card border border-border">
          <DataRow label="Grupo muscular" value={primaryMuscle} />
          {otherMuscles.length > 0 && (
            <DataRow label="Otros músculos" value={otherMuscles.join(' · ')} />
          )}
          <DataRow label="Equipamiento" value={equipmentName} />
          <DataRow label="Tipo" value={exerciseTypeLabel(exercise.type)} />
          {exercise.ladderConfig && (
            <DataRow label="Secuencia" value={formatLadderPreview(exercise.ladderConfig)} />
          )}
          {exercise.allowsPartials && <DataRow label="Parciales" value="Sí" />}
          {exercise.isUnilateral && <DataRow label="Unilateral" value="Sí, se registra por lado" />}
        </dl>

        {exercise.notes.trim() !== '' && (
          <section>
            <h2 className="mb-2 text-caption font-semibold tracking-wide text-text-secondary uppercase">
              Notas técnicas
            </h2>
            <p className="rounded-card border border-border bg-surface px-3 py-3 text-sub whitespace-pre-wrap text-text">
              {exercise.notes}
            </p>
          </section>
        )}

        <Suspense
          fallback={<p className="text-caption text-text-tertiary">Cargando las gráficas…</p>}
        >
          <ExerciseProgress exercise={exercise} />
        </Suspense>
      </div>

      {viewerOpen && (
        <ImageViewer exerciseId={exercise.id} onClose={() => setViewerOpen(false)} />
      )}
    </Frame>
  );
}

/** As a screen it is just the page; as a layer it gets its own header and scroll. */
function Frame({
  isOverlay,
  onClose,
  title,
  children,
}: {
  isOverlay: boolean;
  onClose?: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  if (!isOverlay) return <>{children}</>;

  return (
    <div className="layer-full z-40 flex flex-col bg-bg">
      <header className="flex items-center gap-1 border-b border-border px-2 py-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Volver"
          className="flex size-11 shrink-0 items-center justify-center rounded-button text-accent active:bg-surface-2"
        >
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <h2 className="truncate text-body font-semibold text-text">{title ?? 'Ejercicio'}</h2>
      </header>
      <div className="pb-safe flex-1 overflow-y-auto overscroll-contain pt-4">{children}</div>
    </div>
  );
}

function DataRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 bg-surface px-4 py-3">
      <dt className="shrink-0 text-caption text-text-secondary">{label}</dt>
      <dd className="text-right text-sub text-text">{value}</dd>
    </div>
  );
}
