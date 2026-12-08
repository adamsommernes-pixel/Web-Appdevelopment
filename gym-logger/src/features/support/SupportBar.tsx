import { summarize, type SupportStatus } from '../../lib/support';
import { num } from '../../lib/format';
import { locale, t } from '../../i18n';

const kr = (n: number) => `${num(n, 0)} kr`;

/**
 * «Støtt RepGrade»: månedens kostnader mot gaver som én linje med en stolpe. Frivillig; ingenting låses.
 * Ligger bare i Profil. The month's costs against gifts, one bar, in Profile only.
 */
export function SupportBar({ status }: { status: SupportStatus }) {
  const s = summarize(status);
  const pct = Math.min(100, Math.round(s.covered * 100));
  const month = new Date(`${status.month}T12:00:00`).toLocaleDateString(locale(), { month: 'long' });

  return (
    <section aria-labelledby="support-title" className="bubble px-3.5 py-3.5" data-support-bar>
      <h2 id="support-title" className="text-[15px] font-semibold text-muted">
        {t('Driften i', 'Running costs in')} {month}
      </h2>

      <div className="mt-2 grid grid-cols-2 divide-x divide-line">
        <div className="pr-3">
          <div className="font-num text-[22px] font-bold">{kr(s.costs)}</div>
          <div className="text-[13px] text-muted">{t('utgifter', 'expenses')}</div>
        </div>
        <div className="pl-3">
          <div className={`font-num text-[22px] font-bold ${s.income > 0 ? 'text-accent-ink' : ''}`}>{kr(s.income)}</div>
          <div className="text-[13px] text-muted">{t('støtte fra brukere', 'support from users')}</div>
        </div>
      </div>

      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={t(`${pct} % av utgiftene er dekket`, `${pct}% of the expenses are covered`)}
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>

      <p className="mt-2 text-sm text-pencil">
        {s.done
          ? t('Dekket denne måneden. Takk!', 'Covered this month. Thank you!')
          : s.costs > 0
            ? t(`${pct} % dekket. ${kr(s.missing)} mangler.`, `${pct}% covered. ${kr(s.missing)} to go.`)
            : t('Ingen utgifter registrert ennå.', 'No expenses recorded yet.')}{' '}
        {t('Frivillig: appen er gratis, og ingenting låses.', 'Voluntary: the app is free and nothing gets locked.')}
      </p>

      <a
        href={status.kofi_url ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        className="press mt-3 flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-[15px] font-semibold"
        data-support-link
      >
        {t('Støtt RepGrade på Ko-fi', 'Support RepGrade on Ko-fi')}
      </a>
    </section>
  );
}
