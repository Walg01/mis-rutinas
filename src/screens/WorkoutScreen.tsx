import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, MoreVertical, Play, Plus, Timer } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import StatRow from '../components/StatRow';
import Sheet from '../components/Sheet';
import ConfirmDialog from '../components/ConfirmDialog';
import RestPicker from '../components/RestPicker';
import ExercisePicker from '../components/ExercisePicker';
import ImageViewer from '../components/ImageViewer';
import WorkoutExerciseCard from '../components/WorkoutExerciseCard';
import WorkoutSettingsSheet from '../components/WorkoutSettingsSheet';
import { useActiveWorkout, useSettings, useWorkoutDetail } from '../db/hooks';
import {
  addExercisesToWorkout,
  discardWorkout,
  pauseWorkout,
  resumeWorkout,
  startRest,
  updateWorkoutNotes,
} from '../db/workouts';
import { findPreviousValues, type PreviousMap } from '../lib/preload';
import { elapsedSeconds, useNow } from '../lib/clock';
import { addSetToTotals, emptyTotals } from '../lib/volume';
import { unlockAudio, playCheckTone } from '../lib/sound';
import { useWakeLock } from '../lib/wakeLock';
import { formatMmSs } from '../lib/format';
import { formatWeight } from '../lib/units';
import type { WorkoutExerciseDetail } from '../db/hooks';
import type { WorkoutSet } from '../db/schema';

type Dialog = 'none' | 'menu' | 'settings' | 'discard' | 'note' | 'rest';

/**
 * The live workout — specification 7.9.
 *
 * Nothing here is "saved": every keystroke and every check is already in
 * IndexedDB by the time the finger leaves the screen (9.4).
 */
export default function WorkoutScreen() {
  const navigate = useNavigate();
  const workout = useActiveWorkout();
  const settings = useSettings();
  const detail = useWorkoutDetail(workout?.id);
  const now = useNow();

  const [dialog, setDialog] = useState<Dialog>('none');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [viewerFor, setViewerFor] = useState<string | null>(null);
  const [previous, setPrevious] = useState<Map<string, PreviousMap>>(new Map());
  const [note, setNote] = useState('');

  // 9.3, point 1: the screen must not sleep, or Android may suspend the audio
  // and the rest alarm never sounds.
  useWakeLock((settings?.keepScreenAwake ?? true) && workout?.status === 'active');

  // 9.3, point 2: open the audio on the gesture that opened this screen, so the
  // alarm is allowed to play later without one.
  useEffect(() => {
    unlockAudio();
  }, []);

  useEffect(() => {
    if (workout) setNote(workout.notes);
  }, [workout?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * The ANTERIOR column (8.3). Loaded once per exercise when the session opens:
   * it is a photograph of the past, and the past does not change mid-set.
   */
  useEffect(() => {
    if (!detail || detail.length === 0) return;

    let cancelled = false;
    void (async () => {
      const map = new Map<string, PreviousMap>();
      for (const item of detail) {
        if (!item.exercise) continue;
        const found = await findPreviousValues(item.exercise.id, workout?.routineId ?? null);
        map.set(item.link.id, found.values);
      }
      if (!cancelled) setPrevious(map);
    })();

    return () => {
      cancelled = true;
    };
  }, [detail?.length, workout?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const totals = useMemo(() => {
    let result = emptyTotals();
    for (const item of detail ?? []) {
      if (!item.exercise) continue;
      for (const set of item.sets) {
        result = addSetToTotals(
          result,
          item.exercise.type,
          set,
          settings?.countWarmupInVolume ?? true,
        );
      }
    }
    return result;
  }, [detail, settings?.countWarmupInVolume]);

  if (workout === undefined || settings === undefined) return null;

  if (workout === null) {
    return (
      <div className="px-4 pt-10">
        <p className="text-sub text-text-secondary">No tienes ningún entrenamiento en curso.</p>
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

  /**
   * Section 8.8: inside a superset, checking a set jumps to the next exercise of
   * the group and does NOT start the rest. The rest only runs after the LAST
   * exercise of the group — that is the whole point of a superset.
   */
  function handleSetCompleted(item: WorkoutExerciseDetail, _set: WorkoutSet) {
    playCheckTone(settings!.setCheckSoundEnabled);

    const list = detail ?? [];
    const index = list.findIndex((candidate) => candidate.link.id === item.link.id);
    const label = item.link.supersetLabel;

    if (label !== null) {
      const next = list.slice(index + 1).find((candidate) => candidate.link.supersetLabel === label);
      if (next) {
        document
          .getElementById(`ejercicio-${next.link.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }

    if (item.link.restSeconds !== null) {
      void startRest(workout!.id, item.link.restSeconds);
    }
  }

  const isPaused = workout.status === 'paused';

  return (
    <>
      <header className="pt-safe sticky top-0 z-20 border-b border-border bg-bg">
        <div className="flex items-center justify-between gap-1 px-2 py-2">
          <button
            type="button"
            onClick={() => navigate('/entrenar')}
            aria-label="Minimizar el entrenamiento"
            className="flex size-11 items-center justify-center rounded-button text-text-secondary active:bg-surface-2"
          >
            <ChevronDown size={24} aria-hidden="true" />
          </button>

          <h1 className="truncate text-body font-semibold text-text">Registrar entrenamiento</h1>

          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setDialog('rest')}
              aria-label="Temporizador de descanso"
              className="flex size-11 items-center justify-center rounded-button text-text-secondary active:bg-surface-2"
            >
              <Timer size={22} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setDialog('menu')}
              aria-label="Menú del entrenamiento"
              className="flex size-11 items-center justify-center rounded-button text-text-secondary active:bg-surface-2"
            >
              <MoreVertical size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/entrenamiento/resumen')}
              className="ml-1 h-11 rounded-button bg-accent px-4 text-sub font-semibold text-white"
            >
              Finalizar
            </button>
          </div>
        </div>

        <StatRow
          stats={[
            { label: 'Tiempo', value: formatMmSs(elapsedSeconds(workout, now)), highlight: true },
            // 8.9: totals ALWAYS in the global unit, whatever unit each
            // exercise is typed in.
            { label: 'Volumen', value: formatWeight(totals.volumeKg, settings.unit) },
            { label: 'Series', value: String(totals.sets) },
          ]}
        />
      </header>

      {isPaused && (
        <div className="flex items-center justify-between gap-3 bg-warmup/15 px-4 py-2.5">
          <p className="text-sub font-semibold text-text">Entrenamiento pausado</p>
          <button
            type="button"
            onClick={() => void resumeWorkout(workout.id)}
            className="flex items-center gap-1.5 text-sub font-semibold text-accent"
          >
            <Play size={16} aria-hidden="true" />
            Reanudar
          </button>
        </div>
      )}

      <div className="space-y-6 px-4 pt-4 pb-40">
        {(detail ?? []).length === 0 ? (
          <p className="rounded-card border border-border bg-surface px-4 py-8 text-center text-sub text-text-secondary">
            Este entrenamiento está vacío. Añade el primer ejercicio.
          </p>
        ) : (
          (detail ?? []).map((item) => (
            <WorkoutExerciseCard
              key={item.link.id}
              detail={item}
              globalUnit={settings.unit}
              previous={previous.get(item.link.id) ?? new Map()}
              onOpenViewer={(exerciseId) => setViewerFor(exerciseId)}
              onSetCompleted={handleSetCompleted}
            />
          ))
        )}

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-button bg-accent px-4 py-3 text-body font-semibold text-white"
        >
          <Plus size={18} aria-hidden="true" />
          Añadir ejercicio
        </button>

        <button
          type="button"
          onClick={() => setDialog('settings')}
          className="min-h-11 w-full rounded-button border border-border px-4 py-3 text-sub font-semibold text-text"
        >
          Ajustes del entrenamiento
        </button>

        <button
          type="button"
          onClick={() => setDialog('discard')}
          className="min-h-11 w-full rounded-button border border-failure px-4 py-3 text-sub font-semibold text-failure"
        >
          Descartar entrenamiento
        </button>
      </div>

      {pickerOpen && (
        <ExercisePicker
          onCancel={() => setPickerOpen(false)}
          onAdd={(chosen) => {
            void addExercisesToWorkout(workout.id, chosen);
            setPickerOpen(false);
          }}
        />
      )}

      {viewerFor && <ImageViewer exerciseId={viewerFor} onClose={() => setViewerFor(null)} />}

      {dialog === 'rest' && (
        <RestPicker
          value={settings.defaultRestSeconds}
          onChange={(seconds) => {
            if (seconds !== null) void startRest(workout.id, seconds);
          }}
          onClose={() => setDialog('none')}
        />
      )}

      {dialog === 'settings' && (
        <WorkoutSettingsSheet settings={settings} onClose={() => setDialog('none')} />
      )}

      {dialog === 'menu' && (
        <Sheet title="Entrenamiento" onClose={() => setDialog('none')}>
          <ul className="divide-y divide-border">
            <li>
              <button
                type="button"
                onClick={() => {
                  if (isPaused) void resumeWorkout(workout.id);
                  else void pauseWorkout(workout.id);
                  setDialog('none');
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                {isPaused ? 'Reanudar entrenamiento' : 'Pausar entrenamiento'}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setDialog('note')}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Añadir nota
              </button>
            </li>
          </ul>
        </Sheet>
      )}

      {dialog === 'note' && (
        <Sheet title="Nota del entrenamiento" onClose={() => setDialog('none')}>
          <div className="space-y-3 p-4">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={4}
              placeholder="Cómo fue, cómo te sentiste, qué cambiar la próxima vez"
              className="w-full rounded-field border border-border bg-surface px-3 py-2 text-sub text-text outline-none placeholder:text-text-tertiary focus:border-accent"
            />
            <button
              type="button"
              onClick={() => {
                void updateWorkoutNotes(workout.id, note);
                setDialog('none');
              }}
              className="w-full rounded-button bg-accent px-4 py-3 text-sub font-semibold text-white"
            >
              Guardar la nota
            </button>
          </div>
        </Sheet>
      )}

      {dialog === 'discard' && (
        <ConfirmDialog
          title="¿Descartar este entrenamiento?"
          message="Se perderá todo lo registrado en esta sesión. No aparecerá en el historial y no se puede deshacer."
          confirmLabel="Descartar"
          cancelLabel="Seguir entrenando"
          destructive
          onConfirm={() => {
            void discardWorkout(workout.id);
            setDialog('none');
            navigate('/entrenar', { replace: true });
          }}
          onCancel={() => setDialog('none')}
        />
      )}
    </>
  );
}
