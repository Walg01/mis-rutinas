import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

interface Props {
  title: string;
  /** When set, a back chevron appears to the left of the title. */
  backTo?: string;
  backLabel?: string;
  /** Optional control pinned to the right, e.g. the settings gear. */
  action?: ReactNode;
}

/** The title row every screen opens with. */
export default function ScreenHeader({ title, backTo, backLabel = 'Volver', action }: Props) {
  return (
    <header
      className={[
        'flex items-center justify-between gap-3 pt-6 pb-3',
        backTo ? 'px-2' : 'px-4',
      ].join(' ')}
    >
      <div className="flex min-w-0 items-center gap-1">
        {backTo && (
          <Link
            to={backTo}
            aria-label={backLabel}
            className="flex size-11 shrink-0 items-center justify-center rounded-button text-accent active:bg-surface-2"
          >
            <ChevronLeft size={24} aria-hidden="true" />
          </Link>
        )}
        <h1 className="truncate text-display font-bold tracking-tight text-text">{title}</h1>
      </div>
      {action}
    </header>
  );
}
