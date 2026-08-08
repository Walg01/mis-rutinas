import { useEffect, useState } from 'react';
import { db } from '../db/db';

/**
 * Object URL lifecycle — specification section 10, point 6.
 *
 * EVERY `URL.createObjectURL` in this app is created by one of these hooks, and
 * every one of them is revoked in the effect cleanup. That cleanup runs when the
 * component unmounts, which is what happens when the user leaves a screen — so
 * leaving a screen frees the memory its images were holding. It also runs when
 * the id changes, so scrolling a list or paging the viewer never leaks either.
 *
 * A blob URL is a hard reference: the browser keeps the whole image alive until
 * it is revoked, and nothing else can free it. Skipping this is what fills a
 * phone's memory after a few minutes of use, so no component should ever call
 * `URL.createObjectURL` directly.
 */

/** A blob as a URL, revoked when the blob changes or the component unmounts. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }

    const created = URL.createObjectURL(blob);
    setUrl(created);

    return () => {
      URL.revokeObjectURL(created);
      setUrl(null);
    };
  }, [blob]);

  return url;
}

/**
 * Loads one media asset's blob on demand.
 *
 * Passing `null` releases whatever was loaded before — that is how the viewer
 * keeps only the current image and its two neighbours in memory instead of all
 * five at once.
 */
function useMediaBlob(
  mediaId: string | null | undefined,
  which: 'blob' | 'posterBlob',
): Blob | null {
  const [blob, setBlob] = useState<Blob | null>(null);

  useEffect(() => {
    if (!mediaId) {
      setBlob(null);
      return;
    }

    let cancelled = false;
    void db.mediaAssets.get(mediaId).then((asset) => {
      if (!cancelled) setBlob(asset ? asset[which] : null);
    });

    return () => {
      cancelled = true;
      // Drop the reference so the blob itself can be collected, not just its URL.
      setBlob(null);
    };
  }, [mediaId, which]);

  return blob;
}

/**
 * URL of the STATIC poster frame — the only thing circles are ever allowed to
 * show (section 10, point 3). Animated GIFs stay still here by construction:
 * `posterBlob` is a re-encoded single frame, never the original file.
 */
export function useMediaPosterUrl(mediaId: string | null | undefined): string | null {
  return useObjectUrl(useMediaBlob(mediaId, 'posterBlob'));
}

/**
 * URL of the full image — the original GIF included, so it animates. Only the
 * full-screen viewer (section 7.7) may use this.
 */
export function useMediaFullUrl(mediaId: string | null | undefined): string | null {
  return useObjectUrl(useMediaBlob(mediaId, 'blob'));
}
