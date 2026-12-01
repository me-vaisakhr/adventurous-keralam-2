import { describe, expect, it } from 'vitest';
import { stockWater } from './habitat.js';
import { stepFish } from './step.js';
import { basin } from './test-support.js';
import type { FishGroup, FishThreat, FishWorld } from './types.js';

const DT = 0.1;

function world(overrides: Partial<FishWorld> = {}): FishWorld {
  return {
    clock: 0,
    hour: 12,
    month: 0,
    rain: 0,
    water: basin(),
    threats: [],
    lures: [],
    ...overrides,
  };
}

function run(
  groups: FishGroup[],
  w: FishWorld,
  seconds: number,
  each?: (w: FishWorld) => void,
): void {
  for (let t = 0; t < seconds; t += DT) {
    w.clock += DT;
    each?.(w);
    stepFish(groups, w, DT);
  }
}

describe('stepping the fish', () => {
  it('keeps every group in water deep enough for it, under the surface and above the bed, for ten minutes', () => {
    const w = world();
    const groups = stockWater(w.water, 0, 11);
    run(groups, w, 600, () => {
      for (const g of groups) {
        const depth = w.water.depth(g.x, g.z);
        expect(depth, g.id).toBeGreaterThan(0);
        expect(g.y, g.id).toBeLessThan(w.water.surface);
        expect(g.y, g.id).toBeGreaterThanOrEqual(
          w.water.surface - depth - 1e-9,
        );
      }
    });
  });

  it('wanders: a calm group moves about', () => {
    const w = world();
    const groups = stockWater(w.water, 0, 11);
    const start = groups.map((g) => ({ x: g.x, z: g.z }));
    run(groups, w, 120);
    const moved = groups.filter(
      (g, i) =>
        Math.hypot(g.x - (start[i]?.x ?? 0), g.z - (start[i]?.z ?? 0)) > 0.5,
    );
    expect(moved.length).toBeGreaterThan(groups.length / 2);
  });

  it('flees a walking person, scattering once, and goes back to its ways after its regroup time', () => {
    const w = world();
    const paral = stockWater(w.water, 0, 11)
      .filter((g) => g.spec.kind === 'paral')
      .slice(0, 1);
    const g = paral[0];
    if (!g) throw new Error('no paral');
    g.x = 5;
    g.z = 5;
    const person: FishThreat = { id: 'p', x: 5, z: 6.5, vx: 1, vz: 0 };
    w.threats = [person];
    let scatters = 0;
    run(paral, w, 1, () => {
      if (g.event === 'scatter') scatters += 1;
    });
    expect(g.activity).toBe('flee');
    expect(scatters).toBe(1);
    expect(Math.hypot(g.x - person.x, g.z - person.z)).toBeGreaterThan(1.5);
    w.threats = [];
    run(paral, w, g.spec.regroup + 1);
    expect(g.activity).toBe('cruise');
  });

  it('gets used to a still person: it does not flee one standing 2 m off', () => {
    const w = world({ threats: [{ id: 'p', x: 5, z: 7, vx: 0, vz: 0 }] });
    const groups = stockWater(w.water, 0, 11).filter(
      (g) => g.spec.kind === 'tilapia',
    );
    for (const g of groups) {
      g.x = 5;
      g.z = 5;
    }
    run(groups, w, 2);
    expect(groups.every((g) => g.activity !== 'flee')).toBe(true);
  });
});
