import { t } from '../i18n';

/**
 * Et gummistempel i loggboka: «Fullført», datoen og antall rekorder, i brukerens farge.
 * Trykkes inn med stempel-animasjonen (se --animate-stamp i index.css). A rubber stamp in the logbook.
 */
export function Stamp({ date, prs, label }: { date: string; prs: number; label?: string }) {
  const d = new Date(date);
  const dd = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)}`;
  const text = label ?? t('Fullført', 'Completed');
  return (
    <div className="shrink-0 -rotate-[10deg]" data-stamp>
      <div
        className="grid size-[6.5rem] animate-stamp place-items-center rounded-full border-[3px] border-mark text-mark-ink"
        role="img"
        aria-label={`${text} ${dd}${prs ? `, ${prs} ${t('rekorder', 'records')}` : ''}`}
      >
        <div className="grid size-[5.6rem] place-content-center rounded-full border border-mark/60 text-center">
          <div className="text-[11px] font-bold tracking-[0.14em] uppercase">{text}</div>
          <div className="font-num mt-0.5 text-sm">{dd}</div>
          {prs > 0 && <div className="mt-0.5 text-[11px] font-bold tracking-[0.1em] uppercase">★ {prs} PR</div>}
        </div>
      </div>
    </div>
  );
}
