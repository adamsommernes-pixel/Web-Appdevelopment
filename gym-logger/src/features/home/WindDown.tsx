import { useState } from 'react';
import { backupFileName, downloadJSON, exportBackup, markBackedUp } from '../../db/backup';
import { useWhatsNewOpen } from '../../components/whatsNew';
import { Button } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';

// RepGrade utvikles ikke lenger (desember 2026). Appen blir liggende ute, men får sjelden oppdateringer.
// - WindDownNotice: popup én gang per enhet (huskes i localStorage).
// - WindDownBanner: fast beskjed øverst på Hjem, kan ikke lukkes.
// RepGrade is no longer actively developed. One-time popup + a permanent Home banner.

export const WIND_DOWN_KEY = 'repgrade-wind-down-seen';

const seen = () => {
  try {
    return localStorage.getItem(WIND_DOWN_KEY) !== null;
  } catch {
    return false;
  }
};

async function downloadBackup() {
  downloadJSON(await exportBackup(), backupFileName('json'));
  await markBackedUp();
}

export const windDownTitle = () => t('RepGrade utvikles ikke lenger', 'RepGrade is no longer being developed');

export function WindDownNotice() {
  const newsOpen = useWhatsNewOpen();
  const [open, setOpen] = useState(() => !__ARTIFACT__ && !seen());
  if (!open || newsOpen) return null;

  const close = () => {
    try {
      localStorage.setItem(WIND_DOWN_KEY, new Date().toISOString());
    } catch {
      /* lagring utilgjengelig */
    }
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wind-down-title"
      className="pt-safe pb-safe fixed inset-0 z-[90] flex animate-fade items-end justify-center bg-black/45 px-2 pb-2 sm:items-center"
    >
      <div className="on-glass glass-strong w-full max-w-xl animate-sheet rounded-[2rem] px-5 pt-6 pb-6">
        <span className="grid size-11 place-items-center rounded-2xl bg-warn/15 text-warn">
          <Icon name="info" size={22} />
        </span>
        <h2 id="wind-down-title" className="mt-3 text-2xl font-bold">
          {windDownTitle()}
        </h2>
        <p className="mt-1 text-muted">
          {t(
            'Appen blir liggende ute og du kan fortsatt bruke den, men det kommer sjelden oppdateringer, og vi kan ikke love at alt fungerer knirkefritt. Ta gjerne en backup av treningen din.',
            "The app stays online and you can keep using it, but updates will be rare and we can't promise everything will run smoothly. We recommend downloading a backup of your training.",
          )}
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={close}
            className="flex min-h-14 items-center justify-center glass-tint press rounded-full px-4 text-lg font-semibold"
          >
            {t('Skjønner', 'Got it')}
          </button>
          <button
            type="button"
            onClick={() => void downloadBackup()}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold active:bg-line"
          >
            <Icon name="download" size={18} />
            {t('Last ned backup', 'Download backup')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function WindDownBanner() {
  return (
    <section aria-labelledby="wind-down-banner" className="card border-warn/50 p-3.5" data-wind-down>
      <div className="flex gap-3">
        <Icon name="info" size={20} className="mt-0.5 shrink-0 text-warn" />
        <div className="min-w-0">
          <h2 id="wind-down-banner" className="font-bold">
            {windDownTitle()}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {t(
              'Appen er fortsatt oppe, men vi kan ikke garantere at alt fungerer knirkefritt.',
              "The app stays online, but we can't guarantee it will run smoothly.",
            )}
          </p>
          <Button variant="secondary" icon="download" className="mt-2.5 min-h-10 px-3.5 text-sm" onClick={() => void downloadBackup()}>
            {t('Last ned backup', 'Download backup')}
          </Button>
        </div>
      </div>
    </section>
  );
}
