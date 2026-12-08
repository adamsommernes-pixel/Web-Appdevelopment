// «Gi Claude tilgang?»: siden Supabase Auth sender brukeren til når en KI-assistent vil koble seg til RepGrade.
// Brukeren ser hvem som spør og hva de får se, og svarer Tillat eller Avbryt. Svaret sender brukeren tilbake
// til assistenten. The consent page for AI assistants connecting through OAuth.
import { useEffect, useState } from 'react';
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js';
import type { AuthUser } from '../../auth/types';
import { Button } from '../../components/ui';
import { Icon, type IconName } from '../../components/Icon';
import { Logo } from '../../components/Logo';
import { supabase } from '../../lib/supabase';
import { t } from '../../i18n';

type State =
  { kind: 'loading' } | { kind: 'ask'; details: OAuthAuthorizationDetails } | { kind: 'leaving' } | { kind: 'error'; message: string };

/** Det assistenten får se. What the assistant can see. */
export const CONNECTOR_SEES: { icon: IconName; nb: string; en: string }[] = [
  { icon: 'history', nb: 'Øktene dine med øvelser og sets', en: 'Your workouts with exercises and sets' },
  { icon: 'trophy', nb: 'Rekordene og fremgangen din', en: 'Your records and progress' },
  { icon: 'list', nb: 'Rutinene og mappene dine', en: 'Your routines and folders' },
  {
    icon: 'scale',
    nb: 'Profilen din, og kroppsvekten hvis du har valgt å lagre den på nett',
    en: 'Your profile, and your bodyweight if you chose to store it online',
  },
];

export function OAuthConsent({ id, user, onDone }: { id: string; user: AuthUser; onDone: () => void }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const cloud = user.kind === 'cloud' && !!supabase;

  useEffect(() => {
    if (!cloud || !supabase) return;
    let live = true;
    void supabase.auth.oauth.getAuthorizationDetails(id).then(({ data, error }) => {
      if (!live) return;
      if (error || !data) {
        setState({
          kind: 'error',
          message: t(
            'Forespørselen er utløpt eller ugyldig. Start tilkoblingen på nytt fra Claude eller ChatGPT.',
            'The request has expired or is invalid. Start connecting again from Claude or ChatGPT.',
          ),
        });
      } else if ('redirect_url' in data) {
        // Allerede godkjent tidligere: rett tilbake. Already approved: go straight back.
        onDone();
        setState({ kind: 'leaving' });
        window.location.assign(data.redirect_url);
      } else {
        setState({ kind: 'ask', details: data });
      }
    });
    return () => {
      live = false;
    };
  }, [id, cloud, onDone]);

  const answer = async (allow: boolean) => {
    if (!supabase) return;
    setState({ kind: 'leaving' });
    const { data, error } = allow
      ? await supabase.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true })
      : await supabase.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
    if (error || !data?.redirect_url) {
      setState({ kind: 'error', message: error?.message ?? t('Noe gikk galt. Prøv igjen.', 'Something went wrong. Try again.') });
      return;
    }
    onDone();
    window.location.assign(data.redirect_url);
  };

  const app = state.kind === 'ask' ? state.details.client.name || t('En app', 'An app') : '';

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col px-4 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <div className="flex justify-center">
        <Logo size={44} />
      </div>

      {!cloud ? (
        <Message
          title={t('Trenger en konto på nett', 'An online account is needed')}
          text={t(
            'Claude og ChatGPT henter treningen din fra skyen. Kontoen din er lagret bare på denne enheten, så det går ikke å koble til.',
            'Claude and ChatGPT read your training from the cloud. Your account is stored only on this device, so it cannot be connected.',
          )}
          onClose={onDone}
        />
      ) : state.kind === 'error' ? (
        <Message title={t('Kunne ikke koble til', 'Could not connect')} text={state.message} onClose={onDone} />
      ) : state.kind === 'ask' ? (
        <>
          <h1 className="mt-6 text-center text-2xl leading-tight font-bold">
            {t(`Gi ${app} tilgang til RepGrade?`, `Give ${app} access to RepGrade?`)}
          </h1>
          <p className="mt-3 text-center text-muted">
            {t(
              `${app} kan da se treningen din og svare på spørsmål om den.`,
              `${app} can then see your training and answer questions about it.`,
            )}
          </p>

          <section className="bubble mt-5 divide-y divide-line">
            {CONNECTOR_SEES.map((row) => (
              <div key={row.icon} className="flex items-center gap-3 px-4 py-3">
                <Icon name={row.icon} size={20} className="shrink-0 text-accent-ink" />
                <span>{t(row.nb, row.en)}</span>
              </div>
            ))}
            <div className="flex items-center gap-3 px-4 py-3">
              <Icon name="lock" size={20} className="shrink-0 text-muted" />
              <span className="text-muted">
                {t(
                  'Kan bare legge til økter og rutiner hvis du slår det på i appen. Kan aldri slette noe.',
                  'Can only add workouts and routines if you turn it on in the app. Can never delete anything.',
                )}
              </span>
            </div>
          </section>

          <p className="mt-3 px-1 text-[15px] text-muted">
            {t('Logget inn som', 'Signed in as')} <span className="font-medium text-ink">{state.details.user.email || user.email}</span>.{' '}
            {t(
              'Du kan koble fra når som helst under Profil → Innstillinger → Claude og ChatGPT.',
              'You can disconnect at any time under Profile → Settings → Claude and ChatGPT.',
            )}
          </p>

          <div className="mt-auto flex flex-col gap-2.5 pt-6">
            <Button full onClick={() => void answer(true)}>
              {t('Tillat', 'Allow')}
            </Button>
            <Button full variant="secondary" onClick={() => void answer(false)}>
              {t('Avbryt', 'Cancel')}
            </Button>
          </div>
        </>
      ) : (
        <p className="mt-16 text-center text-muted" aria-live="polite">
          {state.kind === 'leaving' ? t('Sender deg tilbake …', 'Taking you back …') : t('Laster …', 'Loading …')}
        </p>
      )}
    </main>
  );
}

function Message({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  return (
    <>
      <h1 className="mt-8 text-center text-[28px] leading-tight font-bold">{title}</h1>
      <p className="mt-3 text-center text-muted">{text}</p>
      <div className="mt-auto pt-8">
        <Button full variant="secondary" onClick={onClose}>
          {t('Til RepGrade', 'Go to RepGrade')}
        </Button>
      </div>
    </>
  );
}
