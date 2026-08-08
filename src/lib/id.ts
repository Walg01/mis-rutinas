/**
 * Every entity id in the app comes from here.
 *
 * `crypto.randomUUID()` is only exposed on secure origins. `localhost` counts as
 * secure and GitHub Pages is HTTPS, so the real app always has it — but reaching
 * a dev server from the phone over plain http://192.168.x.x does not, and there
 * the call throws. The fallback keeps that case working instead of crashing on
 * the first save.
 */
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  // Force the version (4) and variant bits required by RFC 4122.
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
