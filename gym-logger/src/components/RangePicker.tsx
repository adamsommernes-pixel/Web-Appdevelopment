import { useSetting, setSetting } from '../lib/settings';
import { rangeLabel, type Range } from '../lib/range';
import { t } from '../i18n';

/** Valgt tidsrom (felles for alle sider). The chosen time range, shared by every page. */
export function useRange(): [Range, (r: Range) => void] {
  const stored = useSetting('statsRange');
  // Dagvisningene (7 og 30 dager) er byttet ut med uker. The day ranges are replaced by weeks.
  const r: Range = stored.kind === '7d' || stored.kind === '30d' ? { kind: '4w' } : stored;
  return [r, (next) => void setSetting('statsRange', next)];
}

const QUICK = ['4w', '3m', '12m'] as const;
const encode = (r: Range) => (r.kind === 'year' ? `y${r.year}` : r.kind);
const decode = (v: string): Range =>
  v.startsWith('y') ? { kind: 'year', year: Number(v.slice(1)) } : { kind: v as (typeof QUICK)[number] };

/**
 * Én enkel nedtrekksliste («Siste 3 måneder ▾») i stedet for en rad med knapper.
 * One plain dropdown ("Last 3 months ▾") instead of a row of chips.
 */
export function RangePicker({ value, onChange, years }: { value: Range; onChange: (r: Range) => void; years: number[] }) {
  return (
    <label className="press relative inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 text-[15px] font-semibold text-accent">
      <span>{rangeLabel(value)}</span>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
        <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <select
        aria-label={t('Tidsrom', 'Time range')}
        className="absolute inset-0 cursor-pointer opacity-0"
        value={encode(value)}
        onChange={(e) => onChange(decode(e.target.value))}
      >
        {QUICK.map((k) => (
          <option key={k} value={k}>
            {rangeLabel({ kind: k })}
          </option>
        ))}
        {years.map((y) => (
          <option key={y} value={`y${y}`}>
            {y}
          </option>
        ))}
      </select>
    </label>
  );
}
