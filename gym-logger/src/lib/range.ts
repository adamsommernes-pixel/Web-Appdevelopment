// Tidsrom for data og grafer: 7 dager, 30 dager, 12 måneder eller et bestemt år.
// Valget huskes (per enhet) og gjelder alle sider, så brukeren slipper å velge på nytt.
import type { Workout, WorkoutSet } from '../db/types';
import { countsAsWork } from './calc';
import { locale, t } from '../i18n';

export type Range = { kind: '7d' } | { kind: '30d' } | { kind: '3m' } | { kind: '12m' } | { kind: 'year'; year: number };

const DAY = 86_400_000;

export interface Bounds {
  from: number;
  to: number;
  /** Antall dager i perioden (brukes til «per uke»-beregninger). */
  days: number;
  /** Hvordan stolpene grupperes. */
  bucket: 'day' | 'week' | 'month';
}

const startOfDay = (ms: number) => {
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
    return { from, to, days: Math.max(1, Math.ceil((to - from) / DAY)), bucket: 'month' };
  }
  if (r.kind === '3m') {
    // 13 hele uker (inkludert denne), som stolper per uke. 13 whole weeks, one bar per week.
    const from = startOfWeek(now) - 12 * 7 * DAY;
    return { from, to: now, days: Math.ceil((now - from) / DAY), bucket: 'week' };
  }
  if (r.kind === '12m') {
    const d = new Date(now);
    const from = new Date(d.getFullYear(), d.getMonth() - 11, 1).getTime();
    return { from, to: now, days: Math.ceil((now - from) / DAY), bucket: 'month' };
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
    case '3m':
      return t('Siste 3 måneder', 'Last 3 months');
    case '12m':
      return t('Siste 12 måneder', 'Last 12 months');
    default:
      return t(`I ${r.year}`, `In ${r.year}`);
  }
}

/**
 * Volum, antall økter og treningstid (minutter) per dag (7 d / 30 d), uke (3 mnd) eller måned (12 mnd / år), eldste først.
 * Volume, workouts and training time (minutes) per day, week or month, oldest first.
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
