import { describe, expect, it } from 'vitest';
import { MAX_SET_KG, checkBodyweight, checkSetWeight, referenceKg } from './weightCheck';

const done = (weight: number, reps: number, set_type = 'normal') => ({ weight, reps, set_type, completed_at: '2026-11-01T10:00:00Z' });

describe('vektvakt for sett', () => {
  it('referansen er beste beregnede 1RM fra fullførte arbeidssett', () => {
    expect(referenceKg([done(100, 1), done(80, 10)])).toBeCloseTo(106.67, 1);
    // Oppvarming, uferdige og tomme sett teller ikke.
    expect(referenceKg([done(200, 5, 'warmup'), { weight: 300, reps: 5, completed_at: null }, done(0, 10)])).toBe(0);
  });

  it('stopper vekter over taket, også uten historikk', () => {
    expect(checkSetWeight(MAX_SET_KG + 1, 0)).toEqual({ level: 'block', maxKg: MAX_SET_KG });
    expect(checkSetWeight(1000, 500)).toEqual({ level: 'block', maxKg: MAX_SET_KG });
    expect(checkSetWeight(MAX_SET_KG, 0).level).toBe('ok');
  });

  it('uten historikk sjekkes bare taket', () => {
    expect(checkSetWeight(250, 0).level).toBe('ok');
  });

  it('vanlig fremgang og ekte rekorder går rett gjennom', () => {
    expect(checkSetWeight(110, 100).level).toBe('ok');
    expect(checkSetWeight(150, 100).level).toBe('ok');
    // Små vekter: 4 → 8 kg er dobbelt, men under 10 kg hopp.
    expect(checkSetWeight(8, 4).level).toBe('ok');
  });

  it('spør ved dobbel vekt og foreslår vekten delt på ti ved en null for mye', () => {
    expect(checkSetWeight(200, 100)).toEqual({ level: 'jump', refKg: 100, suggestKg: null });
    expect(checkSetWeight(500, 60)).toEqual({ level: 'jump', refKg: 60, suggestKg: 50 });
    expect(checkSetWeight(225, 25)).toEqual({ level: 'jump', refKg: 25, suggestKg: 22.5 });
    // En tidel som ikke passer med historikken foreslås ikke.
    expect(checkSetWeight(300, 140)).toEqual({ level: 'jump', refKg: 140, suggestKg: null });
  });

  it('null og negativt er greit (tomt felt)', () => {
    expect(checkSetWeight(0, 100).level).toBe('ok');
  });
});

describe('vektvakt for kroppsvekt', () => {
  it('stopper tall utenfor 25–300 kg', () => {
    expect(checkBodyweight(800, 80).level).toBe('block');
    expect(checkBodyweight(8, 80).level).toBe('block');
  });
  it('spør ved over 20 % endring fra forrige måling', () => {
    expect(checkBodyweight(160, 80)).toEqual({ level: 'jump', previousKg: 80 });
    expect(checkBodyweight(82, 80).level).toBe('ok');
    expect(checkBodyweight(120, 0).level).toBe('ok');
  });
});
