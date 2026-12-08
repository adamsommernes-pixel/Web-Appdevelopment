import { Logo } from '../../components/Logo';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { emailLink, useAuth } from '../../auth/AuthProvider';
import { AuthError, EmailTakenError, NotConfirmedError } from '../../auth/types';
import { confirmLanding } from '../../auth/cloud';
import { Button, IconButton, inputClass } from '../../components/ui';
import { PasswordField } from '../../components/widgets';
import { Icon } from '../../components/Icon';
import { LanguageToggle } from '../../components/LanguageToggle';
import { t } from '../../i18n';

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-xl flex-col px-5">
      <div className="-ml-2 flex items-center justify-between pt-3">
        <IconButton icon="back" label={t('Tilbake', 'Back')} onClick={() => navigate('/welcome')} />
        <Logo size={20} className="text-sm text-muted" />
        <LanguageToggle />
      </div>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted">{subtitle}</p>
      <div className="mt-8">{children}</div>
    </div>
  );
}

function LocalNote() {
  const { backend } = useAuth();
  if (backend.kind !== 'local') return null;
  return (
    <p className="mt-6 flex gap-2 rounded-xl bg-surface p-3 text-sm text-muted">
      <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-accent-ink" />
      {t(
        'Kontoen og øktene lagres på denne enheten, med kryptert passord. Sky-synk mellom enheter kan slås på senere.',
        'Your account and workouts are stored on this device, with an encrypted password. Cloud sync between devices can be turned on later.',
      )}
    </p>
  );
}

function useSubmit(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof AuthError ? err.message : t('Noe gikk galt. Prøv igjen.', 'Something went wrong. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, onSubmit };
}

const ErrorText = ({ error }: { error: string | null }) =>
  error ? (
    <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2.5 text-sm text-danger">
      {error}
    </p>
  ) : null;

export function SignUp() {
  const { signUp, backend } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState(false);
  // «Feil e-post?»: tilbake til skjemaet med alt utfylt og e-postfeltet valgt
  const [fixEmail, setFixEmail] = useState(false);
  // E-posten er i bruk: vis det ved feltet, med vei videre til innlogging eller nytt passord
  const [taken, setTaken] = useState<{ email: string; message: string } | null>(null);
  // Aldersgrensen i vilkårene (13 år) bekreftes med et kryss. Age limit from the terms, confirmed with a tick.
  const [oldEnough, setOldEnough] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async () => {
    setTaken(null);
    if (!oldEnough)
      throw new AuthError(t('Du må være 13 år eller eldre for å bruke RepGrade.', 'You must be 13 or older to use RepGrade.'));
    try {
      if ((await signUp(name, email, password)) === 'confirm-email') setConfirm(true);
    } catch (e) {
      if (e instanceof EmailTakenError) setTaken({ email: email.trim(), message: e.message });
      else throw e;
    }
  });
  const toLogin = (forgot: boolean) => navigate('/login', { state: { email: email.trim(), forgot } });
  useEffect(() => {
    if (!fixEmail || confirm) return;
    const el = document.getElementById('signup-email') as HTMLInputElement | null;
    el?.focus();
    el?.select();
  }, [fixEmail, confirm]);

  if (confirm) {
    return (
      <Shell
        title={t('Sjekk e-posten', 'Check your email')}
        subtitle={t(
          'Trykk på lenken i e-posten for å bekrefte kontoen, og logg så inn.',
          'Tap the link in the email to confirm your account, then log in.',
        )}
      >
        <div className="rounded-xl bg-surface p-4" data-sent-to>
          <div className="text-sm text-muted">{t('Sendt til', 'Sent to')}</div>
          <div className="mt-0.5 flex items-center gap-2 text-lg font-semibold break-all">
            <Icon name="check" size={18} className="shrink-0 text-accent-ink" />
            {email.trim()}
          </div>
          <p className="mt-2 text-[13px] text-faint">
            {t('Finner du den ikke? Sjekk søppelpost eller kampanjer.', "Can't find it? Check your spam or promotions folder.")}
          </p>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Link to="/login" className="flex min-h-12 items-center justify-center rounded-xl bg-accent font-semibold text-on-accent">
            {t('Gå til innlogging', 'Go to login')}
          </Link>
          <button
            type="button"
            className="min-h-12 rounded-xl font-semibold text-ink active:bg-line"
            onClick={() => {
              setConfirm(false);
              setFixEmail(true);
            }}
          >
            {t('Feil e-post?', 'Wrong email?')}
          </button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell
      title={t('Lag konto', 'Create account')}
      subtitle={
        fixEmail
          ? t('Rett e-postadressen og trykk «Lag konto» igjen.', 'Fix your email address and tap “Create account” again.')
          : t('Det tar under ett minutt.', 'It takes less than a minute.')
      }
    >
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">{t('Navn', 'Name')}</span>
          <input
            id="signup-name"
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
            required
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">{t('E-post', 'Email')}</span>
          <input
            id="signup-email"
            className={`${inputClass} ${taken ? 'border-warn' : ''}`}
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setTaken(null);
            }}
            autoComplete="email"
            required
          />
        </label>
        {taken && (
          <div role="alert" className="rounded-xl border border-warn/40 bg-warn/10 p-3.5" data-email-taken>
            <p className="font-semibold">{taken.message}</p>
            <p className="mt-0.5 text-sm text-muted break-all">{taken.email}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button className="min-h-10 px-4 text-sm" onClick={() => toLogin(false)}>
                {t('Logg inn', 'Log in')}
              </Button>
              {backend.resetPassword && (
                <Button variant="secondary" className="min-h-10 px-4 text-sm" onClick={() => toLogin(true)}>
                  {t('Glemt passord?', 'Forgot password?')}
                </Button>
              )}
            </div>
            <p className="mt-2 text-[13px] text-faint">
              {t('Eller bruk en annen e-postadresse over.', 'Or use a different email address above.')}
            </p>
          </div>
        )}
        <PasswordField
          id="signup-password"
          label={t('Passord (minst 8 tegn)', 'Password (at least 8 characters)')}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          showStrength
        />
        <label className="flex cursor-pointer items-start gap-3">
          <input
            id="signup-age"
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
            checked={oldEnough}
            onChange={(e) => setOldEnough(e.target.checked)}
          />
          <span className="text-sm">{t('Jeg er 13 år eller eldre', 'I am 13 or older')}</span>
        </label>
        <ErrorText error={error} />
        <button
          type="submit"
          disabled={busy}
          className="mt-2 min-h-14 rounded-xl bg-accent text-lg font-semibold text-on-accent disabled:opacity-50"
        >
          {busy ? t('Lager konto …', 'Creating account …') : t('Lag konto', 'Create account')}
        </button>
        <p className="text-center text-[13px] text-faint">
          {t('Ved å lage konto godtar du', 'By creating an account you accept the')}{' '}
          <Link to="/terms" className="underline">
            {t('vilkårene', 'terms of use')}
          </Link>
          {t('. Les hvordan vi behandler data i', '. Read how we handle data in the')}{' '}
          <Link to="/privacy" className="underline">
            {t('personvernerklæringen', 'privacy policy')}
          </Link>
          .
        </p>
      </form>
      <p className="mt-6 text-center text-muted">
        {t('Har du konto?', 'Already have an account?')}{' '}
        <Link to="/login" className="font-semibold text-accent-ink">
          {t('Logg inn', 'Log in')}
        </Link>
      </p>
      <LocalNote />
    </Shell>
  );
}

export function Login() {
  const { signIn, backend } = useAuth();
  // Fra «Det finnes allerede en konto»: e-posten er fylt inn, og «Glemt passord?» sendes med en gang om det ble valgt
  const from = (useLocation().state ?? {}) as { email?: string; forgot?: boolean };
  const [email, setEmail] = useState(from.email ?? '');
  const [password, setPassword] = useState('');
  const [reset, setReset] = useState<'idle' | 'sent'>('idle');
  // Les markøren én gang og fjern den (og Supabase sine nøkler/feil) fra adressen, så den ikke henger igjen.
  const [landing] = useState(() => {
    if (emailLink.outcome === 'failed' && !emailLink.consumed) {
      emailLink.consumed = true;
      return 'failed' as const;
    }
    return isConfirmedLanding() ? LANDING : null;
  });
  useEffect(() => {
    if (landing) history.replaceState(history.state, '', `${location.pathname}#/login`);
  }, [landing]);
  // E-posten er ikke bekreftet (lenken feilet, eller innlogging før bekreftelse): tilby å sende en ny
  const [needsConfirm, setNeedsConfirm] = useState(landing === 'failed');
  const [resent, setResent] = useState<string | null>(null);
  const { busy, error, onSubmit } = useSubmit(async () => {
    try {
      await signIn(email, password);
    } catch (e) {
      if (e instanceof NotConfirmedError) setNeedsConfirm(true);
      throw e;
    }
  });
  const resend = useSubmit(async () => {
    if (!email.trim()) throw new AuthError(t('Skriv inn e-posten din først.', 'Enter your email first.'));
    await backend.resendConfirmation!(email);
    setResent(email.trim());
  });
  const forgot = useSubmit(async () => {
    if (!email.trim()) throw new AuthError(t('Skriv inn e-posten din først.', 'Enter your email first.'));
    await backend.resetPassword!(email);
    setReset('sent');
  });
  useEffect(() => {
    if (from.email && from.forgot && backend.resetPassword) void forgot.onSubmit(new Event('submit') as unknown as FormEvent);
    else if (from.email) document.getElementById('login-password')?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Shell
      title={t('Velkommen tilbake', 'Welcome back')}
      subtitle={t('Logg inn for å fortsette der du slapp.', 'Log in to pick up where you left off.')}
    >
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">{t('E-post', 'Email')}</span>
          <input
            id="login-email"
            className={inputClass}
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <PasswordField
          id="login-password"
          label={t('Passord', 'Password')}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        <ErrorText error={needsConfirm || resent ? (resend.error ?? forgot.error) : (error ?? forgot.error ?? resend.error)} />
        {needsConfirm && backend.resendConfirmation && !resent && (
          <div role="alert" className="rounded-xl border border-warn/40 bg-warn/10 p-3.5" data-needs-confirm>
            <p className="font-semibold">
              {landing === 'failed'
                ? t('Bekreftelseslenken er utløpt eller allerede brukt.', 'This confirmation link has expired or was already used.')
                : t('E-posten din er ikke bekreftet ennå.', "Your email isn't confirmed yet.")}
            </p>
            <p className="mt-0.5 text-sm text-muted">
              {t(
                'Skriv inn e-posten over, så sender vi en ny lenke. Bruk den nyeste e-posten.',
                "Enter your email above and we'll send a new link. Use the newest email.",
              )}
            </p>
            <Button
              className="mt-3 min-h-10 px-4 text-sm"
              disabled={resend.busy}
              onClick={(e) => void resend.onSubmit(e as unknown as FormEvent)}
            >
              {resend.busy ? t('Sender …', 'Sending …') : t('Send ny bekreftelse', 'Send new confirmation email')}
            </Button>
          </div>
        )}
        {resent && (
          <p role="status" className="rounded-xl bg-accent-soft/40 px-3 py-2.5 text-sm text-accent-strong">
            {t(
              `Ny bekreftelse sendt til ${resent}. Trykk på lenken i den nyeste e-posten.`,
              `New confirmation sent to ${resent}. Tap the link in the newest email.`,
            )}
          </p>
        )}
        {landing === 'ok' && (
          <p role="status" className="rounded-xl bg-accent-soft/40 px-3 py-2.5 text-sm text-accent-strong">
            {t('E-posten er bekreftet. Logg inn for å starte.', 'Your email is confirmed. Log in to get started.')}
          </p>
        )}
        {reset === 'sent' && (
          <p role="status" className="rounded-xl bg-accent-soft/40 px-3 py-2.5 text-sm text-accent-strong">
            {t('Sjekk e-posten for en lenke til å lage nytt passord.', 'Check your email for a link to set a new password.')}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="mt-2 min-h-14 rounded-xl bg-accent text-lg font-semibold text-on-accent disabled:opacity-50"
        >
          {busy ? t('Logger inn …', 'Logging in …') : t('Logg inn', 'Log in')}
        </button>
        {backend.resetPassword && (
          <Button variant="ghost" onClick={(e) => void forgot.onSubmit(e as unknown as FormEvent)}>
            {t('Glemt passord?', 'Forgot password?')}
          </Button>
        )}
      </form>
      <p className="mt-6 text-center text-muted">
        {t('Ny her?', 'New here?')}{' '}
        <Link to="/signup" className="font-semibold text-accent-ink">
          {t('Lag konto', 'Create account')}
        </Link>
      </p>
      {backend.kind === 'local' && (
        <p className="mt-6 text-center text-sm text-faint">
          {t(
            'Kontoer lagres på enheten de ble laget på. Glemt passord kan ikke tilbakestilles uten sky-synk.',
            'Accounts are stored on the device they were created on. A forgotten password cannot be reset without cloud sync.',
          )}
        </p>
      )}
    </Shell>
  );
}

// Resultatet av bekreftelseslenken, lest én gang når appen starter (før ruteren endrer adressen).
const LANDING = typeof location === 'undefined' ? null : confirmLanding(location.href);

/** True når brukeren kommer fra lenken i bekreftelses-e-posten. */
export function isConfirmedLanding() {
  return new URLSearchParams(location.search).get('confirmed') === '1';
}
