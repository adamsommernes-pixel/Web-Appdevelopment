// Tidsrom for data og grafer: 4 uker, 3 måneder, 12 måneder eller et bestemt år. Stolpene er alltid uker.
// (7d og 30d finnes fortsatt i typen for gamle lagrede valg, men vises ikke lenger.)
// Valget huskes (per enhet) og gjelder alle sider, så brukeren slipper å velge på nytt.
import type { Workout, WorkoutSet } from '../db/types';
import { countsAsWork } from './calc';
import { locale, t } from '../i18n';

export type Range = { kind: '7d' } | { kind: '30d' } | { kind: '4w' } | { kind: '3m' } | { kind: '12m' } | { kind: 'year'; year: number };

const DAY = 86_400_000;

export interface Bounds {
  from: number;
  to: number;
  /** Antall dager i perioden (brukes til «per uke»-beregninger). */
  days: number;
  /** Hvordan stolpene grupperes. */
  bucket: 'day' | 'week' | 'month';
}

export const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Mandag kl. 00 i uka som `ms` ligger i. Monday 00:00 of the week `ms` is in. */
export const startOfWeek = (ms: number) => {
  const d = new Date(startOfDay(ms));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};

export function rangeBounds(r: Range, now = Date.now()): Bounds {
  if (r.kind === 'year') {
    const from = new Date(r.year, 0, 1).getTime();
    const end = new Date(r.year + 1, 0, 1).getTime() - 1;
    const to = Math.min(end, now);
    // Uker også for et helt år: «timer i uka» er det som betyr noe. Weeks for a whole year too.
    return { from, to, days: Math.max(1, Math.ceil((to - from) / DAY)), bucket: 'week' };
  }
  if (r.kind === '4w') {
    // 4 hele uker (inkludert denne). 4 whole weeks, this one included.
    const from = startOfWeek(now) - 3 * 7 * DAY;
    return { from, to: now, days: Math.ceil((now - from) / DAY), bucket: 'week' };
  }
  if (r.kind === '3m') {
    // 13 hele uker (inkludert denne), som stolper per uke. 13 whole weeks, one bar per week.
    const from = startOfWeek(now) - 12 * 7 * DAY;
    return { from, to: now, days: Math.ceil((now - from) / DAY), bucket: 'week' };
  }
  if (r.kind === '12m') {
    const d = new Date(now);
    const from = new Date(d.getFullYear(), d.getMonth() - 11, 1).getTime();
    return { from, to: now, days: Math.ceil((now - from) / DAY), bucket: 'week' };
  }
  const n = r.kind === '7d' ? 7 : 30;
  return { from: startOfDay(now) - (n - 1) * DAY, to: now, days: n, bucket: 'day' };
}

export const inRange = (iso: string | null | undefined, b: Bounds) => {
  if (!iso) return false;
  const ms = Date.parse(iso);
  return ms >= b.from && ms <= b.to;
};

export function rangeLabel(r: Range): string {
  switch (r.kind) {
    case '7d':
      return t('Siste 7 dager', 'Last 7 days');
    case '30d':
      return t('Siste 30 dager', 'Last 30 days');
    case '4w':
      return t('Siste 4 uker', 'Last 4 weeks');
    case '3m':
      return t('Siste 3 måneder', 'Last 3 months');
    case '12m':
      return t('Siste 12 måneder', 'Last 12 months');
    default:
      return t(`I ${r.year}`, `In ${r.year}`);
  }
}

/**
 * Volum, antall økter og treningstid (minutter) per uke (eller per dag for gamle 7 d / 30 d), eldste først.
 * Volume, workouts and training time (minutes) per week (per day for the legacy 7 d / 30 d ranges), oldest first.
 */
export function periodSeries(workouts: Workout[], sets: WorkoutSet[], r: Range, now = Date.now()) {
  const b = rangeBounds(r, now);
  const key = (ms: number) => {
    if (b.bucket === 'week') return `w${startOfWeek(ms)}`;
    const d = new Date(ms);
    return b.bucket === 'day' ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : `${d.getFullYear()}-${d.getMonth()}`;
  };
  const buckets: { key: string; start: number; x: string; volume: number; workouts: number; minutes: number }[] = [];
  if (b.bucket === 'day') {
    for (let ms = startOfDay(b.from); ms <= b.to; ms += DAY) {
      const d = new Date(ms);
      buckets.push({ key: key(ms), start: ms, x: `${d.getDate()}.${d.getMonth() + 1}`, volume: 0, workouts: 0, minutes: 0 });
    }
  } else if (b.bucket === 'week') {
    // Hele uker; legg til et døgn i steget og rund av, så sommertid ikke forskyver. Add a day margin so DST doesn't shift.
    for (let ms = startOfWeek(b.from); ms <= b.to; ms = startOfWeek(ms + 8 * DAY)) {
      const d = new Date(ms);
      buckets.push({
        key: key(ms),
        start: ms,
        x: d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }).replace('.', ''),
        volume: 0,
        workouts: 0,
        minutes: 0,
      });
    }
  } else {
    const d = new Date(b.from);
    for (let m = new Date(d.getFullYear(), d.getMonth(), 1); m.getTime() <= b.to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      buckets.push({
        key: key(m.getTime()),
        start: m.getTime(),
        x: m.toLocaleDateString(locale(), { month: 'short' }).replace('.', ''),
        volume: 0,
        workouts: 0,
        minutes: 0,
      });
    }
  }
  const byKey = new Map(buckets.map((x) => [x.key, x]));
  const done = workouts.filter((w) => !w.deleted && w.ended_at && inRange(w.started_at, b));
  const wMap = new Map(done.map((w) => [w.id, w]));
  for (const w of done) {
    const x = byKey.get(key(Date.parse(w.started_at)));
    if (!x) continue;
    x.workouts++;
    // Treningstid, uten åpenbart glemte økter (over 5 timer). Training time, skipping workouts left running for 5+ hours.
    const min = (Date.parse(w.ended_at!) - Date.parse(w.started_at)) / 60_000;
    if (min > 0 && min < 300) x.minutes += min;
  }
  for (const s of sets) {
    const w = wMap.get(s.workout_id);
    if (!w || s.deleted || !countsAsWork(s)) continue;
    const x = byKey.get(key(Date.parse(w.started_at)));
    if (x) x.volume += s.weight * s.reps;
  }
  return buckets;
}

/** År som har data (nyeste først), alltid med inneværende år. */
export function yearsWithData(dates: (string | null | undefined)[], now = new Date()): number[] {
  const ys = new Set<number>([now.getFullYear()]);
  for (const d of dates) if (d) ys.add(new Date(d).getFullYear());
  return [...ys].sort((a, b) => b - a);
}

/** ISO-ukenummer (uke 1 = uka med årets første torsdag). ISO week number. */
export function isoWeek(ms: number): number {
  const d = new Date(ms);
  const date = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(date.getFullYear(), 0, 4);
  return 1 + Math.round(((date.getTime() - week1.getTime()) / DAY - 3 + ((week1.getDay() + 6) % 7)) / 7);
}

/**
 * Timer per uke fra delte økter (Sosialt), de siste `weeks` ukene inkludert denne, eldste først.
 * Hours per week from shared workouts, the last `weeks` weeks including this one, oldest first.
 */
export function weeklyHours(items: { started_at: string; duration_s: number }[], weeks = 13, now = Date.now()) {
  const first = startOfWeek(now) - (weeks - 1) * 7 * DAY;
  const out: { start: number; x: string; minutes: number; workouts: number }[] = [];
  for (let ms = first; out.length < weeks; ms = startOfWeek(ms + 8 * DAY)) {
    out.push({
      start: ms,
      x: new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }).replace('.', ''),
      minutes: 0,
      workouts: 0,
    });
  }
  for (const a of items) {
    const ms = Date.parse(a.started_at);
    if (!(ms >= first && ms <= now)) continue;
    const wk = out.find((x) => x.start === startOfWeek(ms));
    if (!wk) continue;
    wk.workouts++;
    // Samme regel som egne økter: over 5 timer er en glemt økt. Same rule as your own: 5 h+ is a forgotten workout.
    const min = a.duration_s / 60;
    if (min > 0 && min < 300) wk.minutes += min;
  }
  return out;
}

/**
 * Hva en valgt stolpe gjelder, til overskriften: «denne uka», «forrige uke», «for 3 uker siden», eller måneden.
 * What a chosen bar covers, for the headline: "this week", "last week", "3 weeks ago", or the month.
 */
export function bucketCaption(start: number, bucket: Bounds['bucket'], now = Date.now()): string {
  if (bucket === 'week') {
    const n = Math.round((startOfWeek(now) - startOfWeek(start)) / (7 * DAY));
    if (n <= 0) return t('denne uka', 'this week');
    if (n === 1) return t('forrige uke', 'last week');
    return t(`for ${n} uker siden`, `${n} weeks ago`);
  }
  const d = new Date(start);
  if (bucket === 'day') return d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return t('i ', 'in ') + d.toLocaleDateString(locale(), sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' });
}
