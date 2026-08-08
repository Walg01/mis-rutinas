import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dumbbell, Settings as SettingsIcon, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import ScreenHeader from '../components/ScreenHeader';
import EmptyState from '../components/EmptyState';
import { db } from '../db/db';
import { useFinishedWorkouts, useSettings } from '../db/hooks';
import { formatDuration, formatLongDate } from '../lib/format';
import { formatWeight } from '../lib/units';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Section 11: nag after this many days without a backup. */
const BACKUP_REMINDER_DAYS = 14;

/** Section 7.1 — Inicio. */
export default function HomeScreen() {
  const settings = useSettings();
  const workouts = useFinishedWorkouts();
  const [reminderHidden, setReminderHidden] = useState(false);

  const lastWeek = useLiveQuery(async () => {
    const since = Date.now() - SEVEN_DAYS_MS;
    const rows = await db.workouts
      .where('startedAt')
      .above(since)
      .filter((workout) => workout.status === 'finished')
      .toArray();

    return {
      count: rows.length,
      seconds: rows.reduce((total, workout) => total + workout.activeSeconds, 0),
    };
  }, []);

  const recent = (workouts ?? []).slice(0, 5);

  // Only nag once there is something worth losing.
  const daysSinceBackup =
    settings && (workouts ?? []).length > 0
      ? Math.floor((Date.now() - (settings.lastBackupAt ?? (workouts?.at(-1)?.startedAt ?? Date.now()))) / DAY_MS)
      : 0;
  const showBackupReminder = !reminderHidden && daysSinceBackup > BACKUP_REMINDER_DAYS;

  return (
    <>
      <ScreenHeader
        title="Mis Rutinas"
        action={
          <Link
            to="/ajustes"
            aria-label="Ajustes"
            className="flex size-11 items-center justify-center rounded-button text-text-secondary active:bg-surface-2"
          >
            <SettingsIcon size={22} aria-hidden="true" />
          </Link>
        }
      />

      <div className="space-y-6 px-4">
        {showBackupReminder && (
          <div className="rounded-card border border-border bg-surface px-3 py-2">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 py-2 text-caption text-text-secondary">
                Han pasado {daysSinceBackup} días desde tu última copia de seguridad.
              </p>
              <button
                type="button"
                onClick={() => setReminderHidden(true)}
                aria-label="Descartar el aviso"
                className="flex size-11 shrink-0 items-center justify-center rounded-button text-text-tertiary"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <Link
              to="/ajustes/copia"
              className="flex min-h-11 items-center text-sub font-semibold text-accent"
            >
              Hacer una ahora
            </Link>
          </div>
        )}

        <section className="rounded-card border border-border bg-surface p-4">
          <h2 className="text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Últimos 7 días
          </h2>
          <div className="mt-3 flex gap-8">
            <div>
              <p className="tabular text-title font-bold text-text">{lastWeek?.count ?? 0}</p>
              <p className="text-caption text-text-secondary">Entrenamientos</p>
            </div>
            <div>
              <p className="tabular text-title font-bold text-text">
                {formatDuration(lastWeek?.seconds ?? 0)}
              </p>
              <p className="text-caption text-text-secondary">Tiempo total</p>
            </div>
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Últimas sesiones
          </h2>

          {recent.length === 0 ? (
            <EmptyState
              Icon={Dumbbell}
              text="Aquí aparecerán tus entrenamientos cuando termines el primero."
            />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
              {recent.map((workout) => (
                <li key={workout.id}>
                  <Link to={`/historial/${workout.id}`} className="block bg-bg px-4 py-3">
                    <p className="truncate text-sub font-semibold text-text">
                      {workout.routineNameSnapshot}
                    </p>
                    <p className="text-caption text-text-secondary">
                      {formatLongDate(workout.startedAt)}
                    </p>
                    <p className="tabular mt-0.5 text-caption text-text-tertiary">
                      {formatDuration(workout.activeSeconds)} ·{' '}
                      {settings ? formatWeight(workout.totalVolumeKg, settings.unit) : ''}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
