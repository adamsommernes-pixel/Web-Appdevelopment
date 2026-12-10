import { useSetting, setSetting } from '../lib/settings';
import { rangeLabel, type Range } from '../lib/range';
import { useState } from 'react';
import { t } from '../i18n';
import { Icon } from './Icon';
import { Sheet } from './ui';

/** Valgt tidsrom (felles for alle sider). The chosen time range, shared by every page. */
export function useRange(): [Range, (r: Range) => void] {
  const stored = useSetting('statsRange');
  // Dagvisningene (7 og 30 dager) er byttet ut med uker. The day ranges are replaced by weeks.
  const r: Range = stored.kind === '7d' || stored.kind === '30d' ? { kind: '4w' } : stored;
  return [r, (next) => void setSetting('statsRange', next)];
}

const QUICK = ['4w', '3m', '12m'] as const;
const encode = (r: Range) => (r.kind === 'year' ? `y${r.year}` : r.kind);

/**
 * Tidsrommet («Siste 3 måneder ▾») som en knapp som åpner et ark nedenfra med valgene og en hake på det valgte.
 * The range ("Last 3 months ▾") as a button that opens a bottom sheet with the choices and a check on the chosen one.
 */
export function RangePicker({ value, onChange, years }: { value: Range; onChange: (r: Range) => void; years: number[] }) {
  const [open, setOpen] = useState(false);
  const options: Range[] = [...QUICK.map((k) => ({ kind: k }) as Range), ...years.map((y) => ({ kind: 'year', year: y }) as Range)];
  const current = encode(value);
  return (
    <>
      <button
        type="button"
        aria-label={t('Tidsrom', 'Time range')}
        aria-haspopup="dialog"
        data-range-value={current}
        onClick={() => setOpen(true)}
        className="press inline-flex min-h-9 shrink-0 items-center gap-1 text-[15px] font-semibold text-accent"
      >
        <span>{rangeLabel(value)}</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('Tidsrom', 'Time range')}>
        <ul className="px-2 pb-3" role="radiogroup" aria-label={t('Tidsrom', 'Time range')}>
          {options.map((r) => {
            const key = encode(r);
            const on = key === current;
            return (
              <li key={key}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-range={key}
                  onClick={() => {
                    onChange(r);
                    setOpen(false);
                  }}
                  className={`press flex min-h-13 w-full items-center gap-3 rounded-xl px-3 text-left text-[17px] ${on ? 'font-semibold text-ink' : 'text-ink'}`}
                >
                  <span className="flex-1">{r.kind === 'year' ? String(r.year) : rangeLabel(r)}</span>
                  {on && <Icon name="check" size={20} strokeWidth={2.6} className="text-accent" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </>
  );
}
