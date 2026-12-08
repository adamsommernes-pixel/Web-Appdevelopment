import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { IconButton } from '../../components/ui';
import { t } from '../../i18n';
import { isStandalone, promptInstall, useCanInstall } from '../../lib/pwa';

const KEY = 'gym-install-hint-dismissed';

function readDismissed() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Viser hvordan appen legges på hjemskjermen, når den kjøres i en vanlig nettleserfane. */
export function InstallHint() {
  const [hidden, setHidden] = useState(() => __ARTIFACT__ || isStandalone() || readDismissed());
  const canInstall = useCanInstall();
  if (hidden) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <div className="flex items-start gap-3 rounded-xl border border-accent/40 bg-accent-soft/30 p-3">
      <Icon name="share" className="mt-0.5 shrink-0 text-accent-ink" />
      <p className="flex-1 text-sm">
        <span className="font-semibold">{t('Installer appen', 'Install the app')}: </span>
        {ios
          ? t('Del → «Legg til på Hjem-skjerm».', 'Share → “Add to Home Screen”.')
          : t('nettlesermenyen → «Installer app».', 'browser menu → “Install app”.')}
        {canInstall && (
          <button
            type="button"
            className="mt-2 flex min-h-10 items-center gap-2 rounded-xl bg-accent px-4 font-semibold text-on-accent"
            onClick={async () => {
              if (await promptInstall()) setHidden(true);
            }}
          >
            <Icon name="download" size={18} /> {t('Installer appen', 'Install the app')}
          </button>
        )}
      </p>
      <IconButton
        icon="x"
        label={t('Skjul', 'Hide')}
        className="-mt-2 -mr-2"
        onClick={() => {
          try {
            localStorage.setItem(KEY, '1');
          } catch {
            /* ignorer */
          }
          setHidden(true);
        }}
      />
    </div>
  );
}
