import { describe, expect, it } from 'vitest';
import { isStale, summarize, toStatus } from './support';

describe('Støtt RepGrade', () => {
  it('regner ut hvor mye som er dekket', () => {
    expect(summarize({ costs_nok: 300, income_nok: 150 })).toMatchObject({ covered: 0.5, missing: 150, done: false });
    expect(summarize({ costs_nok: 300, income_nok: 450 })).toMatchObject({ covered: 1.5, missing: 0, done: true });
    expect(summarize({ costs_nok: 0, income_nok: 0 })).toMatchObject({ covered: 0, done: false });
  });

  it('leser serverens svar trygt', () => {
    const s = toStatus({
      month: '2026-12-01',
      costs_nok: '300.00',
      income_nok: 58.5,
      supporters: 2,
      kofi_url: 'https://ko-fi.com/repgrade',
      updated_at: null,
    });
    expect(s).toMatchObject({ costs_nok: 300, income_nok: 58.5, supporters: 2, kofi_url: 'https://ko-fi.com/repgrade' });
    expect(toStatus(null)).toBeNull();
    expect(toStatus({ costs_nok: -5, income_nok: 'x', kofi_url: 'javascript:alert(1)' })).toMatchObject({
      costs_nok: 0,
      income_nok: 0,
      kofi_url: null,
    });
    expect(toStatus({ kofi_url: 'https://evil.example/ko-fi.com/x' })?.kofi_url).toBeNull();
  });

  it('viser ikke tall fra en tidligere måned', () => {
    const s = toStatus({ month: '2026-11-01', kofi_url: 'https://ko-fi.com/x' })!;
    expect(isStale(s, new Date(2026, 11, 7))).toBe(true);
    expect(isStale({ ...s, month: '2026-12-01' }, new Date(2026, 11, 7))).toBe(false);
  });
});
