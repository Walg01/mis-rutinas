import { useState } from 'react';
import Sheet from './Sheet';
import { formatMmSs } from '../lib/format';

interface Props {
  /** Current rest in seconds, or null for DESACTIVADO (9.2). */
  value: number | null;
  onChange: (seconds: number | null) => void;
  onClose: () => void;
}

/** The shortcuts from section 9.2. */
const PRESETS = [30, 60, 90, 120, 180];

const MINUTES = Array.from({ length: 11 }, (_, index) => index);
const SECONDS = Array.from({ length: 12 }, (_, index) => index * 5);

/**
 * Rest time picker — specification 9.2.
 *
 * Minutes and seconds are native `<select>`s: on Android those open the system
 * wheel, which is the same gesture the spec asks for and is far easier to hit
 * with wet hands than anything drawn in HTML.
 */
export default function RestPicker({ value, onChange, onClose }: Props) {
  const [minutes, setMinutes] = useState(Math.floor((value ?? 90) / 60));
  const [seconds, setSeconds] = useState(Math.round(((value ?? 90) % 60) / 5) * 5);

  const total = minutes * 60 + seconds;

  return (
    <Sheet title="Descanso" onClose={onClose}>
      <div className="space-y-5 p-4">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                onChange(preset);
                onClose();
              }}
              className={[
                'tabular min-h-11 flex-1 rounded-button border px-3 text-sub font-semibold',
                value === preset
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border bg-bg text-text',
              ].join(' ')}
            >
              {formatMmSs(preset)}
            </button>
          ))}
        </div>

        <div className="flex items-end gap-2">
          <label className="flex-1">
            <span className="mb-1 block text-caption text-text-secondary">Minutos</span>
            <select
              value={minutes}
              onChange={(event) => setMinutes(Number(event.target.value))}
              className="tabular h-12 w-full rounded-field border border-border bg-surface px-3 text-body text-text"
            >
              {MINUTES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <span className="pb-3 text-title font-bold text-text-tertiary">:</span>

          <label className="flex-1">
            <span className="mb-1 block text-caption text-text-secondary">Segundos</span>
            <select
              value={seconds}
              onChange={(event) => setSeconds(Number(event.target.value))}
              className="tabular h-12 w-full rounded-field border border-border bg-surface px-3 text-body text-text"
            >
              {SECONDS.map((option) => (
                <option key={option} value={option}>
                  {String(option).padStart(2, '0')}
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          onClick={() => {
            onChange(total === 0 ? null : total);
            onClose();
          }}
          className="w-full rounded-button bg-accent px-4 py-3.5 text-body font-semibold text-white"
        >
          Usar {formatMmSs(total)}
        </button>

        <button
          type="button"
          onClick={() => {
            onChange(null);
            onClose();
          }}
          className="w-full rounded-button border border-border px-4 py-3 text-sub font-semibold text-text-secondary"
        >
          Desactivar el descanso
        </button>
      </div>
    </Sheet>
  );
}
