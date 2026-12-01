import { beforeAll, describe, expect, it } from 'vitest';
import { groundHeightAt } from './first-locality.js';
import { landHeightAt } from './land.js';
import { isStandingSpot } from './movement.js';
import {
  compileWorld,
  WORLD,
  worldSolids,
  type CompiledWorld,
} from './world/index.js';
import {
  clampToWalk,
  isDeepWater,
  isWalkSolid,
  useWalkWorld,
  WADE_DEPTH,
  walkBounds,
  walkLandAt,
} from './walk-world.js';

let compiled: CompiledWorld;
beforeAll(() => {
  compiled = compileWorld(WORLD);
}, 60_000);

describe('without a world (tests, old callers)', () => {
  it("keeps today's village rules and bounds", () => {
    useWalkWorld(undefined);
    expect(walkBounds()).toEqual({ minX: -60, maxX: 60, minZ: -152, maxZ: 58 });
    expect(clampToWalk({ x: 500, z: 0 })).toEqual({ x: 60, z: 0 });
    expect(walkLandAt({ x: 0, z: 0 })).toBe(landHeightAt({ x: 0, z: 0 }));
  });
});

describe('with the big map', () => {
  beforeAll(() => useWalkWorld(compiled));

  it("walks to the compiled world's edges", () => {
    expect(walkBounds()).toEqual(compiled.bounds);
    expect(clampToWalk({ x: 5000, z: -5000 })).toEqual({ x: 2000, z: -1500 });
  });

  it("uses today's land inside the legacy area and the world's outside", () => {
    expect(walkLandAt({ x: 0, z: 0 })).toBe(landHeightAt({ x: 0, z: 0 }));
    expect(walkLandAt({ x: -657, z: 104 })).toBe(compiled.heightAt(-657, 104));
  });

  it('accepts a saved spot on open big-map ground, not one inside a wall', () => {
    // The room starts a player at their saved spot when it is a standing spot, else at the default spawn.
    const wall = worldSolids(compiled).solids.find(
      (each) => each.kind === 'building' && each.place === 'paddy',
    );
    if (!wall) throw new Error('The paddy place has no wall');
    expect(isStandingSpot({ x: -657, z: 104 })).toBe(true);
    expect(isStandingSpot({ x: wall.shape.x, z: wall.shape.z })).toBe(false);
    expect(isStandingSpot({ x: -3.8, z: 1.3 })).toBe(true);
  }, 60_000);

  it('stands people on the big map outside the legacy area', () => {
    expect(groundHeightAt({ x: -657, z: 104 })).toBe(
      compiled.heightAt(-657, 104),
    );
  });

  it('stops a walker at a new-world wall but not on open ground', () => {
    // Buildings are their walls (people walk in through doors), so test a wall's middle.
    const wall = worldSolids(compiled).solids.find(
      (each) => each.kind === 'building' && each.place === 'paddy',
    );
    const spawn = compiled.config.places.find((p) => p.id === 'paddy')?.spawn;
    if (!wall || !spawn)
      throw new Error('The paddy place has no wall or spawn');
    expect(isWalkSolid({ x: wall.shape.x, z: wall.shape.z })).toBe(true);
    expect(isWalkSolid(spawn)).toBe(false);
  }, 60_000);

  it('stops a walker in water deeper than wading', () => {
    const river = compiled.land.lines.find((line) => line.id.includes('river'));
    if (!river) throw new Error('No river line');
    const middle = Math.floor(river.x.length / 2);
    const x = river.x[middle] ?? 0;
    const z = river.z[middle] ?? 0;
    expect(isDeepWater({ x, z })).toBe(true);
    expect(isWalkSolid({ x, z })).toBe(true);
    expect(isDeepWater({ x: -657, z: 104 })).toBe(false);
  });

  it('walks over the river on the bridge deck', () => {
    // The main road's bridge runs x -446 … -392 along z 112; the river under it is over a metre deep.
    expect(compiled.land.waterAt(-420, 112)).toBeGreaterThan(WADE_DEPTH);
    expect(isDeepWater({ x: -420, z: 112 })).toBe(false);
    expect(isWalkSolid({ x: -420, z: 112 })).toBe(false);
  }, 60_000);
});
