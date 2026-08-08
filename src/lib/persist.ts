/**
 * Persistent storage — specification 3.
 *
 * By default Android may evict a site's IndexedDB when the phone runs low on
 * space. `navigator.storage.persist()` asks it not to. Chrome usually grants it
 * to an installed PWA without prompting.
 *
 * If it is refused there is nothing to be done technically, so the app says so
 * once and points at the backup — which is the real answer anyway (13).
 */

/**
 * The dismissed flag lives in localStorage, not IndexedDB.
 *
 * This is not user data — it is "the user has already read this notice" — so it
 * does not belong in the database and does not deserve a migration. The rule
 * against localStorage is about training data, and it still stands.
 */
const DISMISSED_KEY = 'mis-rutinas:aviso-almacenamiento';

export type StorageState = 'granted' | 'denied' | 'unsupported';

export async function requestPersistentStorage(): Promise<StorageState> {
  if (!navigator.storage?.persist) return 'unsupported';

  try {
    // Already granted on a previous run: do not ask again.
    if (await navigator.storage.persisted?.()) return 'granted';
    return (await navigator.storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export function hasDismissedStorageWarning(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    // Private mode with storage blocked: just do not nag.
    return true;
  }
}

export function dismissStorageWarning(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // Nothing to do; the notice will simply appear again next time.
  }
}
