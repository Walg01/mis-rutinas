import { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ScreenHeader from '../components/ScreenHeader';
import StatRow from '../components/StatRow';
import Sheet from '../components/Sheet';
import ConfirmDialog from '../components/ConfirmDialog';
import { useSettings, useWorkout, useWorkoutDetail } from '../db/hooks';
import { deleteSession, updateSessionNote } from '../db/history';
import { setMarkers } from '../lib/sets';
import { columnsFor } from '../lib/sets';
import { formatDuration, formatLongDate, formatMmSs } from '../lib/format';
import { formatWeight } from '../lib/units';
import type { WorkoutSet } from '../db/schema';

/**
 * Section 7.12 — Detalle de una sesión pasada, read only.
 *
 * NOTHING numeric can be edited here: not a weight, not a rep, not a check.
 * Records, charts and value preloading all read from this, and a history that
 * can be rewritten is a history that cannot be trusted.
 *
 * Two exceptions, both explicit in 7.12: the free-text note can always be
 * edited, and the whole session can be deleted.
 */
export default function SessionDetailScreen() {
  const { workoutId } = useParams();
  const navigate = useNavigate();
  const workout = useWorkout(workoutId);
  const detail = useWorkoutDetail(workoutId);
  const settings = useSettings();

  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmAgain, setConfirmAgain] = useState(false);

  useEffect(() => {
    if (workout) setNote(workout.notes);
  }, [workout?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (workout === undefined || settings === undefined) return null;

  if (workout === null) {
    return (
      <div className="px-4 pt-10">
        <p className="text-sub text-text-secondary">Esa sesión ya no existe.</p>
        <Link to="/historial" className="mt-3 inline-block text-sub font-semibold text-accent">
          Ir al historial
        </Link>
      </div>
    );
  }

  return (
    <>
      <ScreenHeader
        title={workout.routineNameSnapshot}
        backTo="/historial"
        backLabel="Volver al historial"
      />

      <div className="px-4 pb-2">
        <p className="text-caption text-text-secondary">{formatLongDate(workout.startedAt)}</p>
      </div>

      <StatRow
        stats={[
          { label: 'Duración', value: formatDuration(workout.activeSeconds), highlight: true },
          { label: 'Volumen', value: formatWeight(workout.totalVolumeKg, settings.unit) },
          { label: 'Series', value: String(workout.totalSets) },
        ]}
      />

      <div className="space-y-6 px-4 pt-4">
        {(detail ?? []).map((item) => {
          const spec = item.exercise ? columnsFor(item.exercise.type) : null;
          const markers = setMarkers(item.sets);

          return (
            <section key={item.link.id}>
              <h2 className="mb-2 text-body font-semibold text-accent">
                {item.link.exerciseNameSnapshot}
              </h2>

              <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
                {item.sets.map((set, index) => (
                  <li
                    key={set.id}
                    className="flex items-center justify-between gap-3 bg-surface px-3 py-2"
                  >
                    <span className="tabular w-10 shrink-0 text-center text-sub font-semibold text-text-secondary">
                      {markers[index]}
                      {set.side && (
                        <span className="ml-0.5 text-micro">{set.side === 'left' ? 'I' : 'D'}</span>
                      )}
                    </span>
                    <span className="tabular flex-1 text-right text-sub text-text">
                      {describeSet(set, spec?.weight !== 'none')}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-caption font-semibold tracking-wide text-text-secondary uppercase">
              Nota
            </h2>
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className="flex min-h-11 items-center gap-1.5 px-2 text-sub font-semibold text-accent"
            >
              <Pencil size={16} aria-hidden="true" />
              Editar nota
            </button>
          </div>
          <p className="rounded-card border border-border bg-surface px-3 py-3 text-sub whitespace-pre-wrap text-text-secondary">
            {workout.notes.trim() === '' ? 'Sin nota.' : workout.notes}
          </p>
        </section>

        <div>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-button border border-failure px-4 py-3 text-sub font-semibold text-failure"
          >
            <Trash2 size={18} aria-hidden="true" />
            Borrar esta sesión
          </button>
          <p className="mt-2 text-caption text-text-tertiary">
            Los pesos, repeticiones y series de una sesión pasada no se pueden editar: de ellos
            dependen tus récords, tus gráficas y la precarga de valores.
          </p>
        </div>
      </div>

      {noteOpen && (
        <Sheet title="Nota de la sesión" onClose={() => setNoteOpen(false)}>
          <div className="space-y-3 p-4">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={4}
              placeholder="Ej.: la serie 3 la anoté mal, eran 100 kg"
              className="w-full rounded-field border border-border bg-surface px-3 py-2 text-sub text-text outline-none placeholder:text-text-tertiary focus:border-accent"
            />
            <button
              type="button"
              onClick={() => {
                void updateSessionNote(workout.id, note);
                setNoteOpen(false);
              }}
              className="w-full rounded-button bg-accent px-4 py-3 text-sub font-semibold text-white"
            >
              Guardar la nota
            </button>
          </div>
        </Sheet>
      )}

      {/* 7.12: deleting a session takes two steps on purpose. */}
      {confirmDelete && (
        <ConfirmDialog
          title="¿Borrar esta sesión?"
          message="Desaparecerá del historial y tus gráficas y récords se recalcularán sin ella."
          confirmLabel="Continuar"
          destructive
          onConfirm={() => {
            setConfirmDelete(false);
            setConfirmAgain(true);
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {confirmAgain && (
        <ConfirmDialog
          title="Esto no se puede deshacer"
          message={`Se borrará "${workout.routineNameSnapshot}" del ${formatLongDate(workout.startedAt)} con todas sus series.`}
          confirmLabel="Borrar definitivamente"
          destructive
          onConfirm={() => {
            void deleteSession(workout.id).then(() => navigate('/historial', { replace: true }));
            setConfirmAgain(false);
          }}
          onCancel={() => setConfirmAgain(false)}
        />
      )}
    </>
  );
}

/** `82,5 kg × 8` / `01:30` / `400 m`, plus partials shown apart as "8 + 4p" (8.5). */
function describeSet(set: WorkoutSet, hasWeight: boolean): string {
  const parts: string[] = [];

  if (hasWeight && set.weightKg !== null) parts.push(formatWeight(set.weightKg, set.weightUnit));
  if (set.reps !== null) {
    parts.push(
      set.partialReps ? `× ${set.reps} + ${set.partialReps}p` : `× ${set.reps}`,
    );
  }
  if (set.seconds !== null) parts.push(formatMmSs(set.seconds));
  if (set.distanceM !== null) parts.push(`${set.distanceM} m`);

  return parts.length > 0 ? parts.join(' ') : '—';
}
