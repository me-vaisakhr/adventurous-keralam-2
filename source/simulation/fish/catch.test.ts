import { describe, expect, it } from 'vitest';
import { fishNear, takeFish } from './catch.js';
import { stockWater } from './habitat.js';
import { FISH_STEP, stepFish } from './step.js';
import { basin } from './test-support.js';
import type { FishWorld } from './types.js';

describe('birds taking fish', () => {
  it('finds a fish near the surface within reach, and none too deep', () => {
    const water = basin();
    const groups = stockWater(water, 0, 4);
    const g = groups[0];
    if (!g) throw new Error('no fish');
    g.y = -0.1;
    expect(fishNear([g], water.surface, g.x + 1, g.z, 2, 0.3)).toEqual({
      x: g.x,
      z: g.z,
    });
    g.y = -0.6;
    expect(fishNear([g], water.surface, g.x + 1, g.z, 2, 0.3)).toBeUndefined();
  });

  it('a catch takes one fish from the group, which fills back up over minutes', () => {
    const water = basin();
    const groups = stockWater(water, 0, 4).filter(
      (g) => g.spec.kind === 'paral',
    );
    const g = groups[0];
    if (!g) throw new Error('no paral');
    const full = g.count;
    expect(takeFish(groups, g.x, g.z, 0.4, 0)).toBe(true);
    expect(g.count).toBe(full - 1);
    expect(takeFish(groups, g.x + 5, g.z + 5, 0.1, 0)).toBe(false);
    const world: FishWorld = {
      clock: 0,
      hour: 12,
      month: 0,
      rain: 0,
      water,
      threats: [],
      lures: [],
    };
    for (let t = 0; t < FISH_STEP.refill - 1; t += 0.5) {
      world.clock += 0.5;
      stepFish(groups, world, 0.5);
    }
    expect(g.count).toBe(full - 1);
    for (let t = 0; t < 2; t += 0.5) {
      world.clock += 0.5;
      stepFish(groups, world, 0.5);
    }
    expect(g.count).toBe(full);
  });

  it('never takes from an empty group', () => {
    const groups = stockWater(basin(), 0, 4).filter(
      (g) => g.spec.kind === 'varal',
    );
    const g = groups[0];
    if (!g) throw new Error('no varal');
    expect(takeFish(groups, g.x, g.z, 0.4, 0)).toBe(true);
    expect(g.count).toBe(0);
    expect(takeFish(groups, g.x, g.z, 0.4, 0)).toBe(false);
    expect(fishNear(groups, 0, g.x, g.z, 1, 10)).toBeUndefined();
  });
});
