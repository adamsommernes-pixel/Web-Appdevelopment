import { describe, expect, it } from 'vitest';
import { milestoneFor } from './milestone';

describe('milestoneFor', () => {
  it('første, runde tall opp til 500, så hver 250.', () => {
    expect([1, 2, 10, 11, 25, 50, 99, 100, 150, 500, 600, 750, 1000, 1100].map(milestoneFor)).toEqual([
      1,
      undefined,
      10,
      undefined,
      25,
      50,
      undefined,
      100,
      150,
      500,
      undefined,
      750,
      1000,
      undefined,
    ]);
  });
});
