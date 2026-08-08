import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Bottom sheet used for pickers and item menus.
 *
 * It slides up from the bottom because that is where the thumb already is: the
 * phone is held one-handed in the gym and the top of the screen is a stretch.
 */
export default function Sheet({ title, onClose, children }: Props) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="layer-full z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Cerrar"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="pb-safe relative mx-auto flex max-h-[80dvh] w-full max-w-screen-sm flex-col rounded-t-2xl bg-bg"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="text-body font-semibold text-text">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex size-11 items-center justify-center rounded-button text-text-secondary active:bg-surface-2"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </header>

        <div className="overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}
