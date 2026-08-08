import { Suspense, lazy, useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import HomeScreen from './screens/HomeScreen';
import TrainScreen from './screens/TrainScreen';
/**
 * Progreso is loaded on demand: the charting library is by far the heaviest
 * dependency in the app, and it has no business slowing down the screen the user
 * actually opens at the gym.
 */
const ProgressScreen = lazy(() => import('./screens/ProgressScreen'));
import SettingsScreen from './screens/SettingsScreen';
import ExerciseLibraryScreen from './screens/ExerciseLibraryScreen';
import ExerciseFormScreen from './screens/ExerciseFormScreen';
import ExerciseDetailScreen from './screens/ExerciseDetailScreen';
import ExerciseMediaScreen from './screens/ExerciseMediaScreen';
import ArchivedExercisesScreen from './screens/ArchivedExercisesScreen';
import ImageViewerScreen from './screens/ImageViewerScreen';
import RoutineFormScreen from './screens/RoutineFormScreen';
import WorkoutScreen from './screens/WorkoutScreen';
import WorkoutSummaryScreen from './screens/WorkoutSummaryScreen';
import ActiveWorkoutLayer from './components/ActiveWorkoutLayer';
import HistoryScreen from './screens/HistoryScreen';
import SessionDetailScreen from './screens/SessionDetailScreen';
import BackupScreen from './screens/BackupScreen';
import { seedDatabase } from './db/seed';

type StartupState =
  | { phase: 'loading' }
  | { phase: 'ready' }
  | { phase: 'error'; detail: string };

/**
 * HashRouter, never BrowserRouter: GitHub Pages serves static files only and
 * would answer 404 to any deep link without the `#` (specification section 14).
 */
export default function App() {
  const [startup, setStartup] = useState<StartupState>({ phase: 'loading' });

  useEffect(() => {
    let cancelled = false;

    seedDatabase().then(
      () => {
        if (!cancelled) setStartup({ phase: 'ready' });
      },
      (error: unknown) => {
        if (cancelled) return;
        const detail = error instanceof Error ? error.message : String(error);
        setStartup({ phase: 'error', detail });
      },
    );

    return () => {
      cancelled = true;
    };
  }, []);

  // IndexedDB answers in milliseconds locally; a spinner here would only flash.
  if (startup.phase === 'loading') return null;

  if (startup.phase === 'error') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-screen-sm flex-col justify-center gap-3 px-6">
        <h1 className="text-title font-bold text-text">
          No se pudo abrir la base de datos
        </h1>
        <p className="text-sub text-text-secondary">
          La app guarda todo en el almacenamiento del navegador. Si estás en una
          ventana de incógnito, ábrela en una pestaña normal. Si no, cierra la
          pestaña y vuelve a entrar.
        </p>
        <p className="text-caption text-text-tertiary">Detalle técnico: {startup.detail}</p>
      </main>
    );
  }

  return (
    <HashRouter>
      {/*
        Mounted above the routes on purpose: the minimized workout bar has to
        show on all three tabs, and the rest alarm has to go off wherever the
        user is standing (7.1, 9.2).
      */}
      <ActiveWorkoutLayer />

      <Routes>
        {/*
          The viewer sits OUTSIDE the layout: it is full screen with no tab bar,
          and being a route of its own means Android's back button closes it
          (specification 7.7).
        */}
        <Route path="/ejercicios/:exerciseId/visor" element={<ImageViewerScreen />} />

        {/* The live workout is full screen: no tab bar under a set in progress. */}
        <Route path="/entrenamiento" element={<WorkoutScreen />} />
        <Route path="/entrenamiento/resumen" element={<WorkoutSummaryScreen />} />

        <Route element={<AppLayout />}>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/entrenar" element={<TrainScreen />} />
          <Route
            path="/progreso"
            element={
              <Suspense fallback={<p className="px-4 pt-10 text-sub text-text-secondary">Cargando las gráficas…</p>}>
                <ProgressScreen />
              </Suspense>
            }
          />
          <Route path="/ajustes" element={<SettingsScreen />} />
          <Route path="/ajustes/archivados" element={<ArchivedExercisesScreen />} />
          <Route path="/ajustes/copia" element={<BackupScreen />} />
          <Route path="/historial" element={<HistoryScreen />} />
          <Route path="/historial/:workoutId" element={<SessionDetailScreen />} />
          <Route path="/ejercicios" element={<ExerciseLibraryScreen />} />
          <Route path="/ejercicios/nuevo" element={<ExerciseFormScreen />} />
          <Route path="/ejercicios/:exerciseId" element={<ExerciseDetailScreen />} />
          <Route path="/ejercicios/:exerciseId/editar" element={<ExerciseFormScreen />} />
          <Route path="/ejercicios/:exerciseId/imagenes" element={<ExerciseMediaScreen />} />
          <Route path="/rutinas/nueva" element={<RoutineFormScreen />} />
          <Route path="/rutinas/:routineId" element={<RoutineFormScreen />} />
          {/* Any unknown address falls back to Inicio instead of a blank page. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
