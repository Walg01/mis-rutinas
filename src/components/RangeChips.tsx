import { RANGES, type Range } from '../lib/charts';

interface Props {
  value: Range;
  onChange: (range: Range) => void;
}

/** The range selector at the top of Progreso — specification 7.11. */
export default function RangeChips({ value, onChange }: Props) {
  return (
    <div className="flex gap-2" role="group" aria-label="Rango de fechas">
      {RANGES.map((range) => {
        const isActive = range.value === value;
        return (
          <button
            key={range.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(range.value)}
            className={[
              'min-h-11 flex-1 rounded-button border text-caption font-semibold',
              isActive
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-bg text-text-secondary',
            ].join(' ')}
          >
            {range.label}
          </button>
        );
      })}
    </div>
  );
}
