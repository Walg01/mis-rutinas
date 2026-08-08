import { ImageIcon } from 'lucide-react';
import { useMediaPosterUrl } from '../lib/media';

interface Props {
  /** The exercise's `coverMediaId`, or a specific image id. */
  mediaId: string | null;
  /** Diameter in px: 44 in lists and routine rows, 96 in the detail header (6). */
  size: number;
  /** Used for the alt text and the letter shown when there is no image. */
  name: string;
}

/**
 * The exercise circle from section 6.
 *
 * IT ONLY EVER RENDERS `posterBlob`. The poster is a canvas-rendered single
 * frame, so a GIF thumbnail is a still image here — section 10, point 3: the
 * circle never moves, and GIFs animate only in the full-screen viewer (7.7).
 * Reaching for the full blob to "make it nicer" would break that rule.
 *
 * The URL is created on mount and revoked on unmount by `useMediaPosterUrl`
 * (section 10, point 6), so a long list never holds more images than it shows.
 */
export default function MediaCircle({ mediaId, size, name }: Props) {
  const url = useMediaPosterUrl(mediaId);
  const initial = name.trim().charAt(0).toUpperCase();

  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-2"
      style={{ width: size, height: size }}
    >
      {url ? (
        <img
          src={url}
          alt={`Imagen de ${name}`}
          width={size}
          height={size}
          className="size-full object-cover"
          draggable={false}
        />
      ) : initial ? (
        <span
          className="font-semibold text-text-tertiary"
          style={{ fontSize: Math.round(size * 0.38) }}
          aria-hidden="true"
        >
          {initial}
        </span>
      ) : (
        <ImageIcon size={Math.round(size * 0.4)} className="text-text-tertiary" aria-hidden="true" />
      )}
    </span>
  );
}
