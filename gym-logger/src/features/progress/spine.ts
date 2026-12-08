// «Barbell Spine»: de siste øktene som vektskiver på en stang. Ren funksjon, testet i spine.test.ts.
// Skivestørrelse = volum (relativt til den største), ring = økta hadde en rekord. Neste planlagte økt
// står til høyre som en stiplet skive. The last sessions as plates on a bar: size = volume, ring = PR.

export interface SpineWorkout {
  id: string;
  name: string;
  started_at: string;
  ended_at: string | null;
  deleted: 0 | 1;
}
export interface SpineSet {
  workout_id: string;
  weight: number;
  reps: number;
  completed_at: string | null;
  deleted: 0 | 1;
  set_type?: string;
}
export interface SpinePlate {
  id: string;
  name: string;
  date: string;
  volume: number;
  /** 0–1: radius relativt til største skive (minst 0,35, så lette økter også synes). */
  size: number;
  pr: boolean;
}

export const SPINE_MAX = 30;

export function spineData(workouts: SpineWorkout[], sets: SpineSet[], prWorkoutIds: Set<string>, max = SPINE_MAX): SpinePlate[] {
  const done = workouts
    .filter((w) => !w.deleted && w.ended_at)
    .sort((a, b) => (a.started_at < b.started_at ? -1 : 1))
    .slice(-max);
  const ids = new Set(done.map((w) => w.id));
  const vol = new Map<string, number>();
  for (const s of sets) {
    if (s.deleted || !s.completed_at || !ids.has(s.workout_id) || s.set_type === 'warmup') continue;
    vol.set(s.workout_id, (vol.get(s.workout_id) ?? 0) + Math.max(0, s.weight) * Math.max(0, s.reps));
  }
  const biggest = Math.max(0, ...done.map((w) => vol.get(w.id) ?? 0));
  return done.map((w) => {
    const volume = vol.get(w.id) ?? 0;
    return {
      id: w.id,
      name: w.name,
      date: w.started_at,
      volume,
      size: biggest > 0 ? 0.35 + 0.65 * Math.sqrt(volume / biggest) : 0.35,
      pr: prWorkoutIds.has(w.id),
    };
  });
}

/** Én skive per uke (mandag–søndag) på Fremgang. One plate per week on Progress. */
export interface WeekPlate {
  /** Mandag kl. 00 (ms). Monday 00:00. */
  start: number;
  minutes: number;
  workouts: number;
  volume: number;
  /** 0–1 etter treningstid; uker uten økter er 0. 0–1 by training time; empty weeks are 0. */
  size: number;
  pr: boolean;
  current: boolean;
}

export const WEEKS_MAX = 16;
const DAY = 86_400_000;
const mondayOf = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};

/**
 * Ukene som skiver: størrelse = timer trent den uka (relativt til den største), ring = minst én rekord.
 * Starter ved første uke med en økt (høyst `max` uker tilbake) og slutter med uka vi er i.
 * Weeks as plates: size = hours trained that week, ring = at least one record. Ends with the current week.
 */
export function weekSpine(
  workouts: SpineWorkout[],
  sets: SpineSet[],
  prWorkoutIds: Set<string>,
  now = Date.now(),
  max = WEEKS_MAX,
): WeekPlate[] {
  const done = workouts.filter((w) => !w.deleted && w.ended_at && Date.parse(w.started_at) <= now);
  if (!done.length) return [];
  const current = mondayOf(now);
  const oldest = Math.min(...done.map((w) => Date.parse(w.started_at)));
  const plates: WeekPlate[] = [];
  // Bakover fra denne uka; et døgn ekstra og avrunding, så sommertid ikke forskyver. Backwards; DST-safe.
  for (let ms = current; plates.length < max && ms >= mondayOf(oldest); ms = mondayOf(ms - DAY)) {
    plates.unshift({ start: ms, minutes: 0, workouts: 0, volume: 0, size: 0, pr: false, current: ms === current });
  }
  const byStart = new Map(plates.map((p) => [p.start, p]));
  const weekOf = new Map<string, WeekPlate>();
  for (const w of done) {
    const p = byStart.get(mondayOf(Date.parse(w.started_at)));
    if (!p) continue;
    weekOf.set(w.id, p);
    p.workouts++;
    const min = (Date.parse(w.ended_at!) - Date.parse(w.started_at)) / 60_000;
    if (min > 0 && min < 300) p.minutes += min;
    if (prWorkoutIds.has(w.id)) p.pr = true;
  }
  for (const s of sets) {
    const p = weekOf.get(s.workout_id);
    if (!p || s.deleted || !s.completed_at || s.set_type === 'warmup') continue;
    p.volume += Math.max(0, s.weight) * Math.max(0, s.reps);
  }
  const biggest = Math.max(0, ...plates.map((p) => p.minutes));
  for (const p of plates) p.size = p.workouts === 0 ? 0 : biggest > 0 ? 0.35 + 0.65 * Math.sqrt(p.minutes / biggest) : 0.35;
  return plates;
}
