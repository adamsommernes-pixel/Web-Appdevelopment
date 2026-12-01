import { afterEach, describe, expect, it } from 'vitest';
import { cleanStats, formatStats, sportStats } from './sports';
import { countsAsWork, detectPRs } from './calc';
import { formatSet, formatSetShort, kindColumns } from './kinds';
import { BUILTIN_EXERCISES } from '../db/exercises';
import { setLang } from '../i18n';

afterEach(() => setLang('nb'));

describe('sports', () => {
  it('has every built-in sport in the Sport group with its own stats', () => {
    const sports = BUILTIN_EXERCISES.filter((e) => e.kind === 'sport');
    expect(sports.map((e) => e.id)).toEqual(expect.arrayContaining(['ex-fotball', 'ex-basketball', 'ex-handball']));
    for (const e of sports) expect(e.muscle_group).toBe('Sport');
    expect(sportStats('ex-fotball')[0].key).toBe('goals');
    expect(sportStats('ex-basketball')[0].key).toBe('points');
    // Egne sporter får poeng. Custom sports get points.
    expect(sportStats('custom-id')[0].key).toBe('points');
  });

  it('cleans stats to whole positive numbers, and empty to null', () => {
    expect(cleanStats({ goals: 2.4, assists: 0, x: -1 })).toEqual({ goals: 2 });
    expect(cleanStats({ goals: 0 })).toBeNull();
    expect(cleanStats(null)).toBeNull();
    expect(cleanStats({ goals: 5000 })).toEqual({ goals: 999 });
  });

  it('formats a match in both languages', () => {
    const set = { weight: 0, reps: 90, exercise_id: 'ex-fotball', stats: { goals: 2, assists: 1 } };
    expect(formatSet(set, 'sport', 'kg')).toBe('90 min · 2 mål · 1 målgivende');
    expect(formatSetShort(set, 'sport', 'kg')).toBe('2 · 90′');
    expect(formatStats('ex-fotball', null)).toBe('');
    expect(kindColumns('sport', 'kg', 'ex-basketball')).toEqual({ first: 'Poeng', second: 'Min' });
    setLang('en');
    expect(formatSet(set, 'sport', 'kg')).toBe('90 min · 2 goals · 1 assists');
  });

  it('counts a match with only stats as done, and gives no records', () => {
    const done = '2026-12-01T10:00:00Z';
    expect(countsAsWork({ weight: 0, reps: 0, completed_at: done, stats: { goals: 1 } })).toBe(true);
    expect(countsAsWork({ weight: 0, reps: 0, completed_at: done })).toBe(false);
    const prior = [{ weight: 0, reps: 60, completed_at: done }];
    expect(detectPRs({ weight: 0, reps: 120, completed_at: done }, prior, 'sport')).toEqual([]);
  });
});
