// Korte forklaringer på treningsord (1RM, rekord, volum) for nye brukere: en liten (i)-knapp som viser
// forklaringen. Short explanations of training terms for beginners: a small (i) button.
import { Icon } from './Icon';
import { showInfo } from './confirm';
import { t } from '../i18n';

export type Term = 'e1rm' | 'pr' | 'volume';

export const TERMS: Record<Term, { name: () => string; text: () => string }> = {
  e1rm: {
    name: () => t('1RM', '1RM'),
    text: () =>
      t(
        'Beregnet 1RM er hvor mye du trolig klarer å løfte én gang, regnet ut fra vekt og reps i settene dine. Du trenger aldri å teste det.',
        'Estimated 1RM is how much you could probably lift once, worked out from the weight and reps in your sets. You never need to test it.',
      ),
  },
  pr: {
    name: () => t('rekord', 'PR'),
    text: () =>
      t(
        'En rekord (PR) er ditt beste noensinne på en øvelse: tyngste sett, flest reps eller høyeste beregnede 1RM.',
        'A record (PR) is your best ever on an exercise: heaviest set, most reps or highest estimated 1RM.',
      ),
  },
  volume: {
    name: () => t('volum', 'volume'),
    text: () =>
      t(
        'Volum er vekt × reps lagt sammen for alle settene. Det viser hvor mye arbeid du har gjort totalt.',
        'Volume is weight × reps added up over all your sets. It shows how much work you did in total.',
      ),
  },
};

export function TermInfo({ term, className = '' }: { term: Term; className?: string }) {
  return (
    <button
      type="button"
      aria-label={t(`Hva betyr ${TERMS[term].name()}?`, `What does ${TERMS[term].name()} mean?`)}
      onClick={() => void showInfo(TERMS[term].text())}
      className={`inline-grid size-8 shrink-0 place-items-center rounded-full text-faint active:bg-raised ${className}`}
    >
      <Icon name="info" size={16} />
    </button>
  );
}
