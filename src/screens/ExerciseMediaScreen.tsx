import { useRef, useState } from 'react';
import { ImagePlus, MoreVertical } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import ScreenHeader from '../components/ScreenHeader';
import Sheet from '../components/Sheet';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  MAX_MEDIA_PER_EXERCISE,
  addMediaAssets,
  removeMediaAsset,
  reorderMedia,
  setCoverMedia,
} from '../db/exercises';
import { useExercise, useExerciseMedia } from '../db/hooks';
import { useMediaPosterUrl } from '../lib/media';
import { GIF_WARN_BYTES, ImageError, isGif, isImageFile, processImageFile } from '../lib/images';
import type { ProcessedImage } from '../lib/images';
import { formatBytes } from '../lib/format';
import type { MediaAsset } from '../db/schema';

/**
 * Section 7.8 — Gestión de imágenes de un ejercicio.
 *
 * Order is rewritten straight into `Exercise.mediaIds`, the single source of
 * truth (7.8). Thumbnails here show the poster frame, like every other
 * thumbnail in the app, so an animated GIF sits still until it is opened in the
 * viewer (section 10, point 3).
 */
export default function ExerciseMediaScreen() {
  const { exerciseId } = useParams();
  const navigate = useNavigate();
  const exercise = useExercise(exerciseId);
  const media = useExerciseMedia(exercise);

  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<{ small: File[]; bigGifs: File[] } | null>(null);

  const sensors = useSensors(
    // Desktop: a small drag before the item picks up, so clicks still work.
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    // Phone: long press to drag. A plain tap keeps opening the viewer.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  );

  if (exercise === undefined || media === undefined) return null;

  if (exercise === null) {
    return (
      <div className="px-4 pt-10">
        <p className="text-sub text-text-secondary">Ese ejercicio ya no existe.</p>
        <Link to="/ejercicios" className="mt-3 inline-block text-sub font-semibold text-accent">
          Ir a Ejercicios
        </Link>
      </div>
    );
  }

  const id = exercise.id;
  const isFull = media.length >= MAX_MEDIA_PER_EXERCISE;
  const totalBytes = media.reduce((total, asset) => total + asset.bytes, 0);

  async function processAndAdd(files: File[]) {
    if (files.length === 0) return;

    setBusy(true);
    setNotice(null);

    const processed: ProcessedImage[] = [];
    const problems: string[] = [];

    // One at a time: a phone decoding five 12-megapixel photos at once runs out
    // of memory long before it runs out of patience.
    for (const file of files) {
      try {
        processed.push(await processImageFile(file));
      } catch (error) {
        problems.push(
          error instanceof ImageError
            ? error.message
            : `No se pudo procesar «${file.name}». Prueba con otra imagen.`,
        );
      }
    }

    if (processed.length > 0) {
      const result = await addMediaAssets(id, processed);
      if (result.skipped > 0) {
        const added =
          result.added === 1 ? 'se añadió 1 imagen' : `se añadieron ${result.added} imágenes`;
        const skipped =
          result.skipped === 1 ? 'se descartó 1' : `se descartaron ${result.skipped}`;
        problems.push(
          result.added === 0
            ? `No cabe ninguna imagen más: el máximo es ${MAX_MEDIA_PER_EXERCISE}.`
            : `Solo caben ${MAX_MEDIA_PER_EXERCISE} imágenes: ${added} y ${skipped}.`,
        );
      }
    }

    setBusy(false);
    setNotice(problems.length > 0 ? problems.join(' ') : null);
  }

  function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const chosen = Array.from(fileList);
    const rejected = chosen.filter((file) => !isImageFile(file));
    const images = chosen.filter(isImageFile);

    if (images.length === 0) {
      setNotice('Ese archivo no es una imagen. Elige una foto o un GIF de tu galería.');
      return;
    }

    // Point 4: heavy GIFs get a warning before they slow the app down.
    const bigGifs = images.filter((file) => isGif(file) && file.size > GIF_WARN_BYTES);
    const small = images.filter((file) => !bigGifs.includes(file));

    if (rejected.length > 0) {
      setNotice(`Se ignoraron ${rejected.length} archivos que no son imágenes.`);
    }

    if (bigGifs.length > 0) {
      setPendingFiles({ small, bigGifs });
      return;
    }

    void processAndAdd(small);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const ids = media!.map((asset) => asset.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;

    void reorderMedia(id, arrayMove(ids, from, to));
  }

  function moveBy(mediaId: string, offset: number) {
    const ids = media!.map((asset) => asset.id);
    const from = ids.indexOf(mediaId);
    const to = from + offset;
    if (from === -1 || to < 0 || to >= ids.length) return;

    void reorderMedia(id, arrayMove(ids, from, to));
    setMenuFor(null);
  }

  const menuIndex = menuFor ? media.findIndex((asset) => asset.id === menuFor) : -1;
  const bigGifNames = pendingFiles?.bigGifs ?? [];

  return (
    <>
      <ScreenHeader title="Imágenes" backTo={`/ejercicios/${id}`} backLabel="Volver al ejercicio" />

      <div className="space-y-4 px-4">
        <p className="text-sub text-text-secondary">{exercise.name}</p>

        {media.length === 0 ? (
          <p className="rounded-card border border-border bg-surface px-4 py-8 text-center text-sub text-text-secondary">
            Aún no hay imágenes. Añade hasta {MAX_MEDIA_PER_EXERCISE} fotos o GIF de tu galería.
          </p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={media.map((asset) => asset.id)} strategy={rectSortingStrategy}>
              <ul className="grid grid-cols-3 gap-3">
                {media.map((asset, index) => (
                  <SortableThumb
                    key={asset.id}
                    asset={asset}
                    index={index}
                    exerciseName={exercise.name}
                    isCover={asset.id === exercise.coverMediaId}
                    onOpen={() => navigate(`/ejercicios/${id}/visor?i=${index}`)}
                    onMenu={() => setMenuFor(asset.id)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}

        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            handleFiles(event.target.files);
            // Reset so picking the same file twice still fires a change event.
            event.target.value = '';
          }}
        />

        <button
          type="button"
          disabled={isFull || busy}
          onClick={() => fileInput.current?.click()}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-button bg-accent px-4 py-3 text-body font-semibold text-white disabled:bg-surface-2 disabled:text-text-tertiary"
        >
          <ImagePlus size={18} aria-hidden="true" />
          {isFull ? `Máximo ${MAX_MEDIA_PER_EXERCISE} imágenes` : 'Añadir imagen'}
        </button>

        {busy && <p className="text-caption text-text-secondary">Procesando imágenes…</p>}
        {notice && <p className="text-sub font-semibold text-failure">{notice}</p>}

        <p className="text-caption text-text-tertiary">
          {media.length} de {MAX_MEDIA_PER_EXERCISE} imágenes · {formatBytes(totalBytes)}
        </p>
        <p className="text-caption text-text-tertiary">
          Mantén pulsada una imagen para arrastrarla y cambiar el orden. La portada es la que se ve
          en el círculo del ejercicio.
        </p>
      </div>

      {menuFor && menuIndex !== -1 && (
        <Sheet title={`Imagen ${menuIndex + 1}`} onClose={() => setMenuFor(null)}>
          <ul className="divide-y divide-border">
            <MenuItem
              label="Elegir como portada"
              disabled={menuFor === exercise.coverMediaId}
              onClick={() => {
                void setCoverMedia(id, menuFor);
                setMenuFor(null);
              }}
            />
            <MenuItem
              label="Mover a la izquierda"
              disabled={menuIndex === 0}
              onClick={() => moveBy(menuFor, -1)}
            />
            <MenuItem
              label="Mover a la derecha"
              disabled={menuIndex === media.length - 1}
              onClick={() => moveBy(menuFor, 1)}
            />
            <MenuItem
              label="Eliminar"
              destructive
              onClick={() => {
                setConfirmDeleteId(menuFor);
                setMenuFor(null);
              }}
            />
          </ul>
        </Sheet>
      )}

      {confirmDeleteId && (
        <ConfirmDialog
          title="¿Eliminar esta imagen?"
          message="Se borra del ejercicio y del teléfono. No se puede deshacer."
          confirmLabel="Eliminar"
          destructive
          onConfirm={() => {
            void removeMediaAsset(id, confirmDeleteId);
            setConfirmDeleteId(null);
          }}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}

      {pendingFiles && bigGifNames.length > 0 && (
        <ConfirmDialog
          title={bigGifNames.length === 1 ? 'Este GIF pesa mucho' : 'Esos GIF pesan mucho'}
          message={
            bigGifNames.length === 1
              ? `Este GIF pesa ${formatBytes(bigGifNames[0]!.size)} y puede hacer la app más lenta. ¿Añadirlo igual?`
              : `${bigGifNames.length} GIF pesan más de 8 MB y pueden hacer la app más lenta. ¿Añadirlos igual?`
          }
          confirmLabel={bigGifNames.length === 1 ? 'Añadirlo igual' : 'Añadirlos igual'}
          cancelLabel={bigGifNames.length === 1 ? 'No añadirlo' : 'No añadirlos'}
          onConfirm={() => {
            const files = [...pendingFiles.small, ...pendingFiles.bigGifs];
            setPendingFiles(null);
            void processAndAdd(files);
          }}
          onCancel={() => {
            const files = pendingFiles.small;
            setPendingFiles(null);
            void processAndAdd(files);
          }}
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

function SortableThumb({
  asset,
  index,
  exerciseName,
  isCover,
  onOpen,
  onMenu,
}: {
  asset: MediaAsset;
  index: number;
  exerciseName: string;
  isCover: boolean;
  onOpen: () => void;
  onMenu: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: asset.id,
  });
  // The poster again, never `asset.blob`: this grid must not animate either.
  const url = useMediaPosterUrl(asset.id);

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className="relative"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={onOpen}
        aria-label={`Imagen ${index + 1} de ${exerciseName}`}
        className={[
          'block aspect-square w-full touch-none overflow-hidden rounded-card border bg-surface-2',
          isCover ? 'border-accent' : 'border-border',
          isDragging ? 'opacity-70' : '',
        ].join(' ')}
      >
        {url && (
          <img src={url} alt="" className="size-full object-cover" draggable={false} />
        )}
      </button>

      <span className="tabular absolute top-1 left-1 rounded-md bg-black/60 px-1.5 text-micro font-semibold text-white">
        {index + 1}
      </span>

      {asset.isAnimated && (
        <span className="absolute bottom-1 left-1 rounded-md bg-black/60 px-1.5 text-micro font-semibold text-white">
          GIF
        </span>
      )}

      {isCover && (
        <span className="absolute right-1 bottom-1 rounded-md bg-accent px-1.5 text-micro font-semibold text-white">
          Portada
        </span>
      )}

      <button
        type="button"
        onClick={onMenu}
        aria-label={`Opciones de la imagen ${index + 1}`}
        className="absolute top-0 right-0 flex size-11 items-center justify-center text-white drop-shadow"
      >
        <MoreVertical size={18} aria-hidden="true" />
      </button>
    </li>
  );
}
