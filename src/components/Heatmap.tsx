import { heatmapCells } from '../lib/charts';
import { formatShortDate } from '../lib/format';
import type { Workout } from '../db/schema';

interface Props {
  workouts: Workout[];
}

const WEEKS = 26;

/**
 * The consistency heat map — specification 7.11 and chart 5 of section 12.
 *
 * Read-only by design: nothing can be scheduled on it. It answers one question,
 * "have I been showing up?", and the darker the square the more volume that day.
 */
export default function Heatmap({ workouts }: Props) {
  const cells = heatmapCells(workouts, WEEKS);
  const max = Math.max(...cells.map((cell) => cell.volumeKg), 1);

  return (
    <div className="overflow-x-auto">
      <div
        className="grid w-max grid-flow-col gap-1"
        style={{ gridTemplateRows: 'repeat(7, 12px)' }}
        role="img"
        aria-label={`Constancia de las últimas ${WEEKS} semanas`}
      >
        {cells.map((cell) => {
          // Four steps rather than a continuous gradient: at 12px a smooth ramp
          // is indistinguishable, and steps make "more than last week" readable.
          const intensity =
            cell.volumeKg === 0 ? 0 : cell.volumeKg / max > 0.66 ? 3 : cell.volumeKg / max > 0.33 ? 2 : 1;

          return (
            <span
              key={cell.day}
              title={`${formatShortDate(cell.day)}${cell.volumeKg > 0 ? ' · entrenado' : ''}`}
              className={[
                'size-3 rounded-[3px]',
                intensity === 0
                  ? 'bg-surface-2'
                  : intensity === 1
                    ? 'bg-accent/30'
                    : intensity === 2
                      ? 'bg-accent/60'
                      : 'bg-accent',
              ].join(' ')}
            />
          );
        })}
      </div>
    </div>
  );
}
