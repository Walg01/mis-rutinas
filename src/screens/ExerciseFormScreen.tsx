import ExerciseForm from '../components/ExerciseForm';

/**
 * The route wrapper around `ExerciseForm` — specification 7.5.
 *
 * The exercise picker mounts the same component as a layer to create an exercise
 * without leaving the routine that is being built.
 */
export default function ExerciseFormScreen() {
  return <ExerciseForm />;
}
