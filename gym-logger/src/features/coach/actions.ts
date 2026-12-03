import { addExerciseToWorkout, setsForWorkout, startWorkout, updateSet, workoutExercises } from '../../db/repo';
import { setSetting } from '../../lib/settings';
import type { CoachPlan } from '../../lib/coach';

/** Starter dagens Coach-økt med øvelser, sett, reps, hvile og vekter fylt inn. Starts today's Coach workout. */
export async function startCoachWorkout(plan: CoachPlan): Promise<string> {
  const id = await startWorkout({ name: plan.dayName });
  for (const e of plan.exercises) {
    await addExerciseToWorkout(id, e.exerciseId, { sets: e.sets, reps: e.reps, restSeconds: e.rest });
    if (e.weight === null) continue;
    const wes = await workoutExercises(id);
    const we = wes[wes.length - 1];
    const sets = (await setsForWorkout(id)).filter((s) => s.workout_exercise_id === we.id);
    for (const s of sets) await updateSet(s.id, { weight: e.weight }, { byUser: false });
  }
  await setSetting('coachUndo', []);
  return id;
}

export const enableCoach = () => setSetting('coach', { since: new Date().toISOString() });
export const disableCoach = () => setSetting('coach', null);
