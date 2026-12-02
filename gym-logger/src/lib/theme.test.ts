import { describe, expect, it } from 'vitest';
import { BG, SWATCHES, accentPalette, contrast, normalizeAccent } from './theme';

describe('app colour', () => {
  it('every swatch is readable on the background, and text on it is readable', () => {
    for (const s of SWATCHES) {
      expect(contrast(s.hex, BG), s.nb).toBeGreaterThanOrEqual(4.5);
      const p = accentPalette(s.hex);
      expect(contrast(p.on, s.hex), `${s.nb} on-accent`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.strong, BG), `${s.nb} strong`).toBeGreaterThanOrEqual(7);
    }
  });

  it('picks black text on light colours and white on darker ones', () => {
    expect(accentPalette('#e8c547').on).toBe('#0b0b0c'); // gul
    expect(accentPalette('#e8e8e8').on).toBe('#0b0b0c'); // hvit
  });

  it('maps old or invalid colours to a swatch', () => {
    expect(normalizeAccent(undefined)).toBe(SWATCHES[0].hex);
    expect(normalizeAccent('nonsense')).toBe(SWATCHES[0].hex);
    expect(normalizeAccent('#2bd66b')).toBe(SWATCHES[0].hex); // gammel grønn
    expect(normalizeAccent('#38bdf8')).toBe(SWATCHES[1].hex); // gammel blå
  });
});

describe('white accent in light mode', () => {
  it('shows white as black on light backgrounds and keeps it white in dark', async () => {
    const { shownSwatch } = await import('./theme');
    const white = SWATCHES.find((s) => s.hex === '#e8e8e8')!;
    expect(shownSwatch(white, true)).toMatchObject({ hex: '#1c1c1e', en: 'Black' });
    expect(shownSwatch(white, false)).toBe(white);
    expect(accentPalette('#e8e8e8', true).accent).toBe('#1c1c1e');
    expect(accentPalette('#e8e8e8', true).on).toBe('#ffffff');
    expect(accentPalette('#e8e8e8', false).accent).toBe('#e8e8e8');
    // Andre farger er like i begge moduser. Other colours are the same in both modes.
    expect(accentPalette('#4d9bf0', true).accent).toBe('#4d9bf0');
  });
});
