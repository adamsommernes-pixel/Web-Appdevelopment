import type { ReactNode } from 'react';
import { Chip } from './ui';

/**
 * Kort med ett stort nøkkeltall øverst, tidsrom til høyre, en enkel graf og piller under for hva grafen viser.
 * One clear headline number, the range on the right, a simple chart, and pills below to switch what it shows.
 */
export function StatCard<K extends string>({
  value,
  caption,
  right,
  pills,
  active,
  onPick,
  children,
  className = '',
}: {
  value: ReactNode;
  caption?: ReactNode;
  right?: ReactNode;
  pills?: readonly { key: K; label: string }[];
  active?: K;
  onPick?: (k: K) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mb-4 ${className}`} data-stat-card>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-2xl leading-tight">
          <span className="font-num font-bold text-ink">{value}</span>
          {caption && <span className="ml-1.5 font-semibold text-faint">{caption}</span>}
        </p>
        {right}
      </div>
      {children}
      {pills && pills.length > 1 && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4" role="group">
          {pills.map((p) => (
            <Chip key={p.key} active={active === p.key} onClick={() => onPick?.(p.key)}>
              {p.label}
            </Chip>
          ))}
        </div>
      )}
    </section>
  );
}
