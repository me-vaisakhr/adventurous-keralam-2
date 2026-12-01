import { describe, expect, it } from 'vitest';
import { COCONUT, fallFrom } from './plants.js';
import { bobDent, dentOf, IMPACT, waterImpact } from './water-impact.js';

const NUT = COCONUT.nutDiameterM / 2;
/** The water held by a dent as the wave field draws it. */
const held = (dent: { strength: number; radius: number }) =>
  2 * Math.PI * dent.radius * dent.radius * dent.strength;

describe('water impact', () => {
  it('opens a cavity that grows with the fourth root of the impact energy', () => {
    const one = waterImpact({ mass: 1, speed: 4, size: 0.01 });
    const sixteen = waterImpact({ mass: 16, speed: 4, size: 0.01 });
    expect(sixteen.energy).toBeCloseTo(16 * one.energy, 9);
    expect(sixteen.cavity).toBeCloseTo(2 * one.cavity, 9);
    expect(one.momentum).toBe(4);
    expect(one.jet).toBeCloseTo(IMPACT.jet * 4, 9);
  });
  it('dents the field with the volume of water thrown aside', () => {
    const impact = waterImpact({ mass: 2, speed: 5, size: 0.05 });
    expect(held(impact.dent)).toBeCloseTo(impact.volume, 9);
    expect(impact.volume).toBeCloseTo(
      (2 / 3) * Math.PI * impact.cavity ** 3,
      9,
    );
  });
  it('makes a heavier or faster thing splash harder than a light, slow one', () => {
    const fall = fallFrom(13.5, COCONUT.nutMassKg);
    const nut = waterImpact({
      mass: COCONUT.nutMassKg,
      speed: fall.impactSpeed,
      size: NUT,
    });
    const pebble = waterImpact({ mass: 0.05, speed: 4, size: 0.02 });
    expect(nut.volume).toBeGreaterThan(pebble.volume * 100);
    expect(nut.dent.strength).toBeGreaterThan(pebble.dent.strength);
    // A falling ripe nut opens a cavity a few times its own size.
    expect(nut.cavity).toBeGreaterThan(NUT);
    expect(nut.cavity).toBeLessThan(1);
  });
  it('spreads a broad, flat thing’s splash wide and shallow', () => {
    const ball = waterImpact({ mass: 4, speed: 5, size: 0.1 });
    const frond = waterImpact({ mass: 4, speed: 5, size: 0.6 });
    expect(frond.volume).toBeCloseTo(ball.volume, 9);
    expect(frond.dent.radius).toBeGreaterThan(ball.dent.radius);
    expect(frond.dent.strength).toBeLessThan(ball.dent.strength);
  });
  it('keeps a dent’s water when widened to what a field can draw', () => {
    const fine = dentOf(0.001, 0.02);
    const coarse = dentOf(0.001, 0.02, 0.1);
    expect(coarse.radius).toBe(0.1);
    expect(held(coarse)).toBeCloseTo(held(fine), 12);
  });
  it('sends rings from a bobbing float in proportion to its waterline and rise', () => {
    const area = 0.03;
    expect(held(bobDent(area, 0.01))).toBeCloseTo(area * 0.01, 12);
    expect(held(bobDent(area, -0.02))).toBeCloseTo(area * 0.02, 12);
    expect(bobDent(area, 0).strength).toBe(0);
  });
  it('touches nothing when nothing moves, and rejects nonsense', () => {
    const still = waterImpact({ mass: 3, speed: 0, size: 0 });
    expect(still.volume).toBe(0);
    expect(still.dent.strength).toBe(0);
    expect(() => waterImpact({ mass: -1, speed: 1, size: 0.1 })).toThrow(
      RangeError,
    );
    expect(() =>
      waterImpact({ mass: 1, speed: Number.NaN, size: 0.1 }),
    ).toThrow(RangeError);
  });
});
