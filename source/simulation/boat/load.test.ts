import { describe, expect, it } from 'vitest';
import { HULLS, hullSlices } from './hull.js';
import { massProperties, type MassProperties } from './load.js';

const out: MassProperties = {
  mass: 0,
  x: 0,
  y: 0,
  z: 0,
  pitchInertia: 0,
  rollInertia: 0,
  yawInertia: 0,
};
const spec = HULLS.ferry;
const slices = hullSlices(spec);

describe('massProperties', () => {
  it('weighs hull and people, the centre over a person on the right', () => {
    massProperties(
      spec,
      slices,
      [{ id: 'a', kind: 'person', mass: 60, x: 0, y: 0.8, z: 0.6 }],
      0,
      0,
      0,
      out,
    );
    expect(out.mass).toBe(510);
    expect(out.z).toBeCloseTo((60 * 0.6) / 510, 6);
    expect(out.y).toBeGreaterThan(0.4 * 0.6);
  });

  it('adds a person far forward to the pitch inertia', () => {
    massProperties(spec, slices, [], 0, 0, 0, out);
    const bare = out.pitchInertia;
    massProperties(
      spec,
      slices,
      [{ id: 'a', kind: 'person', mass: 60, x: 4, y: 0.7, z: 0 }],
      0,
      0,
      0,
      out,
    );
    expect(out.pitchInertia).toBeGreaterThan(bare + 60 * 3 * 3);
  });

  it('spreads sand low over the hold', () => {
    massProperties(HULLS.sand, hullSlices(HULLS.sand), [], 1, 0, 0, out);
    expect(out.mass).toBe(900 + 1900);
    expect(out.y).toBeLessThan(0.4);
    expect(Math.abs(out.x)).toBeLessThan(0.01);
  });

  it('runs shipped water to the low side', () => {
    massProperties(spec, slices, [], 0, 0.5, 0.1, out);
    expect(out.z).toBeGreaterThan(0.01);
    massProperties(spec, slices, [], 0, 0.5, -0.1, out);
    expect(out.z).toBeLessThan(-0.01);
  });
});
