import JSZip from 'jszip';
import { db, SETTINGS_ID } from '../db/db';
import type { MediaAsset } from '../db/schema';

/**
 * Backup — specification 11.
 *
 * This is the only safety net that exists. There is no cloud: lose the phone
 * without a backup and everything is gone.
 *
 * The zip holds `datos.json` with every table except the image bytes, plus an
 * `imagenes/` folder with the files themselves. Blobs stay out of the JSON on
 * purpose: base64 inflates them by a third and makes the file slow to write and
 * slower to read.
 */

/** Bumped only if the shape of `datos.json` ever changes incompatibly. */
const FORMAT_VERSION = 1;

const TABLES = [
  'muscleGroups',
  'equipment',
  'exercises',
  'routineFolders',
  'routines',
  'routineExercises',
  'supersetGroups',
  'workouts',
  'workoutExercises',
  'workoutSets',
  'personalRecords',
  'settings',
] as const;

interface BackupJson {
  formatVersion: number;
  exportedAt: number;
  tables: Record<string, unknown[]>;
  /** id -> file names inside the zip, so the blobs can be put back together. */
  media: {
    id: string;
    exerciseId: string;
    mimeType: string;
    isAnimated: boolean;
    width: number;
    height: number;
    bytes: number;
    order: number;
    createdAt: number;
    blobFile: string;
    posterFile: string;
  }[];
}

function fileExtension(mimeType: string): string {
  if (mimeType === 'image/gif') return 'gif';
  if (mimeType === 'image/jpeg') return 'jpg';
  if (mimeType === 'image/png') return 'png';
  return 'webp';
}

/** `rutinas-backup-2026-08-07.zip` (11). */
export function backupFileName(at: number = Date.now()): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `rutinas-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`;
}

/** Builds the zip in memory. */
export async function buildBackup(): Promise<Blob> {
  const zip = new JSZip();
  const tables: Record<string, unknown[]> = {};

  for (const name of TABLES) {
    tables[name] = await db.table(name).toArray();
  }

  const assets = (await db.mediaAssets.toArray()) as MediaAsset[];
  const images = zip.folder('imagenes');
  const media: BackupJson['media'] = [];

  for (const asset of assets) {
    const extension = fileExtension(asset.mimeType);
    const blobFile = `${asset.id}.${extension}`;
    const posterFile = `${asset.id}-poster.webp`;

    images?.file(blobFile, asset.blob);
    images?.file(posterFile, asset.posterBlob);

    media.push({
      id: asset.id,
      exerciseId: asset.exerciseId,
      mimeType: asset.mimeType,
      isAnimated: asset.isAnimated,
      width: asset.width,
      height: asset.height,
      bytes: asset.bytes,
      order: asset.order,
      createdAt: asset.createdAt,
      blobFile,
      posterFile,
    });
  }

  const json: BackupJson = {
    formatVersion: FORMAT_VERSION,
    exportedAt: Date.now(),
    tables,
    media,
  };

  zip.file('datos.json', JSON.stringify(json));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/**
 * Hands the zip to the browser, which drops it in Downloads.
 *
 * The object URL is revoked on the next tick rather than immediately: revoking
 * it before the download has started cancels the download on some Android
 * builds (section 10, point 6 still applies — it just has to wait its turn).
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Export + download + remember when, in one call. */
export async function exportBackup(): Promise<{ fileName: string; bytes: number }> {
  const blob = await buildBackup();
  const fileName = backupFileName();
  downloadBlob(blob, fileName);
  await db.settings.update(SETTINGS_ID, { lastBackupAt: Date.now() });
  return { fileName, bytes: blob.size };
}

export interface BackupSummary {
  exportedAt: number;
  exercises: number;
  routines: number;
  workouts: number;
  images: number;
}

export class BackupError extends Error {}

interface ParsedBackup {
  json: BackupJson;
  zip: JSZip;
}

async function parse(file: File): Promise<ParsedBackup> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new BackupError('Ese archivo no es un zip válido. Elige el que exportó esta app.');
  }

  const entry = zip.file('datos.json');
  if (!entry) {
    throw new BackupError('Ese zip no es una copia de esta app: le falta el archivo datos.json.');
  }

  let json: BackupJson;
  try {
    json = JSON.parse(await entry.async('string')) as BackupJson;
  } catch {
    throw new BackupError('La copia está dañada: no se pudo leer datos.json.');
  }

  if (typeof json.formatVersion !== 'number' || !json.tables) {
    throw new BackupError('Esa copia tiene un formato que esta versión no entiende.');
  }

  return { json, zip };
}

/** Reads the zip and reports what is inside, before touching anything (11). */
export async function inspectBackup(file: File): Promise<BackupSummary & { parsed: ParsedBackup }> {
  const parsed = await parse(file);
  const { tables, media, exportedAt } = parsed.json;

  return {
    exportedAt,
    exercises: tables.exercises?.length ?? 0,
    routines: tables.routines?.length ?? 0,
    workouts: (tables.workouts ?? []).filter(
      (row) => (row as { status?: string }).status === 'finished',
    ).length,
    images: media?.length ?? 0,
    parsed,
  };
}

/**
 * Replaces EVERYTHING with the contents of the backup (11).
 *
 * All in one transaction: a half-restored database — new exercises, old
 * routines pointing at ids that no longer exist — would be worse than no
 * restore at all.
 */
export async function restoreBackup(parsed: ParsedBackup): Promise<void> {
  const { json, zip } = parsed;

  // Rebuild the blobs before opening the transaction: reading from the zip is
  // async and slow, and a Dexie transaction must not be left waiting on it.
  const assets: MediaAsset[] = [];
  for (const item of json.media ?? []) {
    const blobEntry = zip.file(`imagenes/${item.blobFile}`);
    const posterEntry = zip.file(`imagenes/${item.posterFile}`);
    if (!blobEntry || !posterEntry) continue;

    const [blob, poster] = await Promise.all([blobEntry.async('blob'), posterEntry.async('blob')]);
    assets.push({
      id: item.id,
      exerciseId: item.exerciseId,
      blob: new Blob([blob], { type: item.mimeType }),
      posterBlob: new Blob([poster], { type: 'image/webp' }),
      mimeType: item.mimeType,
      isAnimated: item.isAnimated,
      width: item.width,
      height: item.height,
      bytes: item.bytes,
      order: item.order,
      createdAt: item.createdAt,
    });
  }

  const tableNames = [...TABLES, 'mediaAssets'];
  await db.transaction(
    'rw',
    tableNames.map((name) => db.table(name)),
    async () => {
      for (const name of tableNames) {
        await db.table(name).clear();
      }
      for (const name of TABLES) {
        const rows = json.tables[name];
        if (Array.isArray(rows) && rows.length > 0) await db.table(name).bulkAdd(rows);
      }
      if (assets.length > 0) await db.mediaAssets.bulkAdd(assets);
    },
  );
}
