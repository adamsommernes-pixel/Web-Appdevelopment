import { Link, useNavigate } from 'react-router-dom';
import { SitePage, sitePrimary, siteSecondary } from '../auth/SitePage';
import { t } from '../../i18n';

/**
 * Første side man ser, og siden man kommer til etter å ha logget ut. Samme uttrykk og ord som nettsiden
 * (landing/index.html): stor overskrift, settene som en side i en loggbok, svarte pilleknapper.
 * The first screen, and where you land after logging out. Same look and words as the website.
 */
export function Welcome() {
  const navigate = useNavigate();
  return (
    <SitePage anchor>
      <section className="pt-8">
        <h1 className="max-w-[11ch] text-[44px] leading-[0.98] font-bold tracking-[-0.025em] min-[400px]:text-[50px]">
          {t('Se hvor sterk du faktisk er', 'See how strong you really are')}
        </h1>
        <p className="mt-6 text-[18px] leading-[1.55] text-muted">
          {t(
            'RepGrade logger settene dine og måler styrken i de store løftene opp mot kroppsvekten din. Appen er gratis, uten reklame, og vi selger aldri dataene dine.',
            'RepGrade logs your sets and measures your strength in the big lifts against your bodyweight. The app is free, with no ads, and we never sell your data.',
          )}
        </p>
      </section>

      <LogPage />

      <div className="mt-auto flex flex-col gap-3 pt-10 pb-6">
        <button type="button" className={sitePrimary} onClick={() => navigate('/signup')}>
          {t('Lag konto', 'Create account')}
        </button>
        <button type="button" className={siteSecondary} onClick={() => navigate('/login')}>
          {t('Jeg har konto', 'I have an account')}
        </button>
        <p className="mt-3 text-center text-[15px] text-faint">
          {t('iPhone, Android og datamaskin. Virker uten nett.', 'iPhone, Android and computers. Works offline.')}{' '}
          <Link to="/privacy" className="site-link whitespace-nowrap">
            {t('Personvern', 'Privacy')}
          </Link>
        </p>
      </div>
    </SitePage>
  );
}

/** Settene som en side i loggboka, som på nettsiden: forrige gang i grått, i dag i svart. */
function LogPage() {
  const rows = [
    ['1', '100 × 5', '102,5 × 5'],
    ['2', '100 × 5', '102,5 × 5'],
    ['3', '100 × 4', '102,5 × 5'],
  ];
  return (
    <figure className="mt-10" aria-label={t('Eksempel: knebøy, forrige gang og i dag', 'Example: squat, last time and today')}>
      <figcaption className="pb-2 font-brand text-[19px] font-bold tracking-[-0.01em]">{t('Knebøy', 'Squat')}</figcaption>
      <div className="border-t-2 border-ink font-mono text-[15px] tabular-nums" role="table">
        <div role="row" className="grid grid-cols-[2.2em_1fr_1fr] gap-3 border-b border-line py-2.5 font-sans text-[13px] text-faint">
          <span role="columnheader">Set</span>
          <span role="columnheader">{t('Forrige', 'Last time')}</span>
          <span role="columnheader">{t('I dag', 'Today')}</span>
        </div>
        {rows.map(([set, prev, today]) => (
          <div key={set} role="row" className="grid grid-cols-[2.2em_1fr_1fr] gap-3 border-b border-line py-2.5">
            <span role="cell">{set}</span>
            <span role="cell" className="text-faint">
              {prev}
            </span>
            <span role="cell">{today}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[15px] text-faint">
        {t('Forrige gang står ved hvert set, så du vet hva du skal slå.', 'Last time sits next to every set, so you know what to beat.')}
      </p>
    </figure>
  );
}
