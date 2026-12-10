import { describe, expect, it } from 'vitest';
import { indexAt } from './charts';

describe('indexAt', () => {
  // 340 px bred graf, plottet fra 36 til 336 (300 px). A 340 px chart whose plot runs 36–336.
  it('stolper deler bredden likt', () => {
    expect(indexAt(36, 340, 10, 36, 4, 'band')).toBe(0);
    expect(indexAt(36 + 29, 340, 10, 36, 4, 'band')).toBe(0);
    expect(indexAt(36 + 31, 340, 10, 36, 4, 'band')).toBe(1);
    expect(indexAt(335, 340, 10, 36, 4, 'band')).toBe(9);
  });
  it('trykk på aksen eller utenfor gir nærmeste kant', () => {
    expect(indexAt(5, 340, 10, 36, 4, 'band')).toBe(0);
    expect(indexAt(339, 340, 10, 36, 4, 'band')).toBe(9);
  });
  it('punkter ligger fra kant til kant og velges etter nærmeste', () => {
    expect(indexAt(36, 340, 4, 36, 4, 'point')).toBe(0);
    expect(indexAt(36 + 140, 340, 4, 36, 4, 'point')).toBe(1);
    expect(indexAt(336, 340, 4, 36, 4, 'point')).toBe(3);
  });
  it('ingen data gir ingenting', () => {
    expect(indexAt(100, 340, 0, 36, 4, 'band')).toBeNull();
  });
});
