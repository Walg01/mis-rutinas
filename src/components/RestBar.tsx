import { useEffect, useRef } from 'react';
import { adjustRest, clearRest } from '../db/workouts';
import { remainingSeconds, useNow } from '../lib/clock';
import { playRestEndAlert } from '../lib/sound';
import { formatMmSs } from '../lib/format';
import type { Settings, Workout } from '../db/schema';

interface Props {
  workout: Workout;
  settings: Settings;
}

/**
 * The rest bar — specification 9.2: `[−15s] [mm:ss] [+15s] [Saltar]` with a
 * progress bar, fixed to the bottom.
 *
 * The countdown is derived from `restEndsAt`, a stored timestamp, never from a
 * counter (9.3, point 3). Lock the phone for a minute and come back: the number
 * shown is the right one, because it was recomputed, not accumulated.
 *
 * It sits above the tab bar and respects the bottom safe area of section 6.
 */
export default function RestBar({ workout, settings }: Props) {
  const now = useNow(250);
  const firedFor = useRef<number | null>(null);

  const endsAt = workout.restEndsAt;
  const total = workout.restTotalSeconds ?? 0;
  const left = endsAt === null ? 0 : remainingSeconds(endsAt, now);

  useEffect(() => {
    if (endsAt === null) {
      firedFor.current = null;
      return;
    }
    if (now < endsAt) return;
    // One alarm per rest, however many times this re-renders.
    if (firedFor.current === endsAt) return;

    firedFor.current = endsAt;
    playRestEndAlert({
      sound: settings.timerSoundEnabled,
      vibration: settings.timerVibrationEnabled,
    });
    void clearRest(workout.id);
  }, [endsAt, now, settings.timerSoundEnabled, settings.timerVibrationEnabled, workout.id]);

  if (endsAt === null) return null;

  const progress = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0;

  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg">
      <div className="mx-auto w-full max-w-screen-sm">
        <div className="h-1 w-full bg-surface-2">
          <div
            className="h-full bg-accent transition-[width] duration-200 ease-linear"
            style={{ width: `${progress * 100}%` }}
          />
        </div>

        <div className="flex items-center gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => void adjustRest(workout.id, -15)}
            className="tabular h-11 min-w-14 rounded-button bg-surface px-2 text-sub font-semibold text-text"
          >
            −15s
          </button>

          <p className="tabular flex-1 text-center text-title font-bold text-accent">
            {formatMmSs(left)}
          </p>

          <button
            type="button"
            onClick={() => void adjustRest(workout.id, 15)}
            className="tabular h-11 min-w-14 rounded-button bg-surface px-2 text-sub font-semibold text-text"
          >
            +15s
          </button>

          <button
            type="button"
            onClick={() => void clearRest(workout.id)}
            className="h-11 rounded-button bg-accent px-4 text-sub font-semibold text-white"
          >
            Saltar
          </button>
        </div>
      </div>
    </div>
  );
}
