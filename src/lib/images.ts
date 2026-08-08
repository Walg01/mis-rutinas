/**
 * Image processing — specification section 10.
 *
 * The whole pipeline for a picture picked from the phone gallery lives here:
 * validate, resize, encode, and build the static poster frame.
 *
 * The rule that drives the design: THE CIRCLE MUST NEVER ANIMATE (section 10,
 * point 3). `posterBlob` is therefore always a canvas render — a single frame
 * re-encoded to WebP — even when the source is an animated GIF. There is no code
 * path here that lets an original GIF end up as a poster, because a GIF poster
 * would animate in every 44px circle of the app and that is exactly what the
 * specification forbids.
 */

/** Longest side of the stored image, in pixels (point 2). */
export const MAX_LONG_SIDE = 1280;
/** The poster is a centred square this many pixels per side (point 3). */
export const POSTER_SIZE = 256;
const WEBP_QUALITY = 0.82;
const JPEG_QUALITY = 0.85;
/** Above this size a GIF gets a confirmation prompt (point 4). */
export const GIF_WARN_BYTES = 8 * 1024 * 1024;

export interface ProcessedImage {
  /** The image as stored: re-encoded, or the untouched original for GIFs. */
  blob: Blob;
  /** Static 256x256 frame for the circle. Never animated. */
  posterBlob: Blob;
  mimeType: string;
  isAnimated: boolean;
  width: number;
  height: number;
  bytes: number;
}

/** An error whose message is already written for the user, in Spanish. */
export class ImageError extends Error {}

export function isGif(file: File): boolean {
  return file.type === 'image/gif';
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/');
}

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  /** Frees the bitmap or the object URL. Always called, even on failure. */
  release(): void;
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new ImageError('No se pudo leer la imagen. Prueba con otra foto.'));
    image.src = url;
  });
}

/**
 * Decodes the FIRST frame of the file.
 *
 * `createImageBitmap` on a GIF yields its default image, i.e. the first frame,
 * which is precisely what the poster needs. The `<img>` fallback covers the
 * browsers that refuse a format there; drawing it right after `load` also gives
 * the first frame, before the animation has advanced.
 */
async function decodeFirstFrame(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Some Android builds refuse certain formats here. Fall through to <img>,
      // which can display anything the browser itself can render.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await loadImageElement(url);
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * WebP at 0.82, JPEG at 0.85 when the browser cannot encode WebP.
 *
 * `toBlob` does not fail on an unknown type: it quietly returns PNG. So the
 * result type is checked rather than trusted.
 */
async function exportCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  const webp = await toBlob(canvas, 'image/webp', WEBP_QUALITY);
  if (webp && webp.type === 'image/webp') return webp;

  const jpeg = await toBlob(canvas, 'image/jpeg', JPEG_QUALITY);
  if (jpeg) return jpeg;

  throw new ImageError('El navegador no pudo procesar esta imagen. Prueba con otra.');
}

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new ImageError('El navegador no pudo procesar esta imagen. Prueba con otra.');
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  // Transparent PNGs would go black through the JPEG fallback; white matches the
  // app background instead.
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, height);

  return [canvas, context];
}

/** The static square frame shown in every circle (point 3). */
async function renderPoster(decoded: Decoded): Promise<Blob> {
  const [canvas, context] = createCanvas(POSTER_SIZE, POSTER_SIZE);

  // Centre crop, the canvas equivalent of `object-fit: cover`.
  const side = Math.min(decoded.width, decoded.height);
  const sourceX = (decoded.width - side) / 2;
  const sourceY = (decoded.height - side) / 2;
  context.drawImage(decoded.source, sourceX, sourceY, side, side, 0, 0, POSTER_SIZE, POSTER_SIZE);

  return exportCanvas(canvas);
}

/** Downscale to 1280px on the long side and re-encode (point 2). */
async function renderResized(
  decoded: Decoded,
): Promise<{ blob: Blob; width: number; height: number }> {
  const scale = Math.min(1, MAX_LONG_SIDE / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));

  const [canvas, context] = createCanvas(width, height);
  context.drawImage(decoded.source, 0, 0, width, height);

  return { blob: await exportCanvas(canvas), width, height };
}

/**
 * Turns a file picked from the gallery into the two blobs the database stores.
 * Throws `ImageError` with a message that can be shown to the user as-is.
 */
export async function processImageFile(file: File): Promise<ProcessedImage> {
  if (!isImageFile(file)) {
    throw new ImageError(
      `«${file.name}» no es una imagen. Elige una foto o un GIF de tu galería.`,
    );
  }

  const decoded = await decodeFirstFrame(file);
  try {
    if (decoded.width === 0 || decoded.height === 0) {
      throw new ImageError('Esa imagen está vacía o dañada. Prueba con otra.');
    }

    const posterBlob = await renderPoster(decoded);

    if (isGif(file)) {
      // Point 4: GIFs are stored untouched. Running one through a canvas would
      // flatten it to a single frame and destroy the animation the viewer needs.
      return {
        blob: file,
        posterBlob,
        mimeType: 'image/gif',
        isAnimated: true,
        width: decoded.width,
        height: decoded.height,
        bytes: file.size,
      };
    }

    const resized = await renderResized(decoded);
    return {
      blob: resized.blob,
      posterBlob,
      mimeType: resized.blob.type,
      isAnimated: false,
      width: resized.width,
      height: resized.height,
      bytes: resized.blob.size,
    };
  } finally {
    decoded.release();
  }
}
