import { describe, expect, it } from 'vitest';
import {
  bottleBall,
  bottleBody,
  floatAngle,
  inflow,
  mouthBelow,
} from './bottle.js';
import { draught } from './floating.js';

describe('a glass bottle in water', () => {
  it('holds about what its kind should and floats empty', () => {
    const soda = bottleBody('soda');
    // A Codd-neck soda bottle holds 200–300 ml in about 0.35 kg of thick glass.
    expect(soda.capacity * 1e6).toBeGreaterThan(200);
    expect(soda.capacity * 1e6).toBeLessThan(300);
    expect(soda.glass).toBeGreaterThan(0.25);
    for (const kind of ['kuppi', 'soda', 'jar'] as const) {
      const empty = bottleBall(kind, 0);
      expect(draught(empty)).toBeLessThan(2 * empty.radius);
    }
  });

  it('sinks once full', () => {
    for (const kind of ['kuppi', 'soda', 'jar'] as const) {
      const full = bottleBall(kind, bottleBody(kind).capacity);
      expect(draught(full)).toBe(2 * full.radius);
    }
  });

  it('takes water faster deeper, and a wide jar faster than a narrow neck', () => {
    expect(inflow('soda', -0.01)).toBe(0);
    expect(inflow('soda', 0.02)).toBeGreaterThan(inflow('soda', 0.005));
    expect(inflow('jar', 0.01)).toBeGreaterThan(inflow('soda', 0.01) * 5);
  });

  it('floats neck-up with its mouth clear, lower as it fills', () => {
    const body = bottleBody('soda');
    const clear = mouthBelow('soda', 0);
    expect(clear).toBeLessThan(0);
    // Calm, nothing gets in; a strong breeze's waves slop over.
    expect(inflow('soda', clear, 0)).toBe(0);
    expect(mouthBelow('soda', body.capacity / 2)).toBeGreaterThan(clear);
    expect(mouthBelow('soda', body.capacity)).toBeGreaterThan(0);
    expect(floatAngle(1)).toBeGreaterThan(floatAngle(0));
  });
});
