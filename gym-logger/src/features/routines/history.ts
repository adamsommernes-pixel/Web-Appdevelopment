import type { Workout, WorkoutSet } from '../../db/types';
import { countsAsWork } from '../../lib/calc';
import { kindOf } from '../../lib/kinds';

export interface RoutineRun {
  workoutId: string;
  date: string;
  /** Kg × reps for vektøvelser, uten oppvarming. Kg × reps for weight exercises, warm-ups left out. */
  volume: number;
  reps: number;
  minutes: number;
}

/**
 * Hver gang rutinen er fullført, eldste først: volum, reps og tid. Glemte økter (over 5 timer) teller ikke på tid.
 * Every finished run of the routine, oldest first: volume, reps and time. Forgotten workouts (5 h+) add no time.
 */
export function routineRuns(routineId: string, workouts: Workout[], sets: WorkoutSet[]): RoutineRun[] {
  const runs = workouts
    .filter((w) => w.routine_id === routineId && !w.deleted && w.ended_at)
    .sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  const byId = new Map<string, RoutineRun>();
  const out = runs.map((w) => {
    const min = (Date.parse(w.ended_at!) - Date.parse(w.started_at)) / 60_000;
    const run: RoutineRun = { workoutId: w.id, date: w.started_at, volume: 0, reps: 0, minutes: min > 0 && min < 300 ? min : 0 };
    byId.set(w.id, run);
    return run;
  });
  for (const s of sets) {
    const run = byId.get(s.workout_id);
    if (!run || s.deleted || !countsAsWork(s)) continue;
    const kind = kindOf(s.exercise_id);
    if (kind === 'weight' || kind === 'bodyweight') run.reps += s.reps;
    if (kind === 'weight') run.volume += s.weight * s.reps;
  }
  return out;
}

/**
 * Settene fra sist rutinen ble gjort, per øvelse, i rekkefølge (oppvarming med). Tomt når den aldri er gjort.
 * The sets from the last run of the routine, per exercise, in order (warm-ups included). Empty if never done.
 */
export function lastRunSets(runs: RoutineRun[], sets: WorkoutSet[]): Map<string, WorkoutSet[]> {
  const last = runs.at(-1);
  const out = new Map<string, WorkoutSet[]>();
  if (!last) return out;
  const done = sets.filter((s) => s.workout_id === last.workoutId && !s.deleted && s.completed_at).sort((a, b) => a.position - b.position);
  for (const s of done) out.set(s.exercise_id, [...(out.get(s.exercise_id) ?? []), s]);
  return out;
}
