// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { freshDb, renderWithRouter, TEST_USER } from '../../test/render';
import { db } from '../../db/dexie';
import { addExerciseToWorkout, setsForWorkout, startWorkout } from '../../db/repo';
import { SetRow } from './SetRow';

vi.mock('../../auth/AuthProvider', () => ({ useUser: () => TEST_USER }));
vi.mock('../../lib/strengthLive', () => ({ celebrateSet: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('../../components/toast', () => ({ showToast: toast }));

async function firstSet() {
  const w = await startWorkout();
  await addExerciseToWorkout(w, 'ex-benkpress', { sets: 2 });
  return (await setsForWorkout(w)).sort((a, b) => a.position - b.position);
}

describe('SetRow', () => {
  beforeEach(() => {
    freshDb();
  });

  it('lagrer vekt og reps, og fullfører settet med Enter', async () => {
    const [s] = await firstSet();
    const onCompleted = vi.fn();
    renderWithRouter(<SetRow set={s} label={1} unit="kg" onCompleted={onCompleted} onMenu={() => {}} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Vekt set 1 (kg)'), '82,5');
    await user.type(screen.getByLabelText('Reps set 1'), '8{Enter}');
    await waitFor(() => expect(onCompleted).toHaveBeenCalledOnce());
    const saved = await db.sets.get(s.id);
    expect(saved).toMatchObject({ weight: 82.5, reps: 8 });
    expect(saved?.completed_at).toBeTruthy();
    expect(saved?.dirty).toBe(1);
  });

  it('haken fullfører, og et nytt trykk angrer', async () => {
    const [s] = await firstSet();
    const onCompleted = vi.fn();
    const { rerender } = renderWithRouter(<SetRow set={s} label={1} unit="kg" onCompleted={onCompleted} onMenu={() => {}} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Fullfør set 1/ }));
    await waitFor(async () => expect((await db.sets.get(s.id))?.completed_at).toBeTruthy());
    expect(onCompleted).toHaveBeenCalledOnce();
    rerender(<SetRow set={(await db.sets.get(s.id))!} label={1} unit="kg" onCompleted={onCompleted} onMenu={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Angre set 1' }));
    await waitFor(async () => expect((await db.sets.get(s.id))?.completed_at).toBeNull());
  });

  it('viser forrige gang og fyller inn når du trykker på den', async () => {
    const [s] = await firstSet();
    const previous = { ...s, weight: 70, reps: 10 };
    renderWithRouter(<SetRow set={s} label={1} unit="kg" previous={previous} onCompleted={() => {}} onMenu={() => {}} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Bruk forrige/ }));
    await waitFor(async () => expect(await db.sets.get(s.id)).toMatchObject({ weight: 70, reps: 10 }));
  });

  it('viser vekten i lbs og lagrer i kg', async () => {
    const [s] = await firstSet();
    renderWithRouter(<SetRow set={s} label={1} unit="lbs" onCompleted={() => {}} onMenu={() => {}} />);
    const user = userEvent.setup();
    const field = screen.getByLabelText('Vekt set 1 (lbs)');
    await user.type(field, '100');
    await user.tab();
    await waitFor(async () => expect((await db.sets.get(s.id))?.weight).toBeCloseTo(45.36, 1));
  });

  it('vektvakta: lagrer ikke over 600 kg', async () => {
    const [s] = await firstSet();
    toast.mockClear();
    renderWithRouter(<SetRow set={s} label={1} refKg={100} unit="kg" onCompleted={() => {}} onMenu={() => {}} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Vekt set 1 (kg)'), '1000');
    await user.tab();
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast.mock.calls[0][0]).toMatch(/høyst 600 kg/);
    expect((await db.sets.get(s.id))?.weight).toBe(0);
  });

  it('vektvakta: dobbel vekt lagres, men spør og kan rettes med ett trykk', async () => {
    const [s] = await firstSet();
    toast.mockClear();
    renderWithRouter(<SetRow set={s} label={1} refKg={60} unit="kg" onCompleted={() => {}} onMenu={() => {}} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Vekt set 1 (kg)'), '500');
    await user.tab();
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect((await db.sets.get(s.id))?.weight).toBe(500);
    const [message, action] = toast.mock.calls[0];
    expect(message).toMatch(/Skrivefeil/);
    expect(action.label).toBe('Bruk 50 kg');
    action.onClick();
    await waitFor(async () => expect((await db.sets.get(s.id))?.weight).toBe(50));
  });

  it('vektvakta: vanlig fremgang gir ingen varsel', async () => {
    const [s] = await firstSet();
    toast.mockClear();
    renderWithRouter(<SetRow set={s} label={1} refKg={100} unit="kg" onCompleted={() => {}} onMenu={() => {}} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Vekt set 1 (kg)'), '110');
    await user.tab();
    await waitFor(async () => expect((await db.sets.get(s.id))?.weight).toBe(110));
    expect(toast).not.toHaveBeenCalled();
  });
});
