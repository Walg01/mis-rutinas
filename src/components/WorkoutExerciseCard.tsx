import { useState } from 'react';
import { MoreVertical } from 'lucide-react';
import MediaCircle from './MediaCircle';
import Sheet from './Sheet';
import RestPicker from './RestPicker';
import WorkoutSetTable from './WorkoutSetTable';
import { db } from '../db/db';
import { removeWorkoutExercise } from '../db/workouts';
import { setExerciseWeightUnit } from '../db/exercises';
import { effectiveUnit } from '../lib/sets';
import { supersetStripeClass, supersetTextClass } from '../lib/supersets';
import { formatMmSs } from '../lib/format';
import type { PreviousMap } from '../lib/preload';
import type { WorkoutExerciseDetail } from '../db/hooks';
import type { Unit, WorkoutSet } from '../db/schema';

interface Props {
  detail: WorkoutExerciseDetail;
  globalUnit: Unit;
  previous: PreviousMap;
  onOpenViewer: (exerciseId: string) => void;
  onSetCompleted: (detail: WorkoutExerciseDetail, set: WorkoutSet) => void;
}

/** One exercise inside the live workout — specification 7.9. */
export default function WorkoutExerciseCard({
  detail,
  globalUnit,
  previous,
  onOpenViewer,
  onSetCompleted,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [restOpen, setRestOpen] = useState(false);

  const { link, exercise, sets } = detail;
  const unit = effectiveUnit(exercise, globalUnit);

  return (
    <section id={`ejercicio-${link.id}`} className="flex scroll-mt-32 gap-2">
      {link.supersetColorIndex !== null && (
        <span
          className={['w-1 shrink-0 rounded-full', supersetStripeClass(link.supersetColorIndex)].join(' ')}
          aria-hidden="true"
        />
      )}

      <div className="min-w-0 flex-1 space-y-3">
        <header className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => exercise && onOpenViewer(exercise.id)}
            aria-label={`Ver imágenes de ${link.exerciseNameSnapshot}`}
          >
            <MediaCircle
              mediaId={exercise?.coverMediaId ?? null}
              size={44}
              name={link.exerciseNameSnapshot}
            />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold text-accent">
              {link.exerciseNameSnapshot}
            </p>
            {link.supersetLabel !== null && link.supersetColorIndex !== null && (
              <p
                className={['text-caption font-semibold', supersetTextClass(link.supersetColorIndex)].join(' ')}
              >
                Superserie {link.supersetLabel}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={`Opciones de ${link.exerciseNameSnapshot}`}
            className="flex size-11 items-center justify-center rounded-button text-text-secondary active:bg-surface-2"
          >
            <MoreVertical size={20} aria-hidden="true" />
          </button>
        </header>

        {link.notes.trim() !== '' && (
          <p className="rounded-field bg-surface px-3 py-2 text-caption text-text-secondary">
            {link.notes}
          </p>
        )}

        <button
          type="button"
          onClick={() => setRestOpen(true)}
          className="tabular flex min-h-11 w-full items-center justify-between rounded-field bg-surface px-3 text-sub text-accent"
        >
          <span className="text-text-secondary">Descanso</span>
          <span className="font-semibold">
            {link.restSeconds === null ? 'DESACTIVADO' : formatMmSs(link.restSeconds)}
          </span>
        </button>

        {exercise && (
          <WorkoutSetTable
            exercise={exercise}
            sets={sets}
            unit={unit}
            onToggleUnit={() => void setExerciseWeightUnit(exercise.id, unit === 'kg' ? 'lb' : 'kg')}
            previous={previous}
            onCompleted={(set) => onSetCompleted(detail, set)}
          />
        )}
      </div>

      {restOpen && (
        <RestPicker
          value={link.restSeconds}
          onChange={(seconds) => {
            // 9.2: changing the rest mid-workout affects this session only; the
            // routine itself is untouched.
            void db.workoutExercises.update(link.id, { restSeconds: seconds });
          }}
          onClose={() => setRestOpen(false)}
        />
      )}

      {menuOpen && (
        <Sheet title={link.exerciseNameSnapshot} onClose={() => setMenuOpen(false)}>
          <ul className="divide-y divide-border">
            <li>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setRestOpen(true);
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-text"
              >
                Cambiar descanso
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  void removeWorkoutExercise(link.id);
                  setMenuOpen(false);
                }}
                className="w-full px-4 py-3.5 text-left text-sub text-failure"
              >
                Quitar del entrenamiento
              </button>
            </li>
          </ul>
        </Sheet>
      )}
    </section>
  );
}
