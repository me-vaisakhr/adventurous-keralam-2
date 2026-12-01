import { describe, expect, it } from 'vitest';
import { GRAVITY } from './plants.js';
import {
  COIR_ROPE,
  ropeMass,
  ropeStrength,
  ropeMargin,
  sagUnder,
  tieTension,
} from './rope.js';

describe('a coir rope', () => {
  it('is heavier soaked', () => {
    expect(ropeMass(0)).toBeCloseTo(COIR_ROPE.dryMass);
    expect(ropeMass(1)).toBeCloseTo(COIR_ROPE.dryMass * 1.6);
    expect(ropeMass(2)).toBe(ropeMass(1));
  });

  it('weakens with age and a soaking', () => {
    expect(ropeStrength('new', 0)).toBe(COIR_ROPE.breaking);
    expect(ropeStrength('rotten', 0)).toBeLessThan(ropeStrength('frayed', 0));
    expect(ropeStrength('new', 1)).toBeLessThan(ropeStrength('new', 0));
  });

  it('pulls harder the flatter it is strung', () => {
    // A tie carrying 5 kg, the rope leaving it at 30° below level: twice the weight.
    expect(tieTension(5, Math.PI / 6)).toBeCloseTo(5 * GRAVITY * 2);
    expect(tieTension(5, 0.05)).toBeGreaterThan(tieTension(5, 0.5) * 9);
  });

  it('sags less pulled harder, and agrees with the pull it is strung at', () => {
    const span = 4;
    const load = 11;
    const rope = ropeMass(0) * span;
    const pull = 900;
    const sag = sagUnder(span, load, rope, pull);
    expect(sagUnder(span, load, rope, pull * 2)).toBeCloseTo(sag / 2);
    // Back again: with the load at its middle the rope runs nearly straight to it, leaving each tie at about
    // atan(sag / half-span), the tie carrying half of everything.
    const angle = Math.atan(sag / (span / 2));
    // Within the shallow-sag estimate's error (it takes the slope's sine for its tangent).
    const back = tieTension((load + rope) / 2, angle);
    expect(Math.abs(back - pull) / pull).toBeLessThan(0.03);
  });

  it('has a margin over the pull', () => {
    expect(ropeMargin(3000, 600)).toBe(5);
    expect(ropeMargin(3000, 0)).toBe(Infinity);
  });
});
