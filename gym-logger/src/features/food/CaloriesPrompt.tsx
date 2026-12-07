import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useUser } from '../../auth/AuthProvider';
import { db } from '../../db/dexie';
import { getProfile } from '../../db/repo';
import { useWhatsNewOpen } from '../../components/whatsNew';
import { setSetting } from '../../lib/settings';
import { socialAvailable } from '../../social';
import { CHOSEN_KEY } from '../social/AccountTypePrompt';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';

/**
 * Én gang for brukere fra før 2.0: vil du bruke kaloridagboka? Nye brukere svarer i oppstarten.
 * Vises etter «Nytt i denne versjonen» og kontotype-valget, så det aldri kommer to spørsmål oppå hverandre.
 * Once for existing users: do you want the calorie diary? Shown after the other prompts.
 */
export function CaloriesPrompt() {
  const user = useUser();
  const navigate = useNavigate();
  const newsOpen = useWhatsNewOpen();
  // Leses rett fra kv, så spørsmålet ikke blinker før innstillingen er lastet.
  // Venter også til kontotype-spørsmålet er besvart. Waits for the account-type prompt too.
  const state = useLiveQuery(
    async () => ({
      chosen: ((await db.kv.get('calories'))?.value as boolean | undefined) ?? null,
      accountPending: !(await db.kv.get(CHOSEN_KEY)) && (await getProfile(user.id))?.social !== 1 && socialAvailable(user),
    }),
    [user.id],
  );
  if (!state || state.chosen !== null || newsOpen || state.accountPending) return null;

  const choose = async (on: boolean) => {
    await setSetting('calories', on);
    if (on) navigate('/food?setup=1');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calories-title"
      className="pt-safe pb-safe fixed inset-0 z-[80] flex animate-fade items-end justify-center bg-black/75 sm:items-center"
    >
      <div className="w-full max-w-xl animate-sheet rounded-t-2xl border-t border-line bg-surface px-5 pt-6 pb-6 sm:rounded-2xl">
        <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-on-accent uppercase">{t('Nytt', 'New')}</span>
        <h2 id="calories-title" className="mt-2 text-2xl font-bold">
          {t('Vil du telle kalorier?', 'Do you want to count calories?')}
        </h2>
        <p className="mt-1 text-muted">
          {t(
            'RepGrade har fått en kaloridagbok. Søk blant 2100 matvarer fra Matvaretabellen eller ferdigvarer i Open Food Facts, sett et dagsmål, og se kaloriene på Hjem. Det er helt valgfritt.',
            'RepGrade now has a calorie diary. Search 2,100 foods from Matvaretabellen or packaged food in Open Food Facts, set a daily goal and see your calories on Home. It is completely optional.',
          )}
        </p>
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => void choose(true)}
            className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-lg font-semibold text-on-accent active:scale-[0.99]"
          >
            <Icon name="flame" size={20} />
            {t('Ja, bruk kaloridagbok', 'Yes, use the calorie diary')}
          </button>
          <button
            type="button"
            onClick={() => void choose(false)}
            className="flex min-h-12 items-center justify-center rounded-xl px-4 font-semibold active:bg-line"
          >
            {t('Nei takk, bare trening', 'No thanks, just training')}
          </button>
        </div>
        <p className="mt-3 text-center text-[13px] text-faint">
          {t('Du kan endre dette når som helst under Profil → Innstillinger.', 'You can change this any time under Profile → Settings.')}
        </p>
      </div>
    </div>
  );
}
