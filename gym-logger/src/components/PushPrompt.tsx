import { useEffect, useState } from 'react';
import { useSetting } from '../lib/settings';
import { enableRestPush, pushStatus } from '../lib/push';
import { useUser } from '../auth/AuthProvider';
import { Button } from './ui';
import { Icon } from './Icon';
import { t } from '../i18n';

const ASKED_KEY = 'repgrade-push-asked';
const asked = () => {
  try {
    return !!localStorage.getItem(ASKED_KEY);
  } catch {
    return true;
  }
};
const markAsked = () => {
  try {
    localStorage.setItem(ASKED_KEY, new Date().toISOString());
  } catch {
    /* ignorer */
  }
};

/** Skal vi spørre? Bare med sky-konto, når varsler er mulig, ikke allerede på, ikke blokkert og ikke spurt før. */
export function shouldAskForPush(opts: {
  cloud: boolean;
  status: ReturnType<typeof pushStatus>;
  enabled: boolean;
  permission: string;
  asked: boolean;
}) {
  return opts.cloud && opts.status === 'ready' && !opts.enabled && opts.permission === 'default' && !opts.asked;
}

/**
 * «Få varsel når pausen er over»: vises én gang, første gang en hviletimer starter (da gir varselet
 * mening). «Slå på» ber om lov direkte i trykket, som iPhone krever.
 */
export function PushPrompt() {
  const user = useUser();
  const timer = useSetting('restTimer');
  const enabled = useSetting('restPush');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!timer || open) return;
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'denied';
    if (shouldAskForPush({ cloud: user.kind === 'cloud', status: pushStatus(), enabled, permission, asked: asked() })) {
      markAsked();
      setOpen(true);
    }
  }, [timer, enabled, open, user.kind]);

  if (!open) return null;
  const close = () => setOpen(false);
  return (
    <PushPromptView
      busy={busy}
      error={error}
      onClose={close}
      onEnable={async () => {
        setBusy(true);
        setError(null);
        try {
          await enableRestPush();
          close();
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

/** Selve dialogen (skilt ut så den kan vises i forhåndsvisning og skjermbilder). */
export function PushPromptView({
  busy,
  error,
  onEnable,
  onClose,
}: {
  busy: boolean;
  error: string | null;
  onEnable: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center animate-fade bg-black/45 p-2 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="push-prompt-title"
    >
      <div className="on-glass glass-strong mb-[max(0rem,env(safe-area-inset-bottom))] w-full max-w-md animate-sheet rounded-[2rem] p-5">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent-strong">
          <Icon name="timer" size={28} />
        </div>
        <h2 id="push-prompt-title" className="mt-4 text-center text-xl font-bold">
          {t('Få beskjed når pausen er over', 'Get notified when rest is over')}
        </h2>
        <p className="mt-2 text-center text-sm text-muted">
          {t(
            'Lås telefonen eller bytt app mens du hviler. RepGrade sier fra med lyd og vibrasjon når det er tid for neste set.',
            'Lock your phone or switch apps while you rest. RepGrade lets you know with sound and vibration when it is time for the next set.',
          )}
        </p>
        <div className="mt-4 rounded-xl bg-raised px-3 py-2.5 text-sm">
          <span className="font-semibold">{t('Pausen er over', 'Rest is over')}</span>
          <span className="block text-muted">{t('Benkpress – neste set', 'Bench press – next set')}</span>
        </div>
        {error && <p className="mt-3 text-center text-sm text-danger">{error}</p>}
        <div className="mt-5 flex flex-col gap-2">
          <Button full className="min-h-12 text-base" disabled={busy} onClick={onEnable}>
            {busy ? t('Slår på …', 'Turning on …') : t('Slå på varsler', 'Turn on notifications')}
          </Button>
          <Button full variant="ghost" onClick={onClose}>
            {t('Ikke nå', 'Not now')}
          </Button>
        </div>
        <p className="mt-2 text-center text-[13px] text-faint">
          {t('Du kan endre dette under Profil → Innstillinger når som helst.', 'You can change this under Profile → Settings at any time.')}
        </p>
      </div>
    </div>
  );
}

// ---------- «Ikke gå glipp av noe»: én gang på Hjem for dem som ikke har slått på varsler ----------
const ONBOARD_KEY = 'repgrade-push-onboard-1';
const onboardSeen = () => {
  try {
    return !!localStorage.getItem(ONBOARD_KEY);
  } catch {
    return true;
  }
};

/**
 * Vises én gang per enhet på Hjem, for sky-kontoer der varsler er mulig men ikke slått på (og ikke blokkert),
 * også om de sa «Ikke nå» til pausevarselet før. Venter til ingen annen dialog er åpen, og aldri under en økt.
 */
export function PushOnboard({ workoutActive, eligible }: { workoutActive: boolean; eligible: boolean }) {
  const user = useUser();
  const enabled = useSetting('restPush');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // eligible: minst én fullført økt (nye brukere blir spurt i første økt, når pausetimeren starter)
    if (open || !eligible || workoutActive || enabled || user.kind !== 'cloud' || onboardSeen()) return;
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'denied';
    if (pushStatus() !== 'ready' || permission !== 'default') return;
    // Litt etter at Hjem er åpnet, og bare når ingen annen dialog (nyheter, kontotype osv.) er oppe
    const id = setInterval(() => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      clearInterval(id);
      try {
        localStorage.setItem(ONBOARD_KEY, new Date().toISOString());
      } catch {
        /* ignorer */
      }
      setOpen(true);
    }, 1500);
    return () => clearInterval(id);
  }, [open, eligible, workoutActive, enabled, user.kind]);

  if (!open) return null;
  const close = () => setOpen(false);
  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center animate-fade bg-black/45 p-2 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="push-onboard-title"
    >
      <div className="on-glass glass-strong mb-[max(0rem,env(safe-area-inset-bottom))] w-full max-w-md animate-sheet rounded-[2rem] p-5">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent-strong">
          <Icon name="bell" size={28} />
        </div>
        <h2 id="push-onboard-title" className="mt-4 text-center text-xl font-bold">
          {t('Ikke gå glipp av noe', "Don't miss a thing")}
        </h2>
        <p className="mt-2 text-center text-sm text-muted">
          {t(
            'Slå på varsler, så sier RepGrade fra når det betyr noe.',
            'Turn on notifications and RepGrade lets you know when it matters.',
          )}
        </p>
        <ul className="mt-4 flex flex-col gap-2.5 text-sm">
          <li className="flex gap-3 rounded-xl bg-raised px-3 py-2.5">
            <Icon name="timer" size={20} className="mt-0.5 shrink-0 text-accent" />
            <span>
              <span className="block font-semibold">{t('Pausen er over', 'Rest is over')}</span>
              <span className="block text-muted">
                {t(
                  'Lyd og vibrasjon når det er tid for neste set, også med låst telefon.',
                  "Sound and vibration when it's time for the next set, even with your phone locked.",
                )}
              </span>
            </span>
          </li>
          <li className="flex gap-3 rounded-xl bg-raised px-3 py-2.5">
            <Icon name="sparkle" size={20} className="mt-0.5 shrink-0 text-accent" />
            <span>
              <span className="block font-semibold">{t('Viktige nyheter', 'Important news')}</span>
              <span className="block text-muted">
                {t(
                  'Nye funksjoner og beskjeder om RepGrade. Sjelden, aldri reklame.',
                  'New features and updates about RepGrade. Rarely, never ads.',
                )}
              </span>
            </span>
          </li>
        </ul>
        {error && <p className="mt-3 text-center text-sm text-danger">{error}</p>}
        <div className="mt-5 flex flex-col gap-2">
          <Button
            full
            className="min-h-12 text-base"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await enableRestPush();
                close();
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? t('Slår på …', 'Turning on …') : t('Slå på varsler', 'Turn on notifications')}
          </Button>
          <Button full variant="ghost" onClick={close}>
            {t('Ikke nå', 'Not now')}
          </Button>
        </div>
        <p className="mt-2 text-center text-[13px] text-faint">
          {t('Du kan endre dette under Profil → Innstillinger når som helst.', 'You can change this under Profile → Settings at any time.')}
        </p>
      </div>
    </div>
  );
}
