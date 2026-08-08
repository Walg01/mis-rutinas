import { useEffect, useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import StatRow from '../components/StatRow';
import ConfirmDialog from '../components/ConfirmDialog';
import { useActiveWorkout, useSettings, useWorkoutDetail } from '../db/hooks';
import { countIncompleteSets, finishWorkout } from '../db/workouts';
import { detectRecords, recordLabel, type AchievedRecord } from '../db/records';
import { exportBackup } from '../lib/backup';
import { elapsedSeconds, useNow } from '../lib/clock';
import { addSetToTotals, emptyTotals, mainMetric, metricValue } from '../lib/volume';
import { formatDuration, formatMmSs } from '../lib/format';
import { formatWeight } from '../lib/units';
import type { MetricKind } from '../lib/volume';
import type { Unit } from '../db/schema';

/**
 * Section 7.10 — Resumen al finalizar.
 *
 * Unfinished sets are raised before anything else, because dropping them is
 * irreversible. Everything shown here is in the GLOBAL unit (8.9), and every
 * exercise reports the main metric of its type (8.6.bis) — never a flat `0 kg`
 * for a plank.
 */
export default function WorkoutSummaryScreen() {
  const navigate = useNavigate();
  const workout = useActiveWorkout();
  const settings = useSettings();
  const detail = useWorkoutDetail(workout?.id);
  const now = useNow();

  const [incomplete, setIncomplete] = useState<number | null>(null);
  const [asked, setAsked] = useState(false);
  const [note, setNote] = useState('');
  const [records, setRecords] = useState<AchievedRecord[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!workout) return;
    setNote(workout.notes);
    void countIncompleteSets(workout.id).then(setIncomplete);
  }, [workout?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const countWarmup = settings?.countWarmupInVolume ?? true;

  const perExercise = useMemo(() => {
    return (detail ?? []).map((item) => {
      let totals = emptyTotals();
      for (const set of item.sets) {
        if (!item.exercise) continue;
        totals = addSetToTotals(totals, item.exercise.type, set, countWarmup);
      }
      const metric = item.exercise
        ? mainMetric(item.exercise.type)
        : { kind: 'volume' as MetricKind, label: 'Volumen' };
      return { item, totals, metric };
    });
  }, [detail, countWarmup]);

  const totals = useMemo(
    () =>
      perExercise.reduce((accumulated, entry) => {
        return {
          volumeKg: accumulated.volumeKg + entry.totals.volumeKg,
          sets: accumulated.sets + entry.totals.sets,
          reps: accumulated.reps + entry.totals.reps,
          partialReps: accumulated.partialReps + entry.totals.partialReps,
          seconds: accumulated.seconds + entry.totals.seconds,
          distanceM: accumulated.distanceM + entry.totals.distanceM,
        };
      }, emptyTotals()),
    [perExercise],
  );

  if (workout === undefined || settings === undefined) return null;

  /**
   * Checked FIRST: saving turns the session into history, so from that instant
   * there is no active workout any more. Asking "is there an active workout?"
   * before this would answer "no" and hide the very screen that reports what
   * was just saved.
   */
  if (records !== null) {
    return (
      <SavedScreen
        records={records}
        unit={settings.unit}
        backupNotice={backupNotice}
        onClose={() => navigate('/', { replace: true })}
      />
    );
  }

  if (workout === null) {
    return (
      <div className="px-4 pt-10">
        <p className="text-sub text-text-secondary">No hay ningún entrenamiento que resumir.</p>
        <button
          type="button"
          onClick={() => navigate('/entrenar', { replace: true })}
          className="mt-3 text-sub font-semibold text-accent"
        >
          Ir a Entrenar
        </button>
      </div>
    );
  }

  async function handleSave() {
    if (!workout) return;
    setSaving(true);
    await finishWorkout(workout.id, note);
    // Records are computed once the session is closed, comparing against the
    // whole history of each exercise (8.7).
    const achieved = await detectRecords(workout.id);

    // 11.bis: with the switch on, the zip drops into Downloads by itself. Done
    // last, so a failed download can never cost the workout that was just saved.
    if (settings?.autoBackupOnFinish) {
      try {
        const result = await exportBackup();
        setBackupNotice(`Copia guardada en Descargas: ${result.fileName}.`);
      } catch {
        setBackupNotice('El entrenamiento se guardó, pero la copia automática falló.');
      }
    }

    setRecords(achieved);
    setSaving(false);
  }

  // Step one of 7.10: the unfinished sets question, before the summary itself.
  if (incomplete !== null && incomplete > 0 && !asked && records === null) {
    return (
      <ConfirmDialog
        title={`Tienes ${incomplete} ${incomplete === 1 ? 'serie sin completar' : 'series sin completar'}.`}
        message="Las series sin marcar no se guardan: solo entra en el historial lo que marcaste como hecho."
        confirmLabel="Descartar y finalizar"
        cancelLabel="Seguir entrenando"
        onConfirm={() => setAsked(true)}
        onCancel={() => navigate('/entrenamiento', { replace: true })}
      />
    );
  }

  return (
    <>
      <header className="pt-safe border-b border-border bg-bg px-4 pt-6 pb-3">
        <h1 className="text-display font-bold tracking-tight text-text">
          {workout.routineNameSnapshot}
        </h1>
        <p className="text-caption text-text-secondary">
          {new Intl.DateTimeFormat('es', { dateStyle: 'full' }).format(workout.startedAt)}
        </p>
      </header>

      <StatRow
        stats={[
          { label: 'Duración', value: formatDuration(elapsedSeconds(workout, now)), highlight: true },
          { label: 'Volumen', value: formatWeight(totals.volumeKg, settings.unit) },
          { label: 'Series', value: String(totals.sets) },
          {
            label: 'Reps',
            value:
              totals.partialReps > 0 ? `${totals.reps} + ${totals.partialReps}p` : String(totals.reps),
          },
        ]}
      />

      {/*
        Generous bottom padding because the rest bar may still be running over
        this screen: without it, Guardar ends up underneath it (section 6).
      */}
      <div className="space-y-6 px-4 pt-4 pb-40">
        <section>
          <h2 className="mb-2 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Por ejercicio
          </h2>
          <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
            {perExercise.map(({ item, totals: exerciseTotals, metric }) => (
              <li key={item.link.id} className="flex items-center justify-between gap-3 bg-surface px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sub text-text">{item.link.exerciseNameSnapshot}</p>
                  <p className="text-caption text-text-tertiary">
                    {exerciseTotals.sets} {exerciseTotals.sets === 1 ? 'serie' : 'series'} · {metric.label}
                  </p>
                </div>
                <p className="tabular shrink-0 text-sub font-semibold text-text">
                  {describeMetric(metric.kind, metricValue(metric.kind, exerciseTotals), settings.unit)}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <label className="block">
          <span className="mb-1.5 block text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Nota de la sesión
          </span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            placeholder="Cómo fue, cómo te sentiste, qué cambiar la próxima vez"
            className="w-full rounded-field border border-border bg-surface px-3 py-2 text-sub text-text outline-none placeholder:text-text-tertiary focus:border-accent"
          />
        </label>

        <div className="space-y-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="w-full rounded-button bg-accent px-4 py-3.5 text-body font-semibold text-white disabled:opacity-60"
          >
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/entrenamiento', { replace: true })}
            className="min-h-11 w-full rounded-button border border-border px-4 py-3 text-sub font-semibold text-text"
          >
            Seguir entrenando
          </button>
        </div>
      </div>
    </>
  );
}

/** The saved screen, with the golden badges of 7.10. */
function SavedScreen({
  records,
  unit,
  backupNotice,
  onClose,
}: {
  records: AchievedRecord[];
  unit: Unit;
  backupNotice: string | null;
  onClose: () => void;
}) {
  return (
    <div className="space-y-6 px-4 pt-10 pb-40">
      <div>
        <h1 className="text-display font-bold tracking-tight text-text">Entrenamiento guardado</h1>
        <p className="mt-1 text-sub text-text-secondary">Ya está en tu historial.</p>
        {backupNotice && <p className="mt-2 text-caption text-text-tertiary">{backupNotice}</p>}
      </div>

      {records.length > 0 && (
        <section>
          <h2 className="mb-2 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Récords personales
          </h2>
          <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
            {records.map((record) => (
              <li
                key={`${record.exerciseId}-${record.kind}`}
                className="flex items-center gap-3 bg-surface px-4 py-3"
              >
                <Trophy size={20} className="shrink-0 text-pr" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sub text-text">{record.exerciseName}</p>
                  <p className="text-caption text-text-secondary">{recordLabel(record.kind)}</p>
                </div>
                <p className="tabular shrink-0 text-sub font-semibold text-text">
                  {record.kind === 'max_reps'
                    ? `${record.value} reps${record.atWeightKg !== null ? ` · ${formatWeight(record.atWeightKg, unit)}` : ''}`
                    : formatWeight(record.value, unit)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-button bg-accent px-4 py-3.5 text-body font-semibold text-white"
      >
        Ir a Inicio
      </button>
    </div>
  );
}

function describeMetric(kind: MetricKind, value: number, unit: Unit): string {
  switch (kind) {
    case 'volume':
      return formatWeight(value, unit);
    case 'reps':
      return `${value} reps`;
    case 'seconds':
      return formatMmSs(value);
    case 'distance':
      return value >= 1000
        ? `${new Intl.NumberFormat('es', { maximumFractionDigits: 2 }).format(value / 1000)} km`
        : `${value} m`;
  }
}
