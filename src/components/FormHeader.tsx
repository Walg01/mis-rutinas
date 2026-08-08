interface Props {
  title: string;
  onCancel: () => void;
  onSave: () => void;
  saveLabel?: string;
  saveDisabled?: boolean;
}

/**
 * The editing header from sections 7.3 and 7.5:
 * Cancelar on the left, title in the middle, blue Guardar on the right.
 */
export default function FormHeader({
  title,
  onCancel,
  onSave,
  saveLabel = 'Guardar',
  saveDisabled = false,
}: Props) {
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-bg px-2 py-2">
      <button
        type="button"
        onClick={onCancel}
        className="min-h-11 rounded-button px-3 text-sub text-text-secondary active:bg-surface-2"
      >
        Cancelar
      </button>

      <h1 className="truncate text-body font-semibold text-text">{title}</h1>

      <button
        type="button"
        onClick={onSave}
        disabled={saveDisabled}
        className="min-h-11 rounded-button px-3 text-sub font-semibold text-accent disabled:text-text-tertiary"
      >
        {saveLabel}
      </button>
    </header>
  );
}
