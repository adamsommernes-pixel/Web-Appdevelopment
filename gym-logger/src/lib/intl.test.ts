import { describe, expect, it } from 'vitest';
import { formatDate, formatNumber } from './intl';
import { locale } from '../i18n';

describe('intl', () => {
  it('gir samme tekst som toLocale*String / same text as toLocale*String', () => {
    const d = new Date('2026-12-06T12:00:00Z');
    for (const opts of [
      { weekday: 'long', day: 'numeric', month: 'long' },
      { day: 'numeric', month: 'short' },
      { month: 'long', year: 'numeric' },
    ] as const) {
      expect(formatDate(d, opts)).toBe(d.toLocaleDateString(locale(), opts));
      expect(formatDate(d, opts)).toBe(formatDate(d.getTime(), opts));
    }
    expect(formatNumber(1234.567, 1)).toBe((1234.567).toLocaleString(locale(), { maximumFractionDigits: 1 }));
    expect(formatNumber(2.5, 0)).toBe((2.5).toLocaleString(locale(), { maximumFractionDigits: 0 }));
  });
});
