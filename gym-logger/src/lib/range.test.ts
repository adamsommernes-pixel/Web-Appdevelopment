import { describe, expect, it } from 'vitest';
import { bucketCaption, inRange, isoWeek, periodSeries, rangeBounds, weeklyHours, yearsWithData } from './range';
import type { Workout, WorkoutSet } from '../db/types';

const now = new Date(2026, 10, 27, 12).getTime(); // 27. nov 2026
const iso = (y: number, m: number, d: number) => new Date(y, m, d, 10).toISOString();
const w = (id: string, at: string) => ({ id, started_at: at, ended_at: at, deleted: 0 }) as unknown as Workout;
const s = (wid: string, weight: number, reps: number) =>
  ({
    id: `${wid}-s`,
    workout_id: wid,
    exercise_id: 'ex-kneboy',
    weight,
    reps,
    set_type: 'normal',
    completed_at: '2026-01-01T00:00:00Z',
    deleted: 0,
  }) as unknown as WorkoutSet;

describe('tidsrom', () => {
  it('4 uker, 12 mnd og år teller uker; gamle 7 d og 30 d teller fortsatt dager', () => {
    expect(rangeBounds({ kind: '7d' }, now)).toMatchObject({ days: 7, bucket: 'day' });
    expect(rangeBounds({ kind: '30d' }, now)).toMatchObject({ days: 30, bucket: 'day' });
    expect(rangeBounds({ kind: '12m' }, now).bucket).toBe('week');
    expect(rangeBounds({ kind: 'year', year: 2025 }, now).bucket).toBe('week');
    const four = rangeBounds({ kind: '4w' }, now);
    expect(four.bucket).toBe('week');
    expect(new Date(four.from).getDay()).toBe(1);
    const y = rangeBounds({ kind: 'year', year: 2025 }, now);
    expect(inRange(iso(2025, 0, 1), y)).toBe(true);
    expect(inRange(iso(2025, 11, 31), y)).toBe(true);
    expect(inRange(iso(2026, 0, 1), y)).toBe(false);
  });

  it('grafen får én stolpe per uke (eller dag for gamle 7 d) med volum og økter', () => {
    const ws = [w('a', iso(2026, 10, 26)), w('b', iso(2026, 9, 5)), w('c', iso(2025, 2, 1))];
    const sets = [s('a', 100, 5), s('b', 50, 10), s('c', 80, 1)];
    const week = periodSeries(ws, sets, { kind: '7d' }, now);
    expect(week).toHaveLength(7);
    expect(week.at(-2)).toMatchObject({ workouts: 1, volume: 500 });
    const year = periodSeries(ws, sets, { kind: 'year', year: 2026 }, now);
    expect(year.every((x) => new Date(x.start).getDay() === 1)).toBe(true);
    expect(year.length).toBeGreaterThanOrEqual(47);
    expect(year.find((x) => x.workouts)).toMatchObject({ workouts: 1, volume: 500 });
    const weeks = periodSeries(ws, sets, { kind: '12m' }, now);
    expect(weeks.length).toBeGreaterThanOrEqual(48);
    expect(weeks.reduce((n, m) => n + m.workouts, 0)).toBe(2); // mars 2025 er utenfor
    expect(periodSeries(ws, sets, { kind: '4w' }, now)).toHaveLength(4);
  });

  it('3 mnd gir 13 hele uker fra mandag, med tid per uke', () => {
    const b = rangeBounds({ kind: '3m' }, now);
    expect(b.bucket).toBe('week');
    expect(new Date(b.from).getDay()).toBe(1);
    const ws = [
      { id: 'a', started_at: iso(2026, 10, 26), ended_at: new Date(new Date(2026, 10, 26, 11).getTime()).toISOString(), deleted: 0 },
      { id: 'b', started_at: iso(2026, 9, 5), ended_at: iso(2026, 9, 6), deleted: 0 }, // glemt åpen i et døgn: teller ikke tid
    ] as unknown as Workout[];
    const weeks = periodSeries(ws, [s('a', 100, 5)], { kind: '3m' }, now);
    expect(weeks).toHaveLength(13);
    expect(weeks.at(-1)).toMatchObject({ workouts: 1, volume: 500, minutes: 60 });
    expect(weeks.reduce((n, x) => n + x.workouts, 0)).toBe(2);
    expect(weeks.reduce((n, x) => n + x.minutes, 0)).toBe(60);
  });

  it('årene med data, nyeste først', () => {
    expect(yearsWithData([iso(2024, 1, 1), iso(2026, 1, 1)], new Date(now))).toEqual([2026, 2024]);
  });
});

describe('uker', () => {
  it('ISO-ukenummer', () => {
    expect(isoWeek(new Date(2026, 0, 1).getTime())).toBe(1);
    expect(isoWeek(new Date(2026, 11, 8).getTime())).toBe(50);
    expect(isoWeek(new Date(2027, 0, 3).getTime())).toBe(53);
    expect(isoWeek(new Date(2024, 11, 30).getTime())).toBe(1);
  });

  it('timer per uke fra delte økter, glemte økter teller ikke tid', () => {
    const at = (daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString();
    const weeks = weeklyHours(
      [
        { started_at: at(0), duration_s: 3600 },
        { started_at: at(0), duration_s: 1800 },
        { started_at: at(7), duration_s: 6 * 3600 },
        { started_at: at(200), duration_s: 3600 },
      ],
      13,
      now,
    );
    expect(weeks).toHaveLength(13);
    expect(weeks.at(-1)).toMatchObject({ minutes: 90, workouts: 2 });
    expect(weeks.at(-2)).toMatchObject({ minutes: 0, workouts: 1 });
    expect(weeks.reduce((n, x) => n + x.workouts, 0)).toBe(3);
  });
});

describe('bucketCaption', () => {
  // Torsdag 10. desember 2026. Thursday.
  const now = new Date(2026, 11, 10, 15).getTime();
  it('uker: denne uka, forrige uke, for n uker siden', () => {
    expect(bucketCaption(new Date(2026, 11, 7).getTime(), 'week', now)).toBe('denne uka');
    expect(bucketCaption(new Date(2026, 10, 30).getTime(), 'week', now)).toBe('forrige uke');
    expect(bucketCaption(new Date(2026, 10, 16).getTime(), 'week', now)).toBe('for 3 uker siden');
  });
  it('måneder: med år bare når det er et annet år', () => {
    expect(bucketCaption(new Date(2026, 2, 1).getTime(), 'month', now)).toBe('i mars');
    expect(bucketCaption(new Date(2025, 2, 1).getTime(), 'month', now)).toBe('i mars 2025');
  });
});
