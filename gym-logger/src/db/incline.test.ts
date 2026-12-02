import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, openUserDb } from './dexie';
import {
  addExerciseToWorkout,
  finishWorkout,
  lastIncline,
  routineItems,
  saveRoutine,
  setExerciseIncline,
  startWorkout,
  swapWorkoutExercise,
  workoutExercises,
} from './repo';
import { clampIncline, supportsIncline } from '../lib/incline';

let n = 0;
beforeEach(() => {
  openUserDb(`incline-${++n}`);
});

describe('incline', () => {
  it('detects incline, decline and seated exercises by name in both languages', () => {
    expect(supportsIncline({ id: 'ex-skrabenk', name: 'Skråbenk' })).toBe(true);
    expect(supportsIncline({ id: 'x', name: 'Seated shoulder press', custom: 1 })).toBe(true);
    expect(supportsIncline({ id: 'x', name: 'Decline crunch', custom: 1 })).toBe(true);
    expect(supportsIncline({ id: 'ex-benkpress', name: 'Benkpress' })).toBe(false);
    expect(supportsIncline(undefined)).toBe(false);
  });

  it('clamps to whole degrees within the allowed range', () => {
    expect(clampIncline(32.4)).toBe(32);
    expect(clampIncline(120)).toBe(90);
    expect(clampIncline(-50)).toBe(-30);
  });

  it('remembers the incline for the next workout with the same exercise', async () => {
    const w1 = await startWorkout();
    await addExerciseToWorkout(w1, 'ex-skrabenk');
    const [we1] = await workoutExercises(w1);
    expect(we1.incline).toBeUndefined();
    await setExerciseIncline(we1.id, 30);
    await finishWorkout(w1);
    expect(await lastIncline('ex-skrabenk')).toBe(30);

    const w2 = await startWorkout();
    await addExerciseToWorkout(w2, 'ex-skrabenk');
    await addExerciseToWorkout(w2, 'ex-benkpress');
    const [incline, flat] = await workoutExercises(w2);
    expect(incline.incline).toBe(30);
    expect('incline' in flat).toBe(false);
  });

  it('clears the incline when swapping to an exercise without one', async () => {
    const w = await startWorkout();
    await addExerciseToWorkout(w, 'ex-skrabenk');
    const [we] = await workoutExercises(w);
    await setExerciseIncline(we.id, 45);
    await swapWorkoutExercise(we.id, 'ex-benkpress');
    const [swapped] = await workoutExercises(w);
    expect(swapped.exercise_id).toBe('ex-benkpress');
    expect(swapped.incline).toBeNull();
  });
});

describe('routine notes', () => {
  it('saves a note per exercise and keeps it when the routine is rebuilt without notes', async () => {
    const id = await saveRoutine({ name: 'Push', notes: '' }, [
      { exercise_id: 'ex-skrabenk', target_sets: 3, target_reps: 10, rest_seconds: 90, notes: ' 8–12 reps ' },
      { exercise_id: 'ex-benkpress', target_sets: 3, target_reps: 5, rest_seconds: 120 },
    ]);
    let items = await routineItems(id);
    expect(items[0].notes).toBe('8–12 reps');
    expect('notes' in items[1]).toBe(false);

    // Som «Oppdater rutinen» etter en økt: nye rader uten notat. Like updating the routine from a workout.
    await saveRoutine({ id, name: 'Push', notes: '' }, [
      { exercise_id: 'ex-benkpress', target_sets: 4, target_reps: 5, rest_seconds: 120 },
      { exercise_id: 'ex-skrabenk', target_sets: 4, target_reps: 10, rest_seconds: 90 },
    ]);
    items = await routineItems(id);
    expect(items.find((x) => x.exercise_id === 'ex-skrabenk')?.notes).toBe('8–12 reps');
    expect(await db.routine_exercises.count()).toBeGreaterThan(0);
  });
});
