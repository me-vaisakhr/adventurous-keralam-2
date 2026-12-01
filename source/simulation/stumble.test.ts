import { describe, expect, it } from 'vitest';
import { LAND } from './land.js';
import { STUMBLE, stumbleChance } from './stumble.js';

const DEGREES = Math.PI / 180;

describe('stumbling downhill', () => {
  it('never stumbles walking, uphill, or on gentle slopes', () => {
    expect(stumbleChance('walk', -LAND.steepest, false, 1)).toBe(0);
    expect(stumbleChance('run', LAND.steepest, false, 1)).toBe(0);
    expect(stumbleChance('run', -Math.tan(15 * DEGREES), false, 1)).toBe(0);
  });

  it('stumbles more often the steeper the run, and more with water', () => {
    const steep = stumbleChance('run', -LAND.steepest, false, 1);
    const less = stumbleChance('run', -Math.tan(25 * DEGREES), false, 1);
    expect(steep).toBeCloseTo(STUMBLE.perSecond);
    expect(less).toBeGreaterThan(0);
    expect(less).toBeLessThan(steep);
    expect(stumbleChance('run', -LAND.steepest, true, 1)).toBeCloseTo(
      STUMBLE.perSecond * STUMBLE.withWater,
    );
  });
});
