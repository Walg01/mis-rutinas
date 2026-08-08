import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Images, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import FormHeader from './FormHeader';
import MediaCircle from './MediaCircle';
import Sheet from './Sheet';
import ConfirmDialog from './ConfirmDialog';
import {
  archiveExercise,
  countRoutinesUsing,
  createExercise,
  updateExercise,
  type ExerciseDraft,
} from '../db/exercises';
import { useEquipment, useExercise, useMuscleGroups } from '../db/hooks';
import {
  DEFAULT_LADDER_CONFIG,
  EXERCISE_TYPE_OPTIONS,
  formatLadderPreview,
} from '../lib/exerciseTypes';
import type { ExerciseType, LadderConfig } from '../db/schema';

const EMPTY_DRAFT: ExerciseDraft = {
  name: '',
  primaryMuscleGroupId: '',
  otherMuscleGroupIds: [],
  equipmentId: null,
  type: 'weight_reps',
  allowsPartials: false,
  isUnilateral: false,
  notes: '',
  ladderConfig: null,
};

interface Overlay {
  onSaved: (exerciseId: string) => void;
  onCancel: () => void;
}

/**
 * Section 7.5 — Crear / editar ejercicio.
 *
 * One form for both jobs: with an id in the URL it edits, without one it
 * creates. Images are managed on their own screen (7.8) and need a saved
 * exercise to attach to, so while creating, that link is replaced by a hint.
 *
 * With `overlay` it renders as a layer instead of a screen, always in create
 * mode. That is how the exercise picker offers "Crear": nothing reached from the
 * routine editor may navigate, because navigating unmounts the routine being
 * built and throws it away.
 */
export default function ExerciseForm({ overlay }: { overlay?: Overlay } = {}) {
  const params = useParams();
  const isOverlay = overlay !== undefined;
  // As a layer the form always creates, and it must ignore whatever id happens
  // to be in the URL of the screen underneath.
  const exerciseId = isOverlay ? undefined : params.exerciseId;
  const isEditing = exerciseId !== undefined;
  const navigate = useNavigate();

  const exercise = useExercise(exerciseId);
  const muscleGroups = useMuscleGroups();
  const equipment = useEquipment();

  const [draft, setDraft] = useState<ExerciseDraft>(EMPTY_DRAFT);
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOtherMuscles, setShowOtherMuscles] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ routineCount: number } | null>(null);

  // Fill the form once: from the stored exercise when editing, from the catalogs
  // when creating (preselecting the first muscle group saves a tap).
  useEffect(() => {
    if (hydrated) return;

    if (isEditing) {
      if (!exercise) return;
      setDraft({
        name: exercise.name,
        primaryMuscleGroupId: exercise.primaryMuscleGroupId,
        otherMuscleGroupIds: exercise.otherMuscleGroupIds,
        equipmentId: exercise.equipmentId,
        type: exercise.type,
        allowsPartials: exercise.allowsPartials,
        isUnilateral: exercise.isUnilateral,
        notes: exercise.notes,
        ladderConfig: exercise.ladderConfig,
      });
      setHydrated(true);
      return;
    }

    if (muscleGroups && muscleGroups.length > 0) {
      setDraft({ ...EMPTY_DRAFT, primaryMuscleGroupId: muscleGroups[0]!.id });
      setHydrated(true);
    }
  }, [hydrated, isEditing, exercise, muscleGroups]);

  const otherMuscleNames = useMemo(() => {
    const names = new Map((muscleGroups ?? []).map((group) => [group.id, group.name]));
    return draft.otherMuscleGroupIds
      .map((id) => names.get(id))
      .filter((name): name is string => name !== undefined);
  }, [draft.otherMuscleGroupIds, muscleGroups]);

  function patch(changes: Partial<ExerciseDraft>) {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function changeType(type: ExerciseType) {
    // The ladder settings only exist for ladders; entering the type creates them
    // with the defaults from 8.4, leaving it drops them.
    patch({
      type,
      ladderConfig:
        type === 'tempo_ladder' ? (draft.ladderConfig ?? { ...DEFAULT_LADDER_CONFIG }) : null,
    });
  }

  function patchLadder(changes: Partial<LadderConfig>) {
    const base = draft.ladderConfig ?? { ...DEFAULT_LADDER_CONFIG };
    patch({ ladderConfig: { ...base, ...changes } });
  }

  async function handleSave() {
    const name = draft.name.trim();
    if (name === '') {
      setError('Ponle un nombre al ejercicio.');
      return;
    }
    if (draft.primaryMuscleGroupId === '') {
      setError('Elige el grupo muscular principal.');
      return;
    }

    const clean: ExerciseDraft = { ...draft, name, notes: draft.notes.trim() };

    if (isEditing && exerciseId) {
      await updateExercise(exerciseId, clean);
      navigate(`/ejercicios/${exerciseId}`, { replace: true });
      return;
    }

    const newExerciseId = await createExercise(clean);
    if (overlay) {
      overlay.onSaved(newExerciseId);
      return;
    }
    navigate(`/ejercicios/${newExerciseId}`, { replace: true });
  }

  async function openDeleteConfirm() {
    if (!exerciseId) return;
    setConfirmDelete({ routineCount: await countRoutinesUsing(exerciseId) });
  }

  async function handleDelete() {
    if (!exerciseId) return;
    await archiveExercise(exerciseId);
    setConfirmDelete(null);
    navigate('/ejercicios', { replace: true });
  }

  if (isEditing && exercise === null) {
    return <MissingExercise />;
  }

  return (
    <Frame isOverlay={isOverlay}>
      <FormHeader
        title={isEditing ? 'Editar ejercicio' : 'Nuevo ejercicio'}
        onCancel={() => (overlay ? overlay.onCancel() : navigate(-1))}
        onSave={() => void handleSave()}
      />

      <div className="pb-safe space-y-6 px-4 pt-4">
        <div className="flex items-center gap-4">
          <MediaCircle
            mediaId={exercise?.coverMediaId ?? null}
            size={96}
            name={draft.name || 'Ejercicio'}
          />
          {isEditing && exerciseId ? (
            <Link
              to={`/ejercicios/${exerciseId}/imagenes`}
              className="flex items-center gap-2 text-sub font-semibold text-accent"
            >
              <Images size={18} aria-hidden="true" />
              Gestionar imágenes
            </Link>
          ) : (
            <p className="text-caption text-text-tertiary">
              Guarda el ejercicio y podrás añadirle hasta 5 imágenes.
            </p>
          )}
        </div>

        <Field label="Nombre">
          <input
            type="text"
            value={draft.name}
            onChange={(event) => patch({ name: event.target.value })}
            placeholder="Press de banca"
            className="h-11 w-full rounded-field border border-border bg-surface px-3 text-body text-text outline-none placeholder:text-text-tertiary focus:border-accent"
          />
        </Field>

        <Field label="Grupo muscular principal">
          <SelectBox
            value={draft.primaryMuscleGroupId}
            onChange={(value) => patch({ primaryMuscleGroupId: value })}
          >
            {(muscleGroups ?? []).map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </SelectBox>
        </Field>

        <Field label="Otros músculos (opcional)">
          <button
            type="button"
            onClick={() => setShowOtherMuscles(true)}
            className="flex min-h-11 w-full items-center rounded-field border border-border bg-surface px-3 py-2 text-left text-sub text-text"
          >
            {otherMuscleNames.length > 0 ? (
              otherMuscleNames.join(' · ')
            ) : (
              <span className="text-text-tertiary">Ninguno</span>
            )}
          </button>
        </Field>

        <Field label="Equipamiento">
          <SelectBox
            value={draft.equipmentId ?? ''}
            onChange={(value) => patch({ equipmentId: value === '' ? null : value })}
          >
            <option value="">Sin equipamiento</option>
            {(equipment ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectBox>
        </Field>

        <Field label="Tipo de ejercicio">
          <SelectBox value={draft.type} onChange={(value) => changeType(value as ExerciseType)}>
            {EXERCISE_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectBox>
          <p className="mt-1 text-caption text-text-tertiary">
            {EXERCISE_TYPE_OPTIONS.find((option) => option.value === draft.type)?.hint}
          </p>
        </Field>

        {draft.type === 'tempo_ladder' && (
          <LadderFields
            config={draft.ladderConfig ?? DEFAULT_LADDER_CONFIG}
            onChange={patchLadder}
          />
        )}

        <div className="space-y-3">
          <CheckboxRow
            label="Permite repeticiones parciales"
            hint="Añade la columna P a la tabla de series."
            checked={draft.allowsPartials}
            onChange={(checked) => patch({ allowsPartials: checked })}
          />
          <CheckboxRow
            label="Ejercicio unilateral (registrar por lado)"
            hint="Cada serie se desdobla en izquierda y derecha al entrenar."
            checked={draft.isUnilateral}
            onChange={(checked) => patch({ isUnilateral: checked })}
          />
        </div>

        <Field label="Notas técnicas">
          <textarea
            value={draft.notes}
            onChange={(event) => patch({ notes: event.target.value })}
            rows={3}
            placeholder="Codos pegados, bajar hasta el pecho..."
            className="w-full rounded-field border border-border bg-surface px-3 py-2 text-sub text-text outline-none placeholder:text-text-tertiary focus:border-accent"
          />
        </Field>

        {error && <p className="text-sub font-semibold text-failure">{error}</p>}

        {isEditing && (
          <button
            type="button"
            onClick={() => void openDeleteConfirm()}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-button border border-failure px-4 py-3 text-sub font-semibold text-failure"
          >
            <Trash2 size={18} aria-hidden="true" />
            Borrar ejercicio
          </button>
        )}
      </div>

      {showOtherMuscles && (
        <Sheet title="Otros músculos" onClose={() => setShowOtherMuscles(false)}>
          <ul className="divide-y divide-border">
            {(muscleGroups ?? [])
              .filter((group) => group.id !== draft.primaryMuscleGroupId)
              .map((group) => {
                const checked = draft.otherMuscleGroupIds.includes(group.id);
                return (
                  <li key={group.id}>
                    <button
                      type="button"
                      onClick={() =>
                        patch({
                          otherMuscleGroupIds: checked
                            ? draft.otherMuscleGroupIds.filter((id) => id !== group.id)
                            : [...draft.otherMuscleGroupIds, group.id],
                        })
                      }
                      className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                    >
                      <span className={checked ? 'text-sub font-semibold text-accent' : 'text-sub text-text'}>
                        {group.name}
                      </span>
                      <span
                        className={[
                          'flex size-6 items-center justify-center rounded-md border',
                          checked ? 'border-accent bg-accent text-white' : 'border-border',
                        ].join(' ')}
                        aria-hidden="true"
                      >
                        {checked ? '✓' : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </Sheet>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="¿Borrar este ejercicio?"
          message={
            confirmDelete.routineCount > 0
              ? `Este ejercicio está en ${confirmDelete.routineCount} ${
                  confirmDelete.routineCount === 1 ? 'rutina' : 'rutinas'
                }. Al borrarlo se quitará de ellas. Tu historial no se pierde.`
              : 'Desaparecerá de la biblioteca. Tu historial no se pierde y puedes restaurarlo desde Ajustes → Ejercicios archivados.'
          }
          confirmLabel="Borrar"
          destructive
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </Frame>
  );
}

/**
 * As a screen it is just the page; as a layer it is a full-height sheet with its
 * own scroll, sized with `layer-full` so Android's address bar cannot clip the
 * bottom of the form (section 6).
 */
function Frame({ isOverlay, children }: { isOverlay: boolean; children: ReactNode }) {
  if (!isOverlay) return <>{children}</>;

  return (
    <div className="layer-full z-40 flex flex-col bg-bg">
      <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </div>
  );
}

function MissingExercise() {
  return (
    <div className="px-4 pt-10">
      <p className="text-sub text-text-secondary">
        Ese ejercicio ya no existe. Vuelve a la lista de ejercicios.
      </p>
      <Link to="/ejercicios" className="mt-3 inline-block text-sub font-semibold text-accent">
        Ir a Ejercicios
      </Link>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-caption font-semibold tracking-wide text-text-secondary uppercase">
        {label}
      </span>
      {children}
    </label>
  );
}

function SelectBox({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-11 w-full rounded-field border border-border bg-surface px-3 text-sub text-text outline-none focus:border-accent"
    >
      {children}
    </select>
  );
}

function CheckboxRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-start gap-3 rounded-card border border-border bg-surface px-3 py-3 text-left"
    >
      <span
        className={[
          'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border text-sm',
          checked ? 'border-accent bg-accent text-white' : 'border-border bg-bg',
        ].join(' ')}
        aria-hidden="true"
      >
        {checked ? '✓' : ''}
      </span>
      <span>
        <span className="block text-sub text-text">{label}</span>
        <span className="block text-caption text-text-tertiary">{hint}</span>
      </span>
    </button>
  );
}

/** Section 8.4 — the ladder settings plus the live preview of the sequence. */
function LadderFields({
  config,
  onChange,
}: {
  config: LadderConfig;
  onChange: (changes: Partial<LadderConfig>) => void;
}) {
  return (
    <section className="space-y-3 rounded-card border border-border bg-surface p-3">
      <h2 className="text-caption font-semibold tracking-wide text-text-secondary uppercase">
        Escalera de tempo
      </h2>

      <div className="flex gap-2">
        <NumberField
          label="Inicio"
          value={config.startSeconds}
          onChange={(startSeconds) => onChange({ startSeconds })}
        />
        <NumberField
          label="Pico"
          value={config.peakSeconds}
          onChange={(peakSeconds) => onChange({ peakSeconds })}
        />
        <NumberField label="Paso" value={config.step} onChange={(step) => onChange({ step })} />
      </div>

      <CheckboxRow
        label="Repetir el pico"
        hint="Con el pico repetido la escalera tiene una ronda más."
        checked={config.repeatPeak}
        onChange={(repeatPeak) => onChange({ repeatPeak })}
      />

      <div>
        <p className="text-caption font-semibold tracking-wide text-text-secondary uppercase">
          Vista previa
        </p>
        <p className="tabular mt-1 text-sub text-text">{formatLadderPreview(config)}</p>
      </div>
    </section>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex-1">
      <span className="mb-1 block text-caption text-text-secondary">{label}</span>
      <input
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(event) => {
          const parsed = Number.parseInt(event.target.value, 10);
          onChange(Number.isNaN(parsed) ? 1 : Math.max(1, parsed));
        }}
        className="h-11 w-full rounded-field border border-border bg-bg px-3 text-body font-semibold text-text outline-none focus:border-accent"
      />
    </label>
  );
}
