import { showToast } from '../../components/toast';
import { updateSet } from '../../db/repo';
import type { WorkoutSet } from '../../db/types';
import { blockedSetMessage, checkSetWeight, jumpFixLabel, jumpSetMessage } from '../../lib/weightCheck';

/**
 * Lagrer en ny vekt på et set gjennom vektvakta. Over taket: lagres ikke, og du får beskjed.
 * Langt over din beste: lagres, men et varsel spør om det er en skrivefeil, med en knapp som retter
 * (til vekten delt på ti, eller tilbake til forrige vekt). Returnerer true når vekten ble lagret.
 *
 * Saves a new set weight through the weight guard. Over the cap: not saved. Far above your best:
 * saved, with a toast asking if it's a typo and a button to fix it. Returns true when saved.
 */
export async function saveSetWeight(
  set: Pick<WorkoutSet, 'id' | 'weight'>,
  kg: number,
  refKg: number,
  unit: 'kg' | 'lbs',
  extra: Partial<Pick<WorkoutSet, 'reps'>> = {},
): Promise<boolean> {
  const check = checkSetWeight(kg, refKg);
  if (check.level === 'block') {
    if (Object.keys(extra).length) await updateSet(set.id, extra);
    showToast(blockedSetMessage(kg, unit), undefined, 7000);
    return false;
  }
  const before = set.weight;
  await updateSet(set.id, { weight: kg, ...extra });
  if (check.level === 'jump' && kg !== before) {
    const fixTo = check.suggestKg ?? before;
    showToast(
      jumpSetMessage(kg, check.refKg, unit),
      { label: jumpFixLabel(check.suggestKg, unit), onClick: () => void updateSet(set.id, { weight: fixTo }) },
      9000,
    );
  }
  return true;
}
