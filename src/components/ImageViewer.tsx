import { useEffect, useRef, useState, type TouchEvent as ReactTouchEvent } from 'react';
import { X } from 'lucide-react';
import { useExercise } from '../db/hooks';
import { useMediaFullUrl } from '../lib/media';

/**
 * Section 7.7 — Visor de imágenes a pantalla completa.
 *
 * A component rather than only a route, because 7.7 says the viewer opens from
 * ANYWHERE a circle appears, including the routine editor — and there the
 * routine only exists in memory, so navigating to another route would throw the
 * unsaved work away. `ImageViewerScreen` is the route wrapper around this.
 *
 * THIS is the only place a GIF animates: the slides render `blob`, the original
 * file. Every circle and thumbnail elsewhere renders `posterBlob` (section 10,
 * point 3).
 *
 * Only the current image and its two neighbours are held in memory; the rest are
 * passed `null` and their object URLs are revoked (section 10, point 6).
 */

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
/** How far down a drag must go to close the viewer. */
const CLOSE_DISTANCE = 110;
/** Fraction of the screen width that commits a horizontal swipe. */
const SWIPE_RATIO = 0.22;

type Mode = 'idle' | 'undecided' | 'swipe' | 'close' | 'pan' | 'pinch';

interface Gesture {
  mode: Mode;
  startX: number;
  startY: number;
  startDistance: number;
  startScale: number;
  startPanX: number;
  startPanY: number;
}

const IDLE_GESTURE: Gesture = {
  mode: 'idle',
  startX: 0,
  startY: 0,
  startDistance: 0,
  startScale: 1,
  startPanX: 0,
  startPanY: 0,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Works with both the DOM `Touch` and React's synthetic one. */
interface Point {
  clientX: number;
  clientY: number;
}

function touchDistance(a: Point, b: Point): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

interface Props {
  exerciseId: string | undefined;
  /** Which image to open on. Defaults to the cover. */
  initialIndex?: number | null;
  onClose: () => void;
}

export default function ImageViewer({ exerciseId, initialIndex = null, onClose }: Props) {
  const exercise = useExercise(exerciseId);

  const containerRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture>(IDLE_GESTURE);
  const lastTap = useRef(0);

  const [index, setIndex] = useState(0);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState({ scale: 1, x: 0, y: 0 });
  const [animate, setAnimate] = useState(true);

  const mediaIds = exercise?.mediaIds ?? [];
  const lastIndex = Math.max(0, mediaIds.length - 1);
  const exerciseKey = exercise?.id ?? null;

  // Pick the starting image once the exercise is known: the requested index when
  // it was opened from a specific thumbnail, otherwise the cover.
  useEffect(() => {
    if (!exercise) return;

    const fromCover = exercise.coverMediaId ? exercise.mediaIds.indexOf(exercise.coverMediaId) : 0;
    const start = initialIndex ?? fromCover;

    setIndex(clamp(Number.isNaN(start) ? 0 : start, 0, Math.max(0, exercise.mediaIds.length - 1)));
    // Only when the exercise changes; paging must not reset the index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseKey]);

  // A new image always starts unzoomed.
  useEffect(() => {
    setZoom({ scale: 1, x: 0, y: 0 });
    setDrag({ x: 0, y: 0 });
  }, [index]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') setIndex((current) => Math.max(0, current - 1));
      if (event.key === 'ArrowRight') setIndex((current) => Math.min(lastIndex, current + 1));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, lastIndex]);

  function panBounds(scale: number) {
    const element = containerRef.current;
    const width = element?.clientWidth ?? 0;
    const height = element?.clientHeight ?? 0;
    return { x: ((scale - 1) * width) / 2, y: ((scale - 1) * height) / 2 };
  }

  function onTouchStart(event: ReactTouchEvent) {
    setAnimate(false);

    if (event.touches.length >= 2) {
      gesture.current = {
        ...IDLE_GESTURE,
        mode: 'pinch',
        startDistance: touchDistance(event.touches[0]!, event.touches[1]!),
        startScale: zoom.scale,
        startPanX: zoom.x,
        startPanY: zoom.y,
      };
      return;
    }

    const touch = event.touches[0]!;
    gesture.current = {
      ...IDLE_GESTURE,
      // While zoomed in, a single finger pans the image instead of paging.
      mode: zoom.scale > 1 ? 'pan' : 'undecided',
      startX: touch.clientX,
      startY: touch.clientY,
      startScale: zoom.scale,
      startPanX: zoom.x,
      startPanY: zoom.y,
    };
  }

  function onTouchMove(event: ReactTouchEvent) {
    const current = gesture.current;

    if (current.mode === 'pinch' && event.touches.length >= 2) {
      const distance = touchDistance(event.touches[0]!, event.touches[1]!);
      const scale = clamp(
        (current.startScale * distance) / (current.startDistance || 1),
        1,
        MAX_SCALE,
      );
      const bounds = panBounds(scale);
      setZoom({
        scale,
        x: clamp(current.startPanX, -bounds.x, bounds.x),
        y: clamp(current.startPanY, -bounds.y, bounds.y),
      });
      return;
    }

    const touch = event.touches[0];
    if (!touch) return;
    const dx = touch.clientX - current.startX;
    const dy = touch.clientY - current.startY;

    if (current.mode === 'pan') {
      const bounds = panBounds(zoom.scale);
      setZoom((previous) => ({
        ...previous,
        x: clamp(current.startPanX + dx, -bounds.x, bounds.x),
        y: clamp(current.startPanY + dy, -bounds.y, bounds.y),
      }));
      return;
    }

    if (current.mode === 'undecided') {
      // Lock the axis once the intent is clear, so a slightly diagonal swipe
      // does not half-page and half-close.
      if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
        current.mode = Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'close';
      } else {
        return;
      }
    }

    if (current.mode === 'swipe') setDrag({ x: dx, y: 0 });
    if (current.mode === 'close') setDrag({ x: 0, y: Math.max(0, dy) });
  }

  function onTouchEnd() {
    const current = gesture.current;
    setAnimate(true);

    if (current.mode === 'swipe') {
      const width = containerRef.current?.clientWidth ?? 1;
      if (Math.abs(drag.x) > width * SWIPE_RATIO) {
        setIndex((value) => clamp(value - Math.sign(drag.x), 0, lastIndex));
      }
      setDrag({ x: 0, y: 0 });
    } else if (current.mode === 'close') {
      if (drag.y > CLOSE_DISTANCE) {
        onClose();
        return;
      }
      setDrag({ x: 0, y: 0 });
    } else if (current.mode === 'pinch') {
      // Almost back to 1x counts as 1x, otherwise the image never settles.
      if (zoom.scale < 1.05) setZoom({ scale: 1, x: 0, y: 0 });
    } else if (current.mode === 'undecided') {
      const now = Date.now();
      if (now - lastTap.current < 300) {
        // Double tap: zoom in, or back to fit if already zoomed (7.7).
        setZoom((previous) =>
          previous.scale > 1 ? { scale: 1, x: 0, y: 0 } : { scale: DOUBLE_TAP_SCALE, x: 0, y: 0 },
        );
        lastTap.current = 0;
      } else {
        lastTap.current = now;
      }
    }

    gesture.current = IDLE_GESTURE;
  }

  if (exercise === undefined) return null;

  if (exercise === null || mediaIds.length === 0) {
    return (
      <div className="layer-full z-50 flex flex-col items-center justify-center gap-4 bg-black">
        <p className="text-sub text-white/80">Este ejercicio no tiene imágenes.</p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-button border border-white/40 px-4 py-3 text-sub font-semibold text-white"
        >
          Volver
        </button>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="layer-full z-50 touch-none overflow-hidden bg-black select-none"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <div
        className="flex size-full"
        style={{
          transform: `translate3d(calc(${-index * 100}% + ${drag.x}px), ${drag.y}px, 0)`,
          transition: animate ? 'transform 220ms ease-out' : 'none',
        }}
      >
        {mediaIds.map((mediaId, slideIndex) => (
          <ViewerSlide
            key={mediaId}
            mediaId={mediaId}
            exerciseName={exercise.name}
            isNear={Math.abs(slideIndex - index) <= 1}
            zoom={slideIndex === index ? zoom : { scale: 1, x: 0, y: 0 }}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        className="absolute top-3 left-3 flex size-12 items-center justify-center rounded-full bg-black/50 text-white"
      >
        <X size={26} aria-hidden="true" />
      </button>

      {mediaIds.length > 1 && (
        <div className="bottom-safe absolute inset-x-0 flex items-center justify-center gap-3">
          {mediaIds.map((mediaId, dotIndex) => (
            <button
              key={mediaId}
              type="button"
              onClick={() => setIndex(dotIndex)}
              aria-label={`Imagen ${dotIndex + 1}`}
              aria-current={dotIndex === index}
              className="flex size-8 items-center justify-center"
            >
              <span
                className={[
                  'block size-2 rounded-full',
                  dotIndex === index ? 'bg-white' : 'bg-white/40',
                ].join(' ')}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ViewerSlide({
  mediaId,
  exerciseName,
  isNear,
  zoom,
}: {
  mediaId: string;
  exerciseName: string;
  isNear: boolean;
  zoom: { scale: number; x: number; y: number };
}) {
  // Passing null for far-away slides revokes their object URL, so a five-image
  // exercise never holds five decoded images at once (section 10, point 6).
  const url = useMediaFullUrl(isNear ? mediaId : null);

  return (
    <div className="flex size-full shrink-0 items-center justify-center overflow-hidden">
      {url && (
        <img
          src={url}
          alt={`Imagen de ${exerciseName}`}
          className="max-h-full max-w-full object-contain"
          draggable={false}
          style={{
            transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})`,
            transition: 'transform 60ms linear',
          }}
        />
      )}
    </div>
  );
}
