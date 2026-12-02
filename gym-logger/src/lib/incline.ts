import { searchNames } from './exerciseName';

// Benkevinkel: skrå, nedover og sittende øvelser får et felt for vinkelen i grader.
// Incline: incline, decline and seated exercises get a field for the bench angle in degrees.
const PATTERN = /incline|decline|seated|skrå|nedover|sittende/i;

export const INCLINE_MIN = -30;
export const INCLINE_MAX = 90;
export const INCLINE_STEP = 5;

/** Har øvelsen en benk med vinkel (ut fra navnet på norsk eller engelsk)? */
export function supportsIncline(ex: { id: string; name: string; custom?: number } | undefined): boolean {
  return !!ex && searchNames(ex).some((n) => PATTERN.test(n));
}

/** Holder vinkelen innenfor det databasen godtar, i hele grader. */
export function clampIncline(v: number): number {
  return Math.max(INCLINE_MIN, Math.min(INCLINE_MAX, Math.round(v)));
}
