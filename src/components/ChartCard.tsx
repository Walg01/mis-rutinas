import type { ReactNode } from 'react';

interface Props {
  title: string;
  /** Shown under the title, e.g. the unit the numbers are in. */
  subtitle?: string;
  /** Below this many points the chart says what is missing instead (12). */
  hasEnoughData: boolean;
  children: ReactNode;
}

/**
 * The frame every chart sits in — specification 12.
 *
 * The empty state is not an apology: it says exactly what has to happen for the
 * chart to appear.
 */
export default function ChartCard({ title, subtitle, hasEnoughData, children }: Props) {
  return (
    <section className="rounded-card border border-border bg-bg p-3">
      <header className="mb-2">
        <h3 className="text-sub font-semibold text-text">{title}</h3>
        {subtitle && <p className="text-caption text-text-tertiary">{subtitle}</p>}
      </header>

      {hasEnoughData ? (
        children
      ) : (
        <p className="px-2 py-8 text-center text-caption text-text-secondary">
          Registra al menos 2 entrenamientos para ver tu progreso.
        </p>
      )}
    </section>
  );
}
