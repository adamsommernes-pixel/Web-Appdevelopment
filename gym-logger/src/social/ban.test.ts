import { afterEach, describe, expect, it } from 'vitest';
import { activeBan, timeLeft } from './ban';
import { setLang } from '../i18n';

afterEach(() => setLang('nb'));
const now = Date.parse('2026-12-03T12:00:00.000Z');
const ban = (until: string | null) => ({ reason: 'Trakassering', until, created_at: '2026-12-03T10:00:00.000Z' });

describe('social ban', () => {
  it('applies while it lasts, forever without an end, and not after it ends', () => {
    expect(activeBan(ban('2026-12-10T12:00:00.000Z'), now)).not.toBeNull();
    expect(activeBan(ban(null), now)).not.toBeNull();
    expect(activeBan(ban('2026-12-03T11:59:00.000Z'), now)).toBeNull();
    expect(activeBan(null, now)).toBeNull();
  });

  it('says how long is left in plain words', () => {
    expect(timeLeft('2026-12-10T11:00:00.000Z', now)).toBe('6 dager og 23 timer');
    expect(timeLeft('2026-12-04T12:00:00.000Z', now)).toBe('1 dag');
    expect(timeLeft('2026-12-03T15:30:00.000Z', now)).toBe('3 timer og 30 min');
    expect(timeLeft('2026-12-03T12:05:00.000Z', now)).toBe('5 min');
    expect(timeLeft('2026-12-03T12:00:10.000Z', now)).toBe('1 min');
    expect(timeLeft(null, now)).toBeNull();
    setLang('en');
    expect(timeLeft('2026-12-05T13:00:00.000Z', now)).toBe('2 days and 1 hour');
  });
});
