import { describe, expect, it } from 'vitest';
import { SPRINGS, VelocityTracker, nearest, project, rubberband, sampleSpring, stepSpring } from './spring';

function settle(cfg = SPRINGS.default, v0 = 0) {
  let x = 0;
  let v = v0;
  let max = 0;
  let t = 0;
  while (t < 3) {
    [x, v] = stepSpring(x, v, 100, 1 / 60, cfg);
    max = Math.max(max, x);
    t += 1 / 60;
  }
  return { x, v, max };
}

describe('spring', () => {
  it('reaches the target', () => {
    const { x, v } = settle();
    expect(x).toBeCloseTo(100, 1);
    expect(Math.abs(v)).toBeLessThan(0.5);
  });

  it('does not overshoot when critically damped', () => {
    expect(settle(SPRINGS.default).max).toBeLessThanOrEqual(100.01);
  });

  it('overshoots a little with damping below 1', () => {
    const { max } = settle(SPRINGS.momentum);
    expect(max).toBeGreaterThan(100);
    expect(max).toBeLessThan(110);
  });

  it('takes about the response time to get most of the way', () => {
    let x = 0;
    let v = 0;
    for (let i = 0; i < 0.35 * 60; i++) [x, v] = stepSpring(x, v, 100, 1 / 60, SPRINGS.default);
    expect(x).toBeGreaterThan(90);
  });

  it('carries incoming velocity forward', () => {
    const [a] = stepSpring(0, 0, 100, 1 / 60, SPRINGS.default);
    const [b] = stepSpring(0, 2000, 100, 1 / 60, SPRINGS.default);
    expect(b).toBeGreaterThan(a);
  });
});

describe('gesture helpers', () => {
  it('projects momentum with exponential decay', () => {
    expect(project(1000)).toBeCloseTo(499, 0);
    expect(project(-1000)).toBeCloseTo(-499, 0);
    expect(project(0)).toBe(0);
  });

  it('rubber-bands with growing resistance', () => {
    const a = rubberband(50, 600);
    const b = rubberband(500, 600);
    expect(a).toBeLessThan(50);
    expect(b).toBeLessThan(500 * 0.55);
    expect(b / 500).toBeLessThan(a / 50);
    expect(rubberband(-50, 600)).toBeCloseTo(-a);
  });

  it('measures release velocity over the last moments', () => {
    const tr = new VelocityTracker();
    tr.add(0, 0);
    tr.add(10, 10);
    tr.add(20, 20);
    expect(tr.velocity(20)).toBeCloseTo(1000);
    // Holdt stille før slipp: null fart. Held still before release: no velocity.
    expect(tr.velocity(200)).toBe(0);
  });

  it('finds the nearest snap point', () => {
    expect(nearest(130, [0, 100, 200])).toBe(100);
    expect(nearest(-40, [0, 100])).toBe(0);
  });
});

describe('sampled spring path (played as compositor keyframes)', () => {
  it('starts at the current value, ends exactly on target, at 60 points a second', () => {
    const { values, velocities } = sampleSpring(300, 0, 0, SPRINGS.default);
    expect(values[0]).toBe(300);
    expect(values.at(-1)).toBe(0);
    expect(velocities.at(-1)).toBe(0);
    // Omtrent et halvt sekund for en kritisk dempet fjær med respons 0.35. About half a second.
    expect(values.length).toBeGreaterThan(20);
    expect(values.length).toBeLessThan(50);
  });

  it('keeps the release velocity in the first frames', () => {
    const still = sampleSpring(0, 0, 100, SPRINGS.default).values[1];
    const flung = sampleSpring(0, 3000, 100, SPRINGS.default).values[1];
    expect(flung).toBeGreaterThan(still);
  });

  it('has a single frame when already at rest on target', () => {
    expect(sampleSpring(5, 0, 5, SPRINGS.default).values).toEqual([5, 5]);
  });
});
