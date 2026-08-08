import { Link } from 'react-router-dom';
import { elapsedSeconds, useNow } from '../lib/clock';
import { formatMmSs } from '../lib/format';
import type { Workout } from '../db/schema';

interface Props {
  workout: Workout;
}

/**
 * The minimized workout bar — specification 7.1.
 *
 * Pinned to the top and visible on ALL THREE TABS: a session in progress is the
 * most important thing on screen no matter where you are, and it must always be
 * one tap away from being resumed.
 *
 * The time comes from `elapsedSeconds`, i.e. from the clock, so it is right
 * even after the phone has been locked for twenty minutes (9.1).
 */
export default function WorkoutBar({ workout }: Props) {
  const now = useNow();
  const isPaused = workout.status === 'paused';

  return (
    <Link
      to="/entrenamiento"
      className="pt-safe fixed inset-x-0 top-0 z-30 block bg-accent text-white active:bg-accent-press"
    >
      <div className="mx-auto flex w-full max-w-screen-sm items-center gap-3 px-4 py-2.5">
        <span className="min-w-0 flex-1 truncate text-sub font-semibold">
          {isPaused ? 'Entrenamiento pausado' : 'Entrenamiento en curso'}
        </span>
        <span className="tabular text-body font-bold">{formatMmSs(elapsedSeconds(workout, now))}</span>
        <span className="shrink-0 rounded-button bg-white/20 px-3 py-1.5 text-caption font-semibold">
          Continuar
        </span>
      </div>
    </Link>
  );
}
