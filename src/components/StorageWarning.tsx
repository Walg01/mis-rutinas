import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  dismissStorageWarning,
  hasDismissedStorageWarning,
  requestPersistentStorage,
} from '../lib/persist';

/**
 * The storage warning of section 13, shown at most once.
 *
 * It only appears when Android actually refused to protect the data. Nothing
 * here can fix that, so the notice does the one useful thing: it points at the
 * backup screen.
 */
export default function StorageWarning() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (hasDismissedStorageWarning()) return;

    let cancelled = false;
    void requestPersistentStorage().then((state) => {
      if (!cancelled && state === 'denied') setVisible(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="mx-4 mb-4 rounded-card border border-warmup/40 bg-warmup/10 px-3 py-2">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 py-2 text-caption text-text-secondary">
          Android podría borrar tus datos si se queda sin espacio. Exporta una copia de seguridad de
          vez en cuando.
        </p>
        {/* 44x44 like every other target in section 6, not a 32px X. */}
        <button
          type="button"
          onClick={() => {
            dismissStorageWarning();
            setVisible(false);
          }}
          aria-label="Descartar el aviso"
          className="flex size-11 shrink-0 items-center justify-center rounded-button text-text-tertiary"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <Link
        to="/ajustes/copia"
        className="flex min-h-11 items-center text-sub font-semibold text-accent"
      >
        Hacer una copia
      </Link>
    </div>
  );
}
