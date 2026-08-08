import { useState } from 'react';

interface Props {
  title: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}

/** A one-field dialog, for naming and renaming folders (7.2). */
export default function PromptDialog({
  title,
  label,
  initialValue = '',
  placeholder = '',
  confirmLabel = 'Guardar',
  onConfirm,
  onCancel,
}: Props) {
  const [value, setValue] = useState(initialValue);
  const trimmed = value.trim();

  return (
    <div className="layer-full z-50 flex items-center justify-center px-6">
      <button
        type="button"
        aria-label="Cancelar"
        className="absolute inset-0 bg-black/40"
        onClick={onCancel}
      />

      <div role="dialog" aria-modal="true" aria-label={title} className="relative w-full max-w-sm rounded-card bg-bg p-5">
        <h2 className="text-body font-semibold text-text">{title}</h2>

        <label className="mt-3 block">
          <span className="mb-1.5 block text-caption text-text-secondary">{label}</span>
          <input
            type="text"
            value={value}
            autoFocus
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && trimmed !== '') onConfirm(trimmed);
            }}
            placeholder={placeholder}
            className="h-11 w-full rounded-field border border-border bg-surface px-3 text-body text-text outline-none placeholder:text-text-tertiary focus:border-accent"
          />
        </label>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-button border border-border px-4 py-3 text-sub font-semibold text-text"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={trimmed === ''}
            onClick={() => onConfirm(trimmed)}
            className="flex-1 rounded-button bg-accent px-4 py-3 text-sub font-semibold text-white disabled:bg-surface-2 disabled:text-text-tertiary"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
