import { describe, expect, it } from 'vitest';
import type { Workout, WorkoutSet } from '../../db/types';
import { lastRunSets, routineRuns } from './history';

const w = (id: string, day: number, extra: Partial<Workout> = {}): Workout =>
  ({
    id,
    routine_id: 'r1',
    name: 'Push',
    started_at: `2026-03-${String(day).padStart(2, '0')}T10:00:00.000Z`,
    ended_at: `2026-03-${String(day).padStart(2, '0')}T11:00:00.000Z`,
    notes: '',
    deleted: 0,
    ...extra,
  }) as Workout;
const s = (workout_id: string, position: number, weight: number, reps: number, extra: Partial<WorkoutSet> = {}): WorkoutSet =>
  ({
    id: `${workout_id}-${position}`,
    workout_exercise_id: 'we',
    workout_id,
    exercise_id: 'ex-benk',
    position,
    weight,
    reps,
    set_type: 'normal',
    completed_at: '2026-03-01T10:10:00.000Z',
    deleted: 0,
    ...extra,
  }) as WorkoutSet;

describe('routineRuns', () => {
  it('bare ferdige økter fra denne rutinen, eldste først, uten oppvarming i volumet', () => {
    const workouts = [
      w('b', 5),
      w('a', 1),
      w('other', 2, { routine_id: 'r2' }),
      w('live', 6, { ended_at: null }),
      w('gone', 3, { deleted: 1 }),
    ];
    const sets = [
      s('a', 0, 40, 8, { set_type: 'warmup' }),
      s('a', 1, 60, 5),
      s('a', 2, 60, 5),
      s('b', 0, 62.5, 5),
      s('b', 1, 0, 0, { completed_at: null }),
    ];
    const runs = routineRuns('r1', workouts, sets);
    expect(runs.map((r) => r.workoutId)).toEqual(['a', 'b']);
    expect(runs[0]).toMatchObject({ volume: 600, reps: 10, minutes: 60 });
    expect(runs[1]).toMatchObject({ volume: 312.5, reps: 5 });
  });

  it('glemte økter over 5 timer gir ingen tid', () => {
    const runs = routineRuns('r1', [w('a', 1, { ended_at: '2026-03-01T18:00:00.000Z' })], []);
    expect(runs[0].minutes).toBe(0);
  });
});

describe('lastRunSets', () => {
  it('settene fra siste gang, per øvelse og i rekkefølge, med oppvarming', () => {
    const workouts = [w('a', 1), w('b', 5)];
    const sets = [
      s('b', 1, 60, 5),
      s('b', 0, 40, 8, { set_type: 'warmup' }),
      s('a', 0, 55, 5),
      s('b', 2, 30, 10, { exercise_id: 'ex-dips' }),
    ];
    const by = lastRunSets(routineRuns('r1', workouts, sets), sets);
    expect(by.get('ex-benk')!.map((x) => [x.set_type, x.weight])).toEqual([
      ['warmup', 40],
      ['normal', 60],
    ]);
    expect(by.get('ex-dips')!.length).toBe(1);
  });

  it('tomt når rutinen aldri er gjort', () => {
    expect(lastRunSets([], []).size).toBe(0);
  });
});
