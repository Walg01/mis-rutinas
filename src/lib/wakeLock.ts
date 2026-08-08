import { useEffect } from 'react';

/**
 * Screen Wake Lock — specification 9.3, point 1.
 *
 * Keeps the screen on during a live workout. It is not a nicety: when the screen
 * sleeps, Android is free to suspend the page's audio, and the end-of-rest alarm
 * may never sound.
 *
 * The lock is released by the system whenever the page is hidden, so it has to
 * be requested again every time the app comes back to the foreground.
 */

interface WakeLockSentinel {
  release(): Promise<void>;
}

interface WakeLockNavigator {
  wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinel> };
}

export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;

    const api = (navigator as Navigator & WakeLockNavigator).wakeLock;
    if (!api) return; // Not supported: the workout still works, the screen just sleeps.

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await api.request('screen');
        if (cancelled) {
          void next.release();
          return;
        }
        sentinel = next;
      } catch {
        // Denied or unavailable (low battery, for instance). Nothing to do.
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', acquire);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      void sentinel?.release();
    };
  }, [enabled]);
}
