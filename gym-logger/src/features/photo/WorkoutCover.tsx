// Forsidebilde for en økt: ta et bilde eller velg fra biblioteket. Vises øverst på økta og i feeden hvis økta
// er delt. Cover photo for a workout: take one or pick from the library.
import { useRef, useState } from 'react';
import { removePhoto, setPhoto, usePhotoUrl } from '../../db/repo';
import { preparePhoto } from '../../lib/photo';
import { ActionList, Sheet } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { showToast } from '../../components/toast';
import { t } from '../../i18n';

export function WorkoutCover({ workoutId, className = '' }: { workoutId: string; className?: string }) {
  const url = usePhotoUrl(workoutId);
  const input = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);

  const pick = () => {
    setMenu(false);
    input.current?.click();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      await setPhoto(workoutId, await preparePhoto(file));
    } catch {
      showToast(t('Kunne ikke bruke bildet. Prøv et annet.', 'Could not use that photo. Try another one.'));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className={className}>
      {/* Uten `capture` lar iOS og Android deg velge mellom kamera og bildebibliotek. */}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="cover-input"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      {url ? (
        <button
          type="button"
          onClick={() => setMenu(true)}
          className="block w-full overflow-hidden rounded-2xl bg-surface"
          aria-label={t('Forsidebilde. Trykk for å endre', 'Cover photo. Tap to change')}
        >
          <img src={url} alt="" className="aspect-[4/3] w-full object-cover" />
        </button>
      ) : (
        <button
          type="button"
          onClick={pick}
          disabled={busy}
          className="flex w-full items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-left text-muted"
        >
          <Icon name="camera" size={20} />
          <span className="flex-1">{busy ? t('Legger til …', 'Adding …') : t('Legg til bilde', 'Add photo')}</span>
        </button>
      )}
      <Sheet open={menu} onClose={() => setMenu(false)} title={t('Forsidebilde', 'Cover photo')}>
        <ActionList
          actions={[
            { label: t('Bytt bilde', 'Change photo'), icon: 'camera', onClick: pick },
            {
              label: t('Fjern bilde', 'Remove photo'),
              icon: 'trash',
              danger: true,
              onClick: () => {
                setMenu(false);
                void removePhoto(workoutId);
              },
            },
          ]}
        />
      </Sheet>
    </div>
  );
}
