/**
 * Formatting helpers for durations and dates. All output is Spanish.
 */

/** Seconds as `mm:ss` — the format used for rest timers everywhere (9.2). */
export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Seconds as a duration a human reads at a glance: `48 min`, `1 h 12 min`.
 * Used for session length in lists and summaries.
 */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);

  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}

/** A timestamp as `12 mar` — the x-axis and list format from section 12. */
export function formatShortDate(timestamp: number): string {
  return new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(timestamp));
}

/** A timestamp as `12 de marzo de 2026`, for session detail headers. */
export function formatLongDate(timestamp: number): string {
  return new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(timestamp));
}

/** A file size as `840 kB` or `1,2 MB` — the image footer of section 7.8. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;

  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) {
    return `${new Intl.NumberFormat('es', { maximumFractionDigits: 0 }).format(kilobytes)} kB`;
  }

  const megabytes = kilobytes / 1024;
  return `${new Intl.NumberFormat('es', { maximumFractionDigits: 1 }).format(megabytes)} MB`;
}

/** Capitalised month and year, used to group the history list by month (7.12). */
export function formatMonthYear(timestamp: number): string {
  const text = new Intl.DateTimeFormat('es', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(timestamp));
  return text.charAt(0).toUpperCase() + text.slice(1);
}
