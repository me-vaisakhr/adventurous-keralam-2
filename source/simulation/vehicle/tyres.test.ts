import { describe, expect, it } from 'vitest';
import { CAR_TYRE } from '../tyre.js';
import {
  CHEW_METRES,
  FLAT_KPA,
  chewedShare,
  newTyre,
  steepestEdge,
  stepTyre,
  strokesTo,
  tyreFromCrash,
  withTyreJob,
  type TyreState,
  type TyreStep,
} from './tyres.js';

const step = (over: Partial<TyreStep> = {}): TyreStep => ({
  seconds: 1,
  speed: 15,
  ground: 'tar',
  loadKg: CAR_TYRE.load,
  air: 30,
  sideways: 0,
  locked: false,
  edge: 0,
  seed: 1,
  ...over,
});
/** Runs a tyre for `seconds` in one-second steps, collecting what happened. */
const run = (
  tyre: TyreState,
  seconds: number,
  over: Partial<TyreStep> = {},
): string[] => {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += 1)
    seen.push(...stepTyre(tyre, step({ ...over, seed: t * 7 + 3 })));
  return seen;
};

describe('a tyre through its frames', () => {
  it('leaks slowly through a nail: still firm after a minute, flat in about ten', () => {
    const tyre = withTyreJob(newTyre(), 'puncture');
    expect(tyre.leak).toBe('nail');
    run(tyre, 60, { speed: 0 });
    expect(tyre.kPa).toBeGreaterThan(110);
    const seen = run(tyre, 600, { speed: 0 });
    expect(tyre.kPa).toBeLessThan(FLAT_KPA);
    expect(seen).toContain('flat');
  });

  it('warms by flexing: about 30 °C over the air pumped right at 80 km/h, far hotter flat', () => {
    const right = newTyre();
    run(right, 1500, { speed: 22 });
    expect(right.heat).toBeGreaterThan(25);
    expect(right.heat).toBeLessThan(35);
    const flat = withTyreJob(newTyre(), 'deflate');
    run(flat, 120, { speed: 12 });
    expect(flat.heat ?? 0).toBeGreaterThan((right.heat ?? 0) * 1.3);
  });

  it('driven flat is ruined, chewed down to its rim, and in time blows out from the heat', () => {
    const tyre = withTyreJob(newTyre(), 'deflate');
    const seen = run(tyre, 900, { speed: 12 });
    expect(tyre.ruined).toBe(true);
    expect(chewedShare(tyre)).toBe(1);
    expect(seen).toContain('on-rim');
    expect(seen).toContain('blow-out');
    expect(tyre.tread).toBe(0);
    // Pumped right at the same speed it neither heats that far nor fails.
    const right = newTyre();
    expect(run(right, 900, { speed: 12 })).toEqual([]);
  });

  it('pinches on an edge hit fast or soft, not crawling; a harder hit breaks its cords', () => {
    const crawling = newTyre();
    expect(stepTyre(crawling, step({ speed: 1.5, edge: 0.12 }))).toEqual([]);
    const fast = newTyre();
    const seen = stepTyre(fast, step({ speed: 22, edge: 0.15, seconds: 0.02 }));
    expect(seen).toContain('pinch-flat');
    expect(fast.leak).toBe('pinch');
    const soft = withTyreJob(newTyre(), 'soft');
    expect(
      stepTyre(soft, step({ speed: 15, edge: 0.15, seconds: 0.02 })),
    ).toContain('bulge');
    expect(soft.bulged).toBe(true);
  });

  it('rolls its bead off cornered hard soft, not pumped right', () => {
    const soft = { ...newTyre(), kPa: 40 };
    expect(stepTyre(soft, step({ sideways: 4, seconds: 0.02 }))).toContain(
      'bead-off',
    );
    expect(soft.kPa).toBe(0);
    const right = newTyre();
    expect(stepTyre(right, step({ sideways: 6, seconds: 0.02 }))).toEqual([]);
  });

  it('grinds a flat spot as far as it slides locked', () => {
    const tyre = newTyre();
    stepTyre(tyre, step({ locked: true, speed: 10, seconds: 1 }));
    expect(tyre.flatSpot ?? 0).toBeGreaterThan(0.002);
    expect(tyre.flatSpot ?? 0).toBeLessThanOrEqual(CAR_TYRE.tread);
  });

  it('wears its tread over its life, faster on laterite', () => {
    const tar = newTyre();
    const laterite = newTyre();
    stepTyre(tar, step({ seconds: 1000, speed: 20 }));
    stepTyre(laterite, step({ seconds: 1000, speed: 20, ground: 'laterite' }));
    // 20 km of a 40 000 km life.
    expect(1 - tar.tread).toBeCloseTo(20 / 40_000, 4);
    expect(laterite.tread).toBeLessThan(tar.tread);
  });

  it('sheds a retread run hot (soft, fast), never one run cool', () => {
    const cool = withTyreJob(newTyre(), 'retread');
    expect(run(cool, 600, { speed: 15 })).not.toContain('tread-separation');
    const tyre = withTyreJob(withTyreJob(newTyre(), 'retread'), 'soft');
    const seen = run(tyre, 600, { speed: 25 });
    expect(seen).toContain('tread-separation');
    expect(tyre.separated).toBe(true);
  });
});

describe('the edges a wheel meets', () => {
  it('finds a kerb face or a pothole lip, not a ramp or a breaker', () => {
    const kerb = [0, 0, 0, 0.15, 0.15];
    expect(steepestEdge(kerb, kerb.length, 0.02)).toBeCloseTo(0.15, 6);
    const ramp = [0, 0.004, 0.008, 0.012, 0.016];
    expect(steepestEdge(ramp, ramp.length, 0.02)).toBe(0);
    const down = [0.15, 0, 0];
    expect(steepestEdge(down, down.length, 0.02)).toBe(0);
  });
});

describe('the Workshop and the puncture shop', () => {
  it('patches a puncture and pumps it up, but cannot patch a cut sidewall', () => {
    const punctured = { ...withTyreJob(newTyre(), 'puncture'), kPa: 30 };
    const patched = withTyreJob(punctured, 'patch');
    expect(patched.leak).toBe('none');
    expect(patched.fault).toBeUndefined();
    expect(patched.kPa).toBe(CAR_TYRE.working);
    const cut = withTyreJob(newTyre(), 'sidewall-cut');
    expect(withTyreJob(cut, 'patch')).toBe(cut);
    expect(withTyreJob(cut, 'new')).toEqual(newTyre());
  });

  it('runs one flat to its rim, and counts the foot pump’s strokes back up', () => {
    const rim = withTyreJob(newTyre(), 'run-flat');
    expect(chewedShare(rim)).toBe(1);
    expect(rim.flatRun).toBe(CHEW_METRES);
    expect(strokesTo(0)).toBeGreaterThan(100);
    expect(strokesTo(CAR_TYRE.working)).toBe(0);
  });

  it('bursts, cuts or knocks a tyre by the crash’s blow, keeping a worse hole', () => {
    const hard = newTyre();
    expect(tyreFromCrash(hard, 9)).toBe('blow-out');
    expect(hard.leak).toBe('burst');
    const lesser = newTyre();
    expect(tyreFromCrash(lesser, 6)).toBe('sidewall-cut');
    expect(lesser.leak).toBe('gash');
    expect(tyreFromCrash(hard, 3)).toBe('slow-leak');
    expect(hard.leak).toBe('burst');
  });
});
