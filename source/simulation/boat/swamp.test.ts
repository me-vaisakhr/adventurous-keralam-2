import { describe, expect, it } from 'vitest';
import { boatSummary, newBoat, stepBoat, type Boat } from './boat.js';
import { HULLS, hullSlices, hullVolumes } from './hull.js';
import type { LoadItem } from './load.js';
import { riverWater } from './water.js';

const still = riverWater({
  width: 60,
  depth: 3,
  speed: 0,
  bank: 0.3,
  bankTop: 2,
});
const idle = { push: 0, side: 0 };
function run(boat: Boat, load: readonly LoadItem[], seconds: number) {
  for (let f = 0; f < seconds * 60; f += 1)
    stepBoat(boat, load, still, idle, 1 / 60);
}

describe('swamping', () => {
  it('a ferry with ten aboard takes no water', () => {
    const boat = newBoat(HULLS.ferry, { x: 0, z: 0, yaw: 0 }, still);
    run(
      boat,
      Array.from({ length: 10 }, (_, i) => ({
        id: `${i}`,
        kind: 'person' as const,
        mass: 55,
        x: -2.5 + (i % 5) * 1.3,
        y: 0.7,
        z: 0,
      })),
      20,
    );
    expect(boat.state.water).toBe(0);
    expect(boatSummary(boat, still).swamped).toBe(false);
  });

  it('an overloaded one ships water and swamps; emptied of its load it floats awash, and bailed it comes back', () => {
    const boat = newBoat(HULLS.ferry, { x: 0, z: 0, yaw: 0 }, still);
    // More than the shell can hold up dry, less than it and its wood float swamped.
    const { outer } = hullVolumes(HULLS.ferry, hullSlices(HULLS.ferry));
    const mass = 1000 * outer - HULLS.ferry.mass + 150;
    const heavy: LoadItem[] = [
      { id: 'sacks', kind: 'cargo', mass, x: 0, y: 0.3, z: 0 },
    ];
    run(boat, heavy, 120);
    expect(boat.state.water).toBeGreaterThan(0.5);
    expect(boatSummary(boat, still).swamped).toBe(true);
    // The load goes over the side (people swim for it); the wood holds the full hull at the surface.
    run(boat, [], 30);
    expect(boatSummary(boat, still).swamped).toBe(true);
    expect(boat.state.heave).toBeGreaterThan(
      still.surface - HULLS.ferry.depth - 0.1,
    );
    expect(boat.state.heave).toBeLessThan(
      still.surface - HULLS.ferry.depth + 0.1,
    );
    boat.state.bailers = 2;
    run(boat, [], 3600);
    const after = boatSummary(boat, still);
    expect(after.swamped).toBe(false);
    expect(after.freeboard).toBeGreaterThan(0.3);
  });

  it('a heel that puts a gunwale under lets water in on that side', () => {
    const boat = newBoat(HULLS.vallam, { x: 0, z: 0, yaw: 0 }, still);
    run(
      boat,
      [{ id: 'p', kind: 'person', mass: 70, x: 0, y: 0.9, z: 0.45 }],
      10,
    );
    expect(boat.state.water).toBeGreaterThan(0);
  });
});
