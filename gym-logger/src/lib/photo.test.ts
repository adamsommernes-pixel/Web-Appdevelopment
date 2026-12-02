import { describe, expect, it } from 'vitest';
import { fitSize } from './photo';

describe('forsidebilde', () => {
  it('krymper den lengste siden til 1600 px og beholder formen', () => {
    expect(fitSize(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(3024, 4032)).toEqual({ width: 1200, height: 1600 });
  });
  it('forstørrer aldri små bilder', () => {
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
