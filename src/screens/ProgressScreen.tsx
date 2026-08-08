import { useMemo, useState } from 'react';
import { ChartLine, History } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ScreenHeader from '../components/ScreenHeader';
import EmptyState from '../components/EmptyState';
import ChartCard from '../components/ChartCard';
import RangeChips from '../components/RangeChips';
import Heatmap from '../components/Heatmap';
import { useMuscleGroups, useProgressData, useSettings } from '../db/hooks';
import {
  inRange,
  sessionPoints,
  setsByMuscleGroup,
  weeklyCounts,
  type Range,
} from '../lib/charts';
import { kgToDisplay } from '../lib/units';

/** Section 12: `--accent`, 2px, no heavy grid. */
const ACCENT = 'var(--color-accent)';
const AXIS = { stroke: 'var(--color-text-tertiary)', fontSize: 11 };

/**
 * Section 7.11 — Progreso.
 *
 * The four global charts plus the heat map. They are ALWAYS in the global unit
 * from Ajustes, never in whatever unit an individual exercise is typed in (8.9).
 */
export default function ProgressScreen() {
  const data = useProgressData();
  const settings = useSettings();
  const muscleGroups = useMuscleGroups();
  const [range, setRange] = useState<Range>('3M');

  const muscleName = useMemo(
    () => new Map((muscleGroups ?? []).map((group) => [group.id, group.name])),
    [muscleGroups],
  );

  const inWindow = useMemo(
    () => (data?.workouts ?? []).filter((workout) => inRange(workout.startedAt, range)),
    [data, range],
  );

  const points = useMemo(() => {
    const unit = settings?.unit ?? 'kg';
    return sessionPoints(inWindow).map((point) => ({
      ...point,
      volume: Math.round(kgToDisplay(point.volumeKg, unit)),
    }));
  }, [inWindow, settings?.unit]);

  const weeks = useMemo(() => weeklyCounts(data?.workouts ?? [], range), [data, range]);

  const muscles = useMemo(() => {
    if (!data) return [];
    const ids = new Set(inWindow.map((workout) => workout.id));
    const links = [...data.linkById.values()].filter((link) => ids.has(link.workoutId));
    const linkIds = new Set(links.map((link) => link.id));
    return setsByMuscleGroup(
      data.sets.filter((set) => linkIds.has(set.workoutExerciseId)),
      data.linkById,
      data.exerciseById,
      muscleName,
    );
  }, [data, inWindow, muscleName]);

  if (data === undefined || settings === undefined) return null;

  const unitLabel = settings.unit;
  const hasHistory = data.workouts.length > 0;
  const enough = points.length >= 2;

  return (
    <>
      <ScreenHeader
        title="Progreso"
        action={
          <Link
            to="/historial"
            className="flex h-11 items-center gap-1.5 rounded-button border border-border px-3 text-sub font-semibold text-accent"
          >
            <History size={16} aria-hidden="true" />
            Historial
          </Link>
        }
      />

      {!hasHistory ? (
        <div className="px-4">
          <EmptyState
            Icon={ChartLine}
            text="Registra al menos 2 entrenamientos para ver tu progreso."
          />
        </div>
      ) : (
        <div className="space-y-4 px-4">
          <RangeChips value={range} onChange={setRange} />

          <ChartCard title="Volumen por sesión" subtitle={unitLabel} hasEnoughData={enough}>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
                <CartesianGrid vertical={false} stroke="var(--color-surface-2)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} minTickGap={16} />
                <YAxis tickLine={false} axisLine={false} tick={AXIS} width={44} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid var(--color-border)' }}
                  formatter={(value) => [`${value} ${unitLabel}`, 'Volumen']}
                />
                <Bar dataKey="volume" fill={ACCENT} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Duración por sesión" subtitle="minutos" hasEnoughData={enough}>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={points} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid vertical={false} stroke="var(--color-surface-2)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} minTickGap={16} />
                <YAxis tickLine={false} axisLine={false} tick={AXIS} width={44} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid var(--color-border)' }}
                  formatter={(value) => [`${value} min`, 'Duración']}
                />
                <Line
                  type="monotone"
                  dataKey="minutes"
                  stroke={ACCENT}
                  strokeWidth={2}
                  dot={{ r: 3, fill: ACCENT }}
                />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Entrenamientos por semana" hasEnoughData={weeks.length >= 2}>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={weeks} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                <CartesianGrid vertical={false} stroke="var(--color-surface-2)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} minTickGap={16} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS} width={36} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid var(--color-border)' }}
                  formatter={(value) => [String(value), 'Entrenamientos']}
                />
                <Bar dataKey="workouts" fill={ACCENT} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard
            title="Series por grupo muscular"
            subtitle="del rango elegido"
            hasEnoughData={muscles.length > 0}
          >
            <ResponsiveContainer width="100%" height={Math.max(140, muscles.length * 28)}>
              <BarChart
                data={muscles}
                layout="vertical"
                margin={{ top: 0, right: 12, bottom: 0, left: 8 }}
              >
                <CartesianGrid horizontal={false} stroke="var(--color-surface-2)" />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS} />
                <YAxis
                  type="category"
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tick={AXIS}
                  width={96}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid var(--color-border)' }}
                  formatter={(value) => [String(value), 'Series']}
                />
                <Bar dataKey="sets" fill={ACCENT} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Constancia" subtitle="últimas 26 semanas" hasEnoughData>
            <Heatmap workouts={data.workouts} />
          </ChartCard>
        </div>
      )}
    </>
  );
}
