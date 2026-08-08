import { useEffect, useState } from 'react';
import type { Workout } from '../db/schema';

/**
 * Elapsed time — specification 9.1.
 *
 * THE RULE: elapsed time is always `ahora − startedAt − pausedSeconds`. There is
 * no counter anywhere that increments. A counter stops when the phone is locked,
 * when the tab is backgrounded and when the browser suspends timers, and it
 * comes back wrong; a subtraction between two timestamps cannot.
 *
 * The one-second tick below exists ONLY to repaint the number. If it misses a
 * hundred beats while the screen is off, the next repaint is still correct.
 */

/** Seconds of real training time, pauses excluded. */
export function elapsedSeconds(workout: Workout, now: number = Date.now()): number {
  // While paused, the open interval grows at the same rate as the raw elapsed
  // time, so the result freezes without any special case.
  const openPause = workout.pausedAt === null ? 0 : Math.floor((now - workout.pausedAt) / 1000);
  const total = Math.floor((now - workout.startedAt) / 1000);
  return Math.max(0, total - workout.pausedSeconds - openPause);
}

/** Whole seconds left of a rest that ends at `endsAt`. Never negative. */
export function remainingSeconds(endsAt: number, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/**
 * A clock that re-renders the component on every tick.
 *
 * It also resyncs the moment the app becomes visible again, so coming back from
 * a locked screen does not wait up to a full interval to show the right number.
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, intervalMs);

    // Browsers throttle or suspend timers in the background; this is what makes
    // the number correct immediately on return instead of a second later.
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [intervalMs]);

  return now;
}
