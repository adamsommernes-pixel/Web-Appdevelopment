import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from '../../db/dexie';
import { useUser } from '../../auth/AuthProvider';
import { Button, Sheet } from '../../components/ui';
import { AdVideo } from '../../components/AdVideo';
import { setSocialMode, useSocialMode } from '../../lib/socialMode';
import { socialAvailable } from '../../social';
import { t } from '../../i18n';

// «Sosialt er her»: øverst på Hjem for alle kontoer, både trenings- og sosial konto (lokale kontoer
// uten nett ser filmen, men ikke «Prøv Sosialt»). Bilde fra reklamefilmen med ▶ (filmen åpnes med lyd), og «Prøv Sosialt» / «Åpne Sosialt».
// Kan først lukkes (×) etter at filmen er åpnet. Bytt NEWS_ID ved en ny nyhet, så vises kortet igjen for alle.
// 1.4: ny id, så kortet vises igjen også for dem som lukket det i 1.3 (nesten ingen så filmen da).
const NEWS_ID = 'socials-video-1.4';
const KEY = `news-dismissed:${NEWS_ID}`;
const WATCHED = `news-watched:${NEWS_ID}`;

/** Filmen i et ark, med «Prøv Sosialt» under (brukes fra Hjem og fra kontotype-valget). */
export function SocialsVideoSheet({ open, onClose, onTry }: { open: boolean; onClose: () => void; onTry?: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={t('Sosialt', 'Socials')} tall>
      {open && (
        <div className="flex flex-col items-center gap-4 pb-2">
          <AdVideo src="ad/socials.mp4" poster="ad/socials-poster.jpg" className="h-[62vh]" />
          {onTry && (
            <Button full onClick={onTry}>
              {t('Prøv Sosialt', 'Try Socials')}
            </Button>
          )}
          <p className="text-center text-[13px] text-faint">
            {t(
              'Du kan bytte når som helst under Profil → Innstillinger → Kontotype.',
              'You can switch any time under Profile → Settings → Account type.',
            )}
          </p>
        </div>
      )}
    </Sheet>
  );
}

export function NewsCard() {
  const user = useUser();
  const social = useSocialMode();
  const navigate = useNavigate();
  const seen = useLiveQuery(async () => ({ dismissed: !!(await db.kv.get(KEY)), watched: !!(await db.kv.get(WATCHED)) }), [], {
    dismissed: true,
    watched: false,
  });
  const [video, setVideo] = useState(false);
  if (seen.dismissed) return null;
  const canUse = socialAvailable(user);
  const close = () => void db.kv.put({ key: KEY, value: new Date().toISOString() });
  const watch = () => {
    setVideo(true);
    void db.kv.put({ key: WATCHED, value: new Date().toISOString() });
  };
  const tryIt = () => void (social ? Promise.resolve() : setSocialMode(user.id, true)).then(() => navigate('/social'));

  return (
    <div>
      {/* Én linje: nytt, hva og «Se filmen». One quiet line. */}
      <section aria-labelledby="socials-news" className="home-block flex items-center gap-3 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-pencil">{t('Nytt', 'New')}</p>
          <h2 id="socials-news" className="truncate">
            {t('Sosialt er her', 'Socials is here')}
          </h2>
        </div>
        <button type="button" onClick={watch} className="min-h-11 px-1 text-sm font-semibold text-accent-ink">
          {t('Se filmen', 'Watch video')}
        </button>
        {/* «Skjul» først etter at filmen er åpnet. */}
        {seen.watched && (
          <button type="button" onClick={close} className="min-h-11 px-1 text-sm text-pencil">
            {t('Skjul', 'Dismiss')}
          </button>
        )}
      </section>
      <SocialsVideoSheet open={video} onClose={() => setVideo(false)} onTry={social || !canUse ? undefined : tryIt} />
    </div>
  );
}
