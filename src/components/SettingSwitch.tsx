import { Play } from 'lucide-react';

interface Props {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /**
   * When present, a "Probar" button appears next to the switch. It fires the
   * real thing so the user can tell whether it works without having to start a
   * workout to find out.
   */
  onTest?: () => void;
}

/** One switch row of Ajustes (7.13). */
export default function SettingSwitch({ label, hint, checked, onChange, onTest }: Props) {
  return (
    <div className="flex items-center gap-2 bg-surface px-4 py-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sub text-text">{label}</span>
          {hint && <span className="block text-caption text-text-tertiary">{hint}</span>}
        </span>

        <span
          className={[
            'relative h-7 w-12 shrink-0 rounded-full transition-colors',
            checked ? 'bg-accent' : 'bg-surface-2',
          ].join(' ')}
          aria-hidden="true"
        >
          <span
            className={[
              'absolute top-0.5 size-6 rounded-full bg-white shadow transition-[left]',
              checked ? 'left-[1.375rem]' : 'left-0.5',
            ].join(' ')}
          />
        </span>
      </button>

      {onTest && (
        <button
          type="button"
          onClick={onTest}
          aria-label={`Probar ${label}`}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-button border border-border px-3 text-caption font-semibold text-accent active:bg-accent-soft"
        >
          <Play size={14} aria-hidden="true" />
          Probar
        </button>
      )}
    </div>
  );
}
