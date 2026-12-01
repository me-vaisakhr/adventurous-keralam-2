import { describe, expect, it } from 'vitest';
import { GOODS, grainFlow, pileCone, SACK_VOLUME, sackMass } from './grain.js';

describe('grain', () => {
  it('runs rice out of a rat hole in minutes, a torn seam far faster', () => {
    const rat = grainFlow('rice', 0.03);
    // A 50 kg sack through a 3 cm rat hole: a few minutes.
    expect(50 / rat / 60).toBeGreaterThan(2);
    expect(50 / rat / 60).toBeLessThan(15);
    expect(grainFlow('rice', 0.06)).toBeGreaterThan(rat * 5);
  });

  it('jams copra pieces in a hole they barely fit, while rice runs', () => {
    expect(grainFlow('copra', 0.06)).toBe(0);
    expect(grainFlow('rice', 0.01)).toBeGreaterThan(0);
  });

  it('heaps to its angle of repose: paddy steeper than rice', () => {
    const rice = pileCone('rice', 0.01);
    const paddy = pileCone('paddy', 0.01);
    expect(rice.height / rice.radius).toBeCloseTo(Math.tan(GOODS.rice.repose));
    expect(paddy.height).toBeGreaterThan(rice.height);
    // The cone holds the volume poured.
    expect((Math.PI * rice.radius ** 2 * rice.height) / 3).toBeCloseTo(0.01, 6);
  });

  it('weighs a full rice sack about 60 kg; soaked jute adds about a kilo', () => {
    expect(SACK_VOLUME * GOODS.rice.bulk).toBeGreaterThan(50);
    expect(sackMass('rice', 1)).toBeLessThan(70);
    expect(sackMass('rice', 0.5, 1) - sackMass('rice', 0.5)).toBeCloseTo(0.91);
  });
});
