import { useLocation } from 'react-router-dom';
import WorkoutBar from './WorkoutBar';
import RestBar from './RestBar';
import { useActiveWorkout, useSettings } from '../db/hooks';

/**
 * The two bars that belong to a session in progress, mounted once above the
 * router so they survive every navigation.
 *
 * Why here and not inside a screen: the rest alarm has to go off wherever the
 * user happens to be — reading Progreso, or looking at an exercise — and the
 * minimized bar has to show on all three tabs (7.1). Mounted inside a screen,
 * both would die the moment you navigated away.
 */
export default function ActiveWorkoutLayer() {
  const workout = useActiveWorkout();
  const settings = useSettings();
  const location = useLocation();

  if (!workout || !settings) return null;

  // On the workout screen itself the minimized bar would be redundant.
  const onWorkoutScreen = location.pathname.startsWith('/entrenamiento');

  return (
    <>
      {!onWorkoutScreen && <WorkoutBar workout={workout} />}
      <RestBar workout={workout} settings={settings} />
    </>
  );
}
