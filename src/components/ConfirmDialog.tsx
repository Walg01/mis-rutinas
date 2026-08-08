interface Props {
  title: string;
  /** Says what will happen and what it costs. Never vague (section 13). */
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Paints the confirm button red for anything that destroys data. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** The two-button confirmation used before every destructive action. */
export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  destructive = false,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <div className="layer-full z-50 flex items-center justify-center px-6">
      <button
        type="button"
        aria-label="Cancelar"
        className="absolute inset-0 bg-black/40"
        onClick={onCancel}
      />

      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="relative w-full max-w-sm rounded-card bg-bg p-5"
      >
        <h2 className="text-body font-semibold text-text">{title}</h2>
        <p className="mt-2 text-sub text-text-secondary">{message}</p>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-button border border-border px-4 py-3 text-sub font-semibold text-text"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={[
              'flex-1 rounded-button px-4 py-3 text-sub font-semibold text-white',
              destructive ? 'bg-failure' : 'bg-accent',
            ].join(' ')}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
