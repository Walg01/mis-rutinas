import { useMemo } from 'react';
import { Trophy } from 'lucide-react';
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
import ChartCard from './ChartCard';
import { useExerciseSessions, usePersonalRecords, useSettings } from '../db/hooks';
import { exerciseChartsFor, exercisePoints } from '../lib/charts';
import { mainMetric } from '../lib/volume';
import { recordLabel } from '../db/records';
import { formatMmSs } from '../lib/format';
import { formatWeight, kgToDisplay } from '../lib/units';
import type { Exercise } from '../db/schema';

const ACCENT = 'var(--color-accent)';
const PR = 'var(--color-pr)';
const AXIS = { stroke: 'var(--color-text-tertiary)', fontSize: 11 };

interface Props {
  exercise: Exercise;
}

/**
 * Charts 6, 7 and 8 plus the personal records — specification 12 and 8.7.
 *
 * Chart 8 is mandatory for EVERY type (8.6.bis): a plank shows total time, pull
 * ups show reps. No exercise is ever left with a flat zero volume chart.
 */
export default function ExerciseProgress({ exercise }: Props) {
  const sessions = useExerciseSessions(exercise.id);
  const records = usePersonalRecords(exercise.id);
  const settings = useSettings();

  const metric = mainMetric(exercise.type);
  const charts = exerciseChartsFor(exercise);
  const unit = settings?.unit ?? 'kg';

  const points = useMemo(() => {
    if (!sessions) return [];
    return exercisePoints(exercise, sessions, settings?.countWarmupInVolume ?? true).map((point) => ({
      ...point,
      weight: point.bestWeightKg === null ? null : round(kgToDisplay(point.bestWeightKg, unit)),
      oneRm: point.best1rm === null ? null : round(kgToDisplay(point.best1rm, unit)),
      metricShown: metric.kind === 'volume' ? round(kgToDisplay(point.metric, unit)) : point.metric,
    }));
  }, [sessions, exercise, settings?.countWarmupInVolume, unit, metric.kind]);

  if (sessions === undefined || settings === undefined) return null;

  const enough = points.length >= 2;

  return (
    <div className="space-y-4">
      {(records ?? []).length > 0 && (
        <section>
          <h2 className="mb-2 text-caption font-semibold tracking-wide text-text-secondary uppercase">
            Récords personales
          </h2>
          <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
            {(records ?? []).map((record) => (
              <li key={record.id} className="flex items-center gap-3 bg-surface px-4 py-3">
                <Trophy size={18} className="shrink-0 text-pr" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-sub text-text-secondary">
                  {recordLabel(record.kind)}
                </span>
                <span className="tabular shrink-0 text-sub font-semibold text-text">
                  {record.kind === 'max_reps'
                    ? `${record.value} reps${record.atWeightKg !== null ? ` · ${formatWeight(record.atWeightKg, unit)}` : ''}`
                    : formatWeight(record.value, unit)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {charts.weight && (
        <ChartCard title="Mejor peso por sesión" subtitle={unit} hasEnoughData={enough}>
          <ResponsiveContainer width="100%" height={170}>
            <LineChart data={points} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid vertical={false} stroke="var(--color-surface-2)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} tick={AXIS} width={44} />
              <Tooltip
                contentStyle={{ borderRadius: 12, border: '1px solid var(--color-border)' }}
                formatter={(value) => [`${value} ${unit}`, 'Mejor peso']}
              />
              <Line
                type="monotone"
                dataKey="weight"
                stroke={ACCENT}
                strokeWidth={2}
                connectNulls
                // Section 12: dots only on records, in --pr.
                dot={(props) => <RecordDot {...props} />}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      {charts.oneRm && (
        <ChartCard title="1RM estimado" subtitle={`${unit} · fórmula de Epley`} hasEnoughData={enough}>
          <ResponsiveContainer width="100%" height={170}>
            <LineChart data={points} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid vertical={false} stroke="var(--color-surface-2)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} tick={AXIS} width={44} />
              <Tooltip
                contentStyle={{ borderRadius: 12, border: '1px solid var(--color-border)' }}
                formatter={(value) => [`${value} ${unit}`, '1RM estimado']}
              />
              <Line type="monotone" dataKey="oneRm" stroke={ACCENT} strokeWidth={2} connectNulls dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      <ChartCard
        title={`${metric.label} por sesión`}
        subtitle={metric.kind === 'volume' ? unit : undefined}
        hasEnoughData={enough}
      >
        <ResponsiveContainer width="100%" height={170}>
          <BarChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="var(--color-surface-2)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} minTickGap={16} />
            <YAxis tickLine={false} axisLine={false} tick={AXIS} width={44} />
            <Tooltip
              contentStyle={{ borderRadius: 12, border: '1px solid var(--color-border)' }}
              formatter={(value) => [
                metric.kind === 'seconds' ? formatMmSs(Number(value)) : String(value),
                metric.label,
              ]}
            />
            <Bar dataKey="metricShown" fill={ACCENT} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/** A dot only where a record was set (12). */
function RecordDot(props: { cx?: number; cy?: number; payload?: { isRecord?: boolean } }) {
  const { cx, cy, payload } = props;
  if (cx === undefined || cy === undefined || !payload?.isRecord) return <g />;
  return <circle cx={cx} cy={cy} r={4} fill={PR} stroke="var(--color-bg)" strokeWidth={1.5} />;
}
