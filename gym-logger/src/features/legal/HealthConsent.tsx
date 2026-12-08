import { useState } from 'react';
import { Sheet } from '../../components/ui';
import { PrivacyContent } from './PrivacyPage';
import { t } from '../../i18n';

/** Avkrysning for samtykke til kroppsdata i skyen (bare sky-kontoer). */
export function HealthConsent({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 rounded-xl bg-raised p-3">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-5 shrink-0 accent-[var(--color-accent)]"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="text-sm">
          {t(
            'Jeg er 16 år eller eldre og samtykker til at kroppsvekt, høyde, fødselsår, kjønn og kaloridagboka (hvis jeg bruker den) lagres i skyen for å beregne styrkenivå og kalorimål og synke mellom enheter.',
            'I am 16 or older and consent to my bodyweight, height, year of birth, sex and calorie diary (if I use it) being stored in the cloud to calculate my strength level and calorie goal and sync between devices.',
          )}
        </span>
      </label>
      <p className="mt-2 pl-8 text-[13px] text-faint">
        {t(
          'Uten samtykke, eller hvis du er under 16, blir disse bare på telefonen. Du kan trekke samtykket når som helst.',
          'Without consent, or if you are under 16, they stay on your phone only. You can withdraw consent at any time.',
        )}{' '}
        <button type="button" className="underline" onClick={() => setOpen(true)}>
          {t('Les personvernerklæringen', 'Read the privacy policy')}
        </button>
      </p>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('Personvern', 'Privacy')} tall>
        <PrivacyContent />
      </Sheet>
    </div>
  );
}
