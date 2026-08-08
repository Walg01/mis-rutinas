import { useState } from 'react';
import { Archive } from 'lucide-react';
import ScreenHeader from '../components/ScreenHeader';
import EmptyState from '../components/EmptyState';
import MediaCircle from '../components/MediaCircle';
import ConfirmDialog from '../components/ConfirmDialog';
import { deleteExerciseForever, restoreExercise } from '../db/exercises';
import { useArchivedExercises } from '../db/hooks';

/**
 * Section 7.5 — "Ejercicios archivados", reached from Ajustes.
 *
 * Restoring puts the exercise back in the library. Deleting for good is the only
 * action in the app that destroys images (section 10), so it asks first.
 */
export default function ArchivedExercisesScreen() {
  const archived = useArchivedExercises();
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const target = archived?.find((exercise) => exercise.id === confirmId) ?? null;

  return (
    <>
      <ScreenHeader
        title="Ejercicios archivados"
        backTo="/ajustes"
        backLabel="Volver a Ajustes"
      />

      <div className="space-y-4 px-4">
        {archived === undefined ? null : archived.length === 0 ? (
          <EmptyState
            Icon={Archive}
            text="No tienes ejercicios archivados. Los que borres aparecerán aquí."
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
            {archived.map((exercise) => (
              <li key={exercise.id} className="flex items-center gap-3 bg-bg px-3 py-2">
                <MediaCircle mediaId={exercise.coverMediaId} size={44} name={exercise.name} />
                <p className="min-w-0 flex-1 truncate text-sub text-text">{exercise.name}</p>
                <button
                  type="button"
                  onClick={() => void restoreExercise(exercise.id)}
                  className="min-h-11 rounded-button px-2 text-caption font-semibold text-accent"
                >
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmId(exercise.id)}
                  className="min-h-11 rounded-button px-2 text-caption font-semibold text-failure"
                >
                  Eliminar
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="text-caption text-text-tertiary">
          Al restaurar, el ejercicio vuelve a la biblioteca. Al eliminarlo definitivamente se
          borran también sus imágenes; tu historial de entrenamientos no se pierde.
        </p>
      </div>

      {target && (
        <ConfirmDialog
          title={`¿Eliminar «${target.name}» para siempre?`}
          message="Se borrarán también sus imágenes. Tu historial no se pierde, pero el ejercicio no se podrá recuperar."
          confirmLabel="Eliminar"
          destructive
          onConfirm={() => {
            void deleteExerciseForever(target.id);
            setConfirmId(null);
          }}
          onCancel={() => setConfirmId(null)}
        />
      )}
    </>
  );
}
