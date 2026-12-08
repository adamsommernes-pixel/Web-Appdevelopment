// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLiveQuery } from 'dexie-react-hooks';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { freshDb, renderWithRouter, TEST_USER } from '../../test/render';
import { db } from '../../db/dexie';
import { addExerciseToWorkout, finishWorkout, setsForWorkout, startWorkout, updateSet, workoutExercises } from '../../db/repo';
import { getSetting } from '../../lib/settings';
import { ExerciseCard } from './ExerciseCard';

vi.mock('../../auth/AuthProvider', () => ({ useUser: () => TEST_USER }));
vi.mock('../../lib/strengthLive', () => ({ celebrateSet: vi.fn() }));
vi.mock('../../lib/push', () => ({ scheduleRestAlarm: vi.fn(), cancelRestAlarm: vi.fn() }));

/** Kortet slik økta viser det: oppdateres når databasen endres. */
function Live({ workoutId }: { workoutId: string }) {
  const data = useLiveQuery(async () => {
    const [we] = await workoutExercises(workoutId);
    return { we, ex: await db.exercises.get(we.exercise_id), sets: await setsForWorkout(workoutId) };
  }, [workoutId]);
  if (!data) return null;
  return <ExerciseCard we={data.we} exercise={data.ex} sets={data.sets} unit="kg" prMap={new Map()} isFirst isLast />;
}

const rows = () => document.querySelectorAll('[data-set-row]');

describe('ExerciseCard', () => {
  beforeEach(() => {
    freshDb();
  });

  it('viser settene og legger til et nytt', async () => {
    const w = await startWorkout();
    await addExerciseToWorkout(w, 'ex-benkpress', { sets: 2 });
    renderWithRouter(<Live workoutId={w} />);
    await waitFor(() => expect(rows()).toHaveLength(2));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Legg til sett' }));
    await waitFor(() => expect(rows()).toHaveLength(3));
  });

  it('et fullført set starter pausen med øvelsens hviletid', async () => {
    const w = await startWorkout();
    await addExerciseToWorkout(w, 'ex-benkpress', { sets: 1, restSeconds: 150 });
    renderWithRouter(<Live workoutId={w} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: /Fullfør set 1/ }));
    await waitFor(async () => expect((await getSetting('restTimer'))?.total).toBe(150));
  });

  it('viser forrige økt og fyller inn fra den', async () => {
    const old = await startWorkout({ startedAt: '2025-01-01T10:00:00.000Z' });
    await addExerciseToWorkout(old, 'ex-benkpress', { sets: 1 });
    const [s] = await setsForWorkout(old);
    await updateSet(s.id, { weight: 60, reps: 10 });
    await db.sets.update(s.id, { completed_at: '2025-01-01T10:10:00.000Z' });
    await finishWorkout(old, '2025-01-01T11:00:00.000Z');

    const w = await startWorkout();
    await addExerciseToWorkout(w, 'ex-benkpress', { sets: 1 });
    renderWithRouter(<Live workoutId={w} />);
    const row = await waitFor(() => {
      const r = rows()[0] as HTMLElement;
      expect(within(r).getByRole('button', { name: /Bruk forrige/ }).textContent).toMatch(/60/);
      return r;
    });
    await userEvent.setup().click(within(row).getByRole('button', { name: /Bruk forrige/ }));
    const [now] = await setsForWorkout(w);
    await waitFor(async () => expect(await db.sets.get(now.id)).toMatchObject({ weight: 60, reps: 10 }));
  });
});
