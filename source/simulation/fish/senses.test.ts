import { describe, expect, it } from 'vitest';
import { stockWater } from './habitat.js';
import { frightOf } from './senses.js';
import { basin } from './test-support.js';
import type { FishGroup, FishThreat } from './types.js';

function tilapiaAt(x: number, z: number): FishGroup {
  const group = stockWater(basin(), 0, 5).find(
    (g) => g.spec.kind === 'tilapia',
  );
  if (!group) throw new Error('no tilapia');
  group.x = x;
  group.z = z;
  return group;
}

const person = (x: number, z: number, speed: number): FishThreat => ({
  id: 'p',
  x,
  z,
  vx: speed,
  vz: 0,
});

describe('what frightens a fish', () => {
  it('a walking person at 2 m frightens it; a still one at 2 m does not (it is used to them)', () => {
    const g = tilapiaAt(5, 5);
    expect(frightOf(g, [person(5, 7, 1)])).toBeDefined();
    expect(frightOf(g, [person(5, 7, 0)])).toBeUndefined();
  });

  it('a running person frightens it from further than a walking one', () => {
    const g = tilapiaAt(5, 5);
    expect(frightOf(g, [person(5, 9, 1)])).toBeUndefined();
    expect(frightOf(g, [person(5, 9, 3)])).toBeDefined();
  });

  it('a splash frightens it as a running person does, and the strongest fright wins', () => {
    const g = tilapiaAt(5, 5);
    const splash: FishThreat = {
      id: 's',
      x: 5,
      z: 6,
      vx: 0,
      vz: 0,
      splash: true,
    };
    const fright = frightOf(g, [person(5, 7.5, 1), splash]);
    expect(fright?.z).toBe(6);
    expect(fright?.strength).toBeGreaterThan(0.5);
  });
});
