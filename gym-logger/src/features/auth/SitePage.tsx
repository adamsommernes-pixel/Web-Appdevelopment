import { useEffect, useRef, type ReactNode } from 'react';
import { applyAppearance } from '../../lib/appearance';
import { IconButton } from '../../components/ui';
import { setLang, t, useLang, type Lang } from '../../i18n';

/** Feltene på Velkomst, Lag konto og Logg inn: som skjemaet på nettsiden. Fields styled like the website. */
export const siteField = 'site-field placeholder:text-faint';

/** Svart pilleknapp, som «Åpne appen» på nettsiden. The website's black pill button. */
export const sitePrimary =
  'press inline-flex min-h-14 w-full items-center justify-center rounded-full bg-accent px-6 text-[17px] font-semibold text-on-accent disabled:opacity-50';
/** Hvit pille med svart strek. Outlined pill for the second choice. */
export const siteSecondary =
  'press inline-flex min-h-14 w-full items-center justify-center rounded-full border border-ink px-6 text-[17px] font-semibold text-ink active:bg-raised';

/** Ordmerket fra nettsiden: svart rute med stanga, og navnet i Space Grotesk. The website's wordmark. */
export function Wordmark({ anchor = false }: { anchor?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-brand text-[21px] leading-none font-bold tracking-[-0.015em]">
      <span data-logo-anchor={anchor || undefined} className="grid size-[30px] place-items-center rounded-lg bg-ink text-bg">
        <svg viewBox="0 0 512 512" width="21" height="21" aria-hidden="true" fill="currentColor">
          <rect x="96" y="176" width="56" height="160" rx="16" />
          <rect x="360" y="176" width="56" height="160" rx="16" />
          <rect x="56" y="216" width="40" height="80" rx="12" />
          <rect x="416" y="216" width="40" height="80" rx="12" />
          <rect x="152" y="234" width="208" height="44" rx="10" />
        </svg>
      </span>
      RepGrade
    </span>
  );
}

const LANGS: { lang: Lang; short: string; label: string }[] = [
  { lang: 'nb', short: 'NO', label: 'Norsk' },
  { lang: 'en', short: 'EN', label: 'English' },
];

/** «NO / EN» som på nettsiden. Language switch styled like the website. */
function SiteLang() {
  const lang = useLang();
  return (
    <div className="flex items-center gap-1 text-[15px] text-faint" role="radiogroup" aria-label="Språk / Language">
      {LANGS.map((o, i) => (
        <span key={o.lang} className="flex items-center gap-1">
          {i > 0 && <span aria-hidden="true">/</span>}
          <button
            type="button"
            role="radio"
            aria-checked={lang === o.lang}
            aria-label={o.label}
            onClick={() => setLang(o.lang)}
            className={`min-h-10 min-w-8 px-1 ${lang === o.lang ? 'font-semibold text-ink' : 'text-faint'}`}
          >
            {o.short}
          </button>
        </span>
      ))}
    </div>
  );
}

/**
 * Rammen rundt skjermene før innlogging: nettsidens papir, ordmerke og språkvalg.
 * The frame for the signed-out screens: the website's paper, wordmark and language switch.
 */
export function SitePage({ onBack, anchor, children }: { onBack?: () => void; anchor?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Statuslinja følger papiret mens siden vises. The status bar follows the paper while shown.
  useEffect(() => {
    const paper = ref.current && getComputedStyle(ref.current).getPropertyValue('--color-bg').trim();
    if (paper) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper);
    return () => applyAppearance();
  }, []);
  return (
    <div ref={ref} className="site min-h-full">
      <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-xl flex-col px-6">
        <header className={`flex min-h-[72px] items-center gap-2 ${onBack ? '-ml-2.5' : ''}`}>
          {onBack && <IconButton icon="back" label={t('Tilbake', 'Back')} onClick={onBack} />}
          <span className="mr-auto">
            <Wordmark anchor={anchor} />
          </span>
          <SiteLang />
        </header>
        {children}
      </div>
    </div>
  );
}
