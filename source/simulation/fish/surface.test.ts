import { describe, expect, it } from 'vitest';
import { stockWater } from './habitat.js';
import { stepFish } from './step.js';
import { basin } from './test-support.js';
import type { FishEvent, FishGroup, FishWorld } from './types.js';

const DT = 0.1;

function count(
  kind: string,
  event: FishEvent,
  w: FishWorld,
  seconds: number,
): { events: number; groups: FishGroup[] } {
  const groups = stockWater(w.water, w.month, 21).filter(
    (g) => g.spec.kind === kind,
  );
  let events = 0;
  for (let t = 0; t < seconds; t += DT) {
    w.clock += DT;
    stepFish(groups, w, DT);
    events += groups.filter((g) => g.event === event).length;
  }
  return { events, groups };
}

const world = (hour: number, rain = 0): FishWorld => ({
  clock: 0,
  hour,
  month: 0,
  rain,
  water: basin(),
  threats: [],
  lures: [],
});

describe('surface life', () => {
  it('a varal rises to gulp air within five minutes, and comes up to the surface to do it', () => {
    const w = world(12);
    const groups = stockWater(w.water, 0, 21).filter(
      (g) => g.spec.kind === 'varal',
    );
    let plops = 0;
    let highest = -Infinity;
    for (let t = 0; t < 300; t += DT) {
      w.clock += DT;
      stepFish(groups, w, DT);
      plops += groups.filter((g) => g.event === 'plop').length;
      for (const g of groups) highest = Math.max(highest, g.y);
    }
    expect(plops).toBeGreaterThan(0);
    expect(highest).toBeGreaterThan(-0.1);
  });

  it('tilapia sip more at dawn than at midday, and more in heavy rain', () => {
    const dawn = count('tilapia', 'ring', world(6.5), 600).events;
    const noon = count('tilapia', 'ring', world(12), 600).events;
    const rain = count('tilapia', 'ring', world(12, 1), 600).events;
    expect(dawn).toBeGreaterThan(noon);
    expect(rain).toBeGreaterThan(noon);
  });

  it('tilapia hold shallower at dusk than at midday', () => {
    const mean = (gs: FishGroup[]) =>
      gs.reduce((s, g) => s + g.y, 0) / gs.length;
    const dusk = count('tilapia', 'ring', world(18), 60).groups;
    const noon = count('tilapia', 'ring', world(12), 60).groups;
    expect(mean(dusk)).toBeGreaterThan(mean(noon));
  });

  it('thrown rice draws tilapia within reach, and they gather at it', () => {
    const w = world(12);
    w.lures = [{ x: 5, z: 5 }];
    const groups = stockWater(w.water, 0, 21).filter(
      (g) => g.spec.kind === 'tilapia',
    );
    for (const g of groups) {
      g.x = 7;
      g.z = 5;
    }
    for (let t = 0; t < 30; t += DT) {
      w.clock += DT;
      stepFish(groups, w, DT);
    }
    for (const g of groups) {
      expect(g.activity).toBe('lured');
      expect(Math.hypot(g.x - 5, g.z - 5)).toBeLessThan(0.5);
    }
  });

  it('a person standing still at the edge draws tilapia close and up, short of where they would take fright', () => {
    const w = world(12);
    w.threats = [{ id: 'p', x: 5, z: 1, vx: 0, vz: 0 }];
    w.lures = [{ x: 5, z: 1, person: true }];
    const groups = stockWater(w.water, 0, 21).filter(
      (g) => g.spec.kind === 'tilapia',
    );
    for (const g of groups) {
      g.x = 5;
      g.z = 4;
    }
    for (let t = 0; t < 30; t += DT) {
      w.clock += DT;
      stepFish(groups, w, DT);
    }
    for (const g of groups) {
      expect(g.activity).toBe('lured');
      const d = Math.hypot(g.x - 5, g.z - 1);
      const fright = g.spec.flee.walk * g.spec.flee.still;
      expect(d).toBeGreaterThan(fright);
      expect(d).toBeLessThan(fright + 1);
      expect(g.y).toBeGreaterThan(-0.2);
    }
  });
});
