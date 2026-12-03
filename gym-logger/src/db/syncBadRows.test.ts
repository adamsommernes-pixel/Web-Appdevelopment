import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, openUserDb } from './dexie';
import { pushWith, isBadRow, type Upserter } from './sync';
import { toInt } from './consent';

vi.mock('../lib/errorReport', () => ({ reportError: vi.fn() }));

const ME = 'cccccccc-1111-2222-3333-444444444444';
let n = 0;
beforeEach(() => {
  openUserDb(`${ME}-bad-${++n}`);
});
const stamp = '2026-11-27T09:32:02.296Z';
const INT_MAX = 2147483647;

/** Skyen avviser et parti som Postgres: ett tall utenfor integer, eller en rad vi sier er ugyldig, stopper hele partiet. */
function fakeCloud(badIds: string[] = []): Upserter & { saved: Map<string, Record<string, unknown>> } {
  const saved = new Map<string, Record<string, unknown>>();
  return {
    saved,
    from: (t: string) => ({
      upsert: async (rows: unknown[]) => {
        for (const r of rows as Record<string, unknown>[]) {
          const tooBig = Object.values(r).some((v) => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) > INT_MAX);
          if (tooBig) return { error: { code: '22003', message: 'value "50000000000" is out of range for type integer' } };
          if (badIds.includes(String(r.id))) return { error: { code: '23514', message: 'new row violates check constraint "x"' } };
        }
        for (const r of rows as Record<string, unknown>[]) saved.set(`${t}:${r.id}`, r);
        return { error: null };
      },
    }),
  };
}

async function importedWorkout(reps: number[]) {
  await db.workouts.put({
    id: 'w1',
    name: 'Push',
    started_at: stamp,
    ended_at: stamp,
    notes: '',
    updated_at: stamp,
    deleted: 0,
    dirty: 1,
  } as never);
  await db.sets.bulkPut(
    reps.map((r, i) => ({
      id: `s${i}`,
      workout_exercise_id: 'we1',
      workout_id: 'w1',
      exercise_id: 'ex-benkpress',
      position: i,
      weight: 60,
      reps: r,
      set_type: 'normal',
      completed_at: stamp,
      updated_at: stamp,
      deleted: 0,
      dirty: 1,
    })) as never,
  );
}

describe('sync when the database rejects a row', () => {
  it('keeps numbers within integer range, so one huge value no longer blocks all sets (Miguel)', async () => {
    await importedWorkout([8, 50_000_000_000, 6]);
    const cloud = fakeCloud();
    await pushWith(cloud, ME);
    expect([...cloud.saved.keys()].filter((k) => k.startsWith('sets:'))).toHaveLength(3);
    expect(cloud.saved.get('sets:s1')?.reps).toBe(INT_MAX);
    expect(await db.sets.where('dirty').equals(1).count()).toBe(0);
  });

  it('skips a row the database still rejects, sends the rest, and keeps that row for later', async () => {
    await importedWorkout([8, 7, 6]);
    const cloud = fakeCloud(['s1']);
    await expect(pushWith(cloud, ME)).resolves.toBe(0);
    expect(cloud.saved.has('sets:s0')).toBe(true);
    expect(cloud.saved.has('sets:s2')).toBe(true);
    expect(cloud.saved.has('sets:s1')).toBe(false);
    expect((await db.sets.get('s1'))?.dirty).toBe(1);
  });

  it('recognises row errors, and leaves other errors (like no connection) alone', () => {
    expect(isBadRow({ code: '22003', message: 'value "1e10" is out of range for type integer' })).toBe(true);
    expect(isBadRow({ code: '23514', message: 'violates check constraint' })).toBe(true);
    expect(isBadRow({ message: 'sets: value "<n>" is out of range for type integer' })).toBe(true);
    expect(isBadRow({ message: 'Failed to fetch' })).toBe(false);
    expect(isBadRow({ code: '42501', message: 'new row violates row-level security policy' })).toBe(false);
  });

  it('turns any number into one the database accepts', () => {
    expect(toInt(4.6)).toBe(5);
    expect(toInt(5e10)).toBe(INT_MAX);
    expect(toInt(-5e10)).toBe(-2147483648);
    expect(toInt(Infinity)).toBe(INT_MAX);
    expect(toInt(NaN)).toBe(0);
  });
});
