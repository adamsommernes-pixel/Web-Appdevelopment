// Utestengt fra Sosialt: en tydelig advarsel som låser appen til brukeren har lest den, og en låst side
// i stedet for alt sosialt så lenge utestengingen varer. Treningen virker som før.
// Banned from Social: a clear warning that locks the app until read, then a locked page instead of Social.
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { locale, t } from '../../i18n';
import { timeLeft, useSocialBan } from '../../social/ban';
import type { SocialBan } from '../../social/types';

const SEEN_KEY = 'repgrade-ban-seen';

const readSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
};

/** Når utestengingen slutter, f.eks. «10. desember kl. 14:00». When the ban ends. */
const endsAt = (until: string) =>
  new Date(until).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** Grunnen og tiden som er igjen. The reason and the time left. */
function BanFacts({ ban }: { ban: SocialBan }) {
  const left = timeLeft(ban.until);
  return (
    <dl className="mt-6 w-full divide-y divide-danger/25 rounded-2xl border border-danger/40 bg-danger/10 text-left">
      <div className="px-4 py-3.5">
        <dt className="text-[13px] font-semibold text-danger">{t('Grunn', 'Reason')}</dt>
        <dd className="mt-1 text-[17px] text-ink">{ban.reason}</dd>
      </div>
      <div className="px-4 py-3.5">
        <dt className="text-[13px] font-semibold text-danger">{t('Tid igjen', 'Time left')}</dt>
        <dd className="mt-1 text-[17px] text-ink" data-ban-left>
          {left === null ? t('Permanent', 'Permanent') : left}
        </dd>
        {ban.until !== null && (
          <dd className="mt-0.5 text-[13px] text-muted">
            {t('Til', 'Until')} {endsAt(ban.until)}
          </dd>
        )}
      </div>
    </dl>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col items-center px-5 pt-[max(env(safe-area-inset-top),3rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)] text-center">
      <span className="grid size-20 place-items-center rounded-full bg-danger/15 text-danger">
        <Icon name="alert" size={40} />
      </span>
      {children}
    </div>
  );
}

/**
 * Låser hele appen med en advarsel første gang brukeren åpner den etter å ha blitt utestengt. «Forstått» viser
 * at bare treningen er tilgjengelig, og «Til treningen» slipper brukeren inn. Vises igjen ved en ny utestenging.
 * Locks the app with a warning the first time after a ban; shown again for a new ban.
 */
export function BanGate() {
  const ban = useSocialBan();
  const navigate = useNavigate();
  const [seen, setSeen] = useState(readSeen);
  const [step, setStep] = useState<'warning' | 'workouts'>('warning');
  if (!ban || seen === ban.created_at) return null;

  const done = () => {
    try {
      localStorage.setItem(SEEN_KEY, ban.created_at);
    } catch {
      // Privat modus: advarselen vises igjen neste gang. Private mode: shown again next time.
    }
    setSeen(ban.created_at);
    navigate('/', { replace: true });
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ban-title"
      className="fixed inset-0 z-[90] overflow-y-auto bg-bg"
      data-ban-screen={step}
    >
      <Warning>
        {step === 'warning' ? (
          <>
            <h1 id="ban-title" className="mt-6 text-[28px] leading-tight font-bold text-danger">
              {t('Du er utestengt fra Sosialt', 'You are banned from Social')}
            </h1>
            <p className="mt-3 text-[17px] text-ink">
              {t(
                'Kontoen din har brutt reglene for Sosialt. Du kan ikke publisere, reagere, følge eller se andre.',
                'Your account broke the rules for Social. You cannot post, react, follow or see others.',
              )}
            </p>
            <BanFacts ban={ban} />
            <div className="mt-auto w-full pt-8">
              <button
                type="button"
                onClick={() => setStep('workouts')}
                className="min-h-14 w-full rounded-2xl bg-danger text-[17px] font-semibold text-white active:opacity-80"
              >
                {t('Forstått', 'Understood')}
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 id="ban-title" className="mt-6 text-[28px] leading-tight font-bold text-ink">
              {t('Bare trening er tilgjengelig nå', 'Only training is available now')}
            </h1>
            <p className="mt-3 text-[17px] text-muted">
              {t(
                'Du kan logge økter, følge fremgangen og bruke rutinene som før. Sosialt åpner igjen når tiden er ute.',
                'You can log workouts, follow your progress and use your routines as before. Social opens again when the time is up.',
              )}
            </p>
            <div className="mt-auto w-full pt-8">
              <button
                type="button"
                onClick={done}
                className="min-h-14 w-full rounded-2xl bg-accent text-[17px] font-semibold text-on-accent active:opacity-80"
              >
                {t('Til treningen', 'Go to training')}
              </button>
            </div>
          </>
        )}
      </Warning>
    </div>
  );
}

/** Står i stedet for alle sosiale sider mens utestengingen varer. Replaces every social page while banned. */
export function SocialLocked({ ban }: { ban: SocialBan }) {
  const navigate = useNavigate();
  return (
    <div data-social-locked>
      <Warning>
        <h1 className="mt-6 text-[26px] leading-tight font-bold text-danger">{t('Sosialt er stengt', 'Social is closed')}</h1>
        <p className="mt-3 text-[17px] text-ink">
          {t('Du er utestengt fra Sosialt. Treningen virker som før.', 'You are banned from Social. Training works as before.')}
        </p>
        <BanFacts ban={ban} />
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-8 min-h-12 w-full rounded-2xl bg-raised font-semibold text-ink active:bg-line"
        >
          {t('Til treningen', 'Go to training')}
        </button>
      </Warning>
    </div>
  );
}

/** Viser siden bare når brukeren ikke er utestengt. Shows the page only when not banned. */
export function SocialRoute({ children }: { children: ReactNode }) {
  const ban = useSocialBan();
  return ban ? <SocialLocked ban={ban} /> : <>{children}</>;
}
