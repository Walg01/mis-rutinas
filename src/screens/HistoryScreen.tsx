import { useMemo } from 'react';
import { Dumbbell } from 'lucide-react';
import { Link } from 'react-router-dom';
import ScreenHeader from '../components/ScreenHeader';
import EmptyState from '../components/EmptyState';
import { useFinishedWorkouts, useSettings } from '../db/hooks';
import { formatDuration, formatMonthYear, formatLongDate } from '../lib/format';
import { formatWeight } from '../lib/units';
import type { Workout } from '../db/schema';

/** Section 7.12 — Historial de sesiones, newest first, grouped by month. */
export default function HistoryScreen() {
  const workouts = useFinishedWorkouts();
  const settings = useSettings();

  const months = useMemo(() => {
    const groups = new Map<string, Workout[]>();
    for (const workout of workouts ?? []) {
      const key = formatMonthYear(workout.startedAt);
      const list = groups.get(key);
      if (list) list.push(workout);
      else groups.set(key, [workout]);
    }
    return [...groups.entries()];
  }, [workouts]);

  if (workouts === undefined || settings === undefined) return null;

  return (
    <>
      <ScreenHeader title="Historial" backTo="/progreso" backLabel="Volver a Progreso" />

      <div className="space-y-6 px-4">
        {workouts.length === 0 ? (
          <EmptyState
            Icon={Dumbbell}
            text="Aquí aparecerán tus entrenamientos cuando termines el primero."
          />
        ) : (
          months.map(([month, list]) => (
            <section key={month}>
              <h2 className="mb-2 text-caption font-semibold tracking-wide text-text-secondary uppercase">
                {month}
              </h2>
              <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
                {list.map((workout) => (
                  <li key={workout.id}>
                    <Link to={`/historial/${workout.id}`} className="block bg-bg px-4 py-3">
                      <p className="truncate text-body font-semibold text-text">
                        {workout.routineNameSnapshot}
                      </p>
                      <p className="text-caption text-text-secondary">
                        {formatLongDate(workout.startedAt)}
                      </p>
                      <p className="tabular mt-1 text-caption text-text-tertiary">
                        {formatDuration(workout.activeSeconds)} ·{' '}
                        {formatWeight(workout.totalVolumeKg, settings.unit)} · {workout.totalSets}{' '}
                        {workout.totalSets === 1 ? 'serie' : 'series'}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </>
  );
}
