import { useParams } from 'react-router-dom';
import ExerciseDetail from '../components/ExerciseDetail';

/**
 * The route wrapper around `ExerciseDetail` — specification 7.6.
 *
 * The exercise picker mounts the same component as a layer instead, so that
 * looking a movement up mid-routine does not navigate away from the routine.
 */
export default function ExerciseDetailScreen() {
  const { exerciseId } = useParams();
  return <ExerciseDetail exerciseId={exerciseId} />;
}
