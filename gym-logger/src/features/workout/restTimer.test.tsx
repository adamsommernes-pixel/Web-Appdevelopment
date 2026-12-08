// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { freshDb, renderWithRouter } from '../../test/render';
import { getSetting, setSetting } from '../../lib/settings';
import { addExerciseToWorkout, startWorkout } from '../../db/repo';
import { RestTimerBar, startRest } from './restTimer';

const push = vi.hoisted(() => ({ scheduleRestAlarm: vi.fn(), cancelRestAlarm: vi.fn() }));
vi.mock('../../lib/push', () => push);

describe('hvilenedtelling', () => {
  beforeEach(() => {
    freshDb();
    push.scheduleRestAlarm.mockClear();
  });

  it('vises ikke uten pause', () => {
    renderWithRouter(<RestTimerBar />);
    expect(screen.queryByRole('timer')).toBeNull();
  });

  it('teller ned, kan justeres med ±15 s og ber serveren om varsel', async () => {
    const w = await startWorkout();
    await addExerciseToWorkout(w, 'ex-benkpress', { sets: 1 });
    await startRest(90);
    renderWithRouter(<RestTimerBar />);
    expect(await screen.findByRole('timer')).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toMatch(/1:(29|30)/);
    const before = (await getSetting('restTimer'))!.endAt;
    await userEvent.setup().click(screen.getByRole('button', { name: '+15' }));
    await waitFor(async () => expect((await getSetting('restTimer'))!.endAt).toBe(before + 15_000));
    await waitFor(() => expect(push.scheduleRestAlarm).toHaveBeenCalled());
    // Varselet sier hva som er neste
    expect(push.scheduleRestAlarm.mock.calls.at(-1)![1]).toMatch(/neste sett/);
  });

  it('sier fra når pausen er over', async () => {
    await setSetting('restTimer', { endAt: Date.now() - 100, total: 60 });
    renderWithRouter(<RestTimerBar />);
    expect(await screen.findByText('Klar for neste sett')).toBeTruthy();
  });
});
