import type { LucideIcon } from 'lucide-react';

interface Props {
  Icon: LucideIcon;
  /**
   * The empty-state copy from section 13. It says what is missing and what to do
   * about it — it never apologises and it is never vague.
   */
  text: string;
}

export default function EmptyState({ Icon, text }: Props) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-6 py-10 text-center">
      <Icon size={28} className="text-text-tertiary" aria-hidden="true" />
      <p className="text-sub text-text-secondary">{text}</p>
    </div>
  );
}
