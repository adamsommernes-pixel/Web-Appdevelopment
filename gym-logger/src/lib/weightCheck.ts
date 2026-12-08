import { estimate1RM, type SetLike } from './calc';
import { num, toDisplay } from './format';
import { t } from '../i18n';

// Vektvakt: stopper umulige vekter og spør når en vekt er langt over det du har løftet før.
// Tastefeil som 1000 i stedet for 100 ødelegger rekorder, styrkenivå og ledertavler, så appen
// sier fra med en gang, mens du fortsatt står med vekta. Ekte rekorder blir aldri stoppet:
// over «hopp»-grensen får du bare et spørsmål med en knapp for å rette, og settet lagres som skrevet.
//
// Weight guard: blocks impossible weights and asks when a weight is far above anything you have
// lifted before. Real PRs are never blocked; a big jump only shows a question with a fix button.

/** Høyeste vekt per set appen godtar. Samme grense som serveren bruker for utfordringer (migrering 015). */
export const MAX_SET_KG = 600;

/** Kroppsvekt utenfor dette er nesten sikkert en tastefeil. Bodyweight outside this is almost surely a typo. */
export const MIN_BODYWEIGHT_KG = 25;
export const MAX_BODYWEIGHT_KG = 300;

/** Spør når vekten er mer enn dette ganger din beste beregnede 1RM for øvelsen ... */
export const JUMP_FACTOR = 1.5;
/** ... og minst så mange kilo over, så lette manualer (4 → 8 kg) ikke gir falsk alarm. */
export const JUMP_MIN_KG = 10;
/** Kroppsvekt: spør når den avviker mer enn dette (andel) fra forrige måling. */
export const BODYWEIGHT_JUMP = 0.2;

export type SetWeightCheck =
  | { level: 'ok' }
  /** Over taket: lagres ikke. Over the cap: not saved. */
  | { level: 'block'; maxKg: number }
  /** Langt over tidligere: lagres, men appen spør. `suggestKg` er en trolig ment vekt (en null for mye). */
  | { level: 'jump'; refKg: number; suggestKg: number | null };

/** Beste beregnede 1RM (Epley) fra tidligere fullførte arbeidssett. 0 når øvelsen er ny. */
export function referenceKg(prior: SetLike[]): number {
  let best = 0;
  for (const s of prior) {
    if (!s.completed_at || s.set_type === 'warmup' || s.weight <= 0) continue;
    best = Math.max(best, estimate1RM(s.weight, Math.max(1, Math.min(s.reps, 30))));
  }
  return best;
}

/** Er dette et rimelig hopp fra referansen? `refKg` = 0 betyr ingen historikk, da sjekkes bare taket. */
const isJump = (kg: number, refKg: number) => refKg > 0 && kg > refKg * JUMP_FACTOR && kg - refKg >= JUMP_MIN_KG;

/**
 * Sjekker vekten på et set (i kg) mot taket og mot din egen historikk for øvelsen.
 * Checks a set's weight (kg) against the hard cap and the user's own history for the exercise.
 */
export function checkSetWeight(kg: number, refKg: number): SetWeightCheck {
  if (!(kg > 0)) return { level: 'ok' };
  if (kg > MAX_SET_KG) return { level: 'block', maxKg: MAX_SET_KG };
  if (!isJump(kg, refKg)) return { level: 'ok' };
  // En null for mye (100 → 1000, 62,5 → 625): foreslå vekten delt på ti hvis den passer med historikken.
  const tenth = Math.round((kg / 10) * 100) / 100;
  const suggestKg = tenth >= refKg * 0.3 && !isJump(tenth, refKg) ? tenth : null;
  return { level: 'jump', refKg, suggestKg };
}

export type BodyweightCheck = { level: 'ok' } | { level: 'block'; minKg: number; maxKg: number } | { level: 'jump'; previousKg: number };

/** Sjekker en ny kroppsvekt mot rimelige grenser og forrige måling (`previousKg` 0 = ingen). */
export function checkBodyweight(kg: number, previousKg: number): BodyweightCheck {
  if (!(kg > 0)) return { level: 'ok' };
  if (kg < MIN_BODYWEIGHT_KG || kg > MAX_BODYWEIGHT_KG) {
    return { level: 'block', minKg: MIN_BODYWEIGHT_KG, maxKg: MAX_BODYWEIGHT_KG };
  }
  if (previousKg > 0 && Math.abs(kg - previousKg) / previousKg > BODYWEIGHT_JUMP) return { level: 'jump', previousKg };
  return { level: 'ok' };
}

// ---------- Tekster / messages ----------

const w = (kg: number, unit: 'kg' | 'lbs') => `${num(toDisplay(kg, unit), 1)} ${unit}`;

/** Tekst når et set er over taket. */
export function blockedSetMessage(kg: number, unit: 'kg' | 'lbs') {
  return t(
    `${w(kg, unit)} er mer enn RepGrade tar imot (høyst ${w(MAX_SET_KG, unit)} per sett). Sjekk vekten.`,
    `${w(kg, unit)} is more than RepGrade accepts (at most ${w(MAX_SET_KG, unit)} per set). Check the weight.`,
  );
}

/** Tekst når et set er langt over det du har løftet før. */
export function jumpSetMessage(kg: number, refKg: number, unit: 'kg' | 'lbs') {
  return t(
    `${w(kg, unit)}? Det er langt over din beste på denne øvelsen (ca. ${w(refKg, unit)} beregnet 1RM). Skrivefeil?`,
    `${w(kg, unit)}? That's far above your best on this exercise (about ${w(refKg, unit)} estimated 1RM). Typo?`,
  );
}

/** Knappen i varselet: «Mente du 100 kg?» eller «Angre». */
export function jumpFixLabel(suggestKg: number | null, unit: 'kg' | 'lbs') {
  return suggestKg ? t(`Bruk ${w(suggestKg, unit)}`, `Use ${w(suggestKg, unit)}`) : t('Angre', 'Undo');
}

export function blockedBodyweightMessage(unit: 'kg' | 'lbs') {
  const lo = w(MIN_BODYWEIGHT_KG, unit);
  const hi = w(MAX_BODYWEIGHT_KG, unit);
  return t(`Kroppsvekten må være mellom ${lo} og ${hi}. Sjekk tallet.`, `Bodyweight must be between ${lo} and ${hi}. Check the number.`);
}

export function jumpBodyweightMessage(kg: number, previousKg: number, unit: 'kg' | 'lbs') {
  return t(
    `${w(kg, unit)} er langt fra forrige måling (${w(previousKg, unit)}). Trykk Logg igjen hvis det stemmer.`,
    `${w(kg, unit)} is far from your last entry (${w(previousKg, unit)}). Tap Log again if it's right.`,
  );
}
