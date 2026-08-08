interface Stat {
  label: string;
  value: string;
  /** The time is the one in accent blue (7.9). */
  highlight?: boolean;
}

interface Props {
  stats: Stat[];
}

/** The live stats row of 7.9, reused by the final summary (7.10). */
export default function StatRow({ stats }: Props) {
  return (
    <dl className="flex items-stretch justify-between gap-2 border-b border-border bg-bg px-4 py-2">
      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0 flex-1">
          <dt className="truncate text-micro font-semibold tracking-wide text-text-secondary uppercase">
            {stat.label}
          </dt>
          <dd
            className={[
              'tabular truncate text-body font-bold',
              stat.highlight ? 'text-accent' : 'text-text',
            ].join(' ')}
          >
            {stat.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
