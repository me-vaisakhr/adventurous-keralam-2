import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { groundHeightAt } from '../first-locality.js';
import { useWalkWorld } from '../walk-world.js';
import { compileWorld } from '../world/compile.js';
import { LIVED_IN } from './fixture.test-support.js';
import { standHeightAt } from './field.js';

// groundHeightAt keeps today's village rules unless a world with a legacy area is set: give the fixture one, far off.
const world = compileWorld({
  ...LIVED_IN,
  places: LIVED_IN.places.map((place, i) =>
    i === 0
      ? { ...place, legacy: { minX: -355, maxX: -340, minZ: 130, maxZ: 145 } }
      : place,
  ),
});
beforeAll(() => useWalkWorld(world));
afterAll(() => useWalkWorld(undefined));

describe('groundHeightAt on the big map', () => {
  it('stands people on floors, steps and verandas', () => {
    const home = world.spots.find((s) => s.id === 'home-e-house');
    if (!home) throw new Error('no home spot');
    expect(groundHeightAt(home)).toBeCloseTo(
      standHeightAt(world, home.x, home.z),
      6,
    );
    expect(groundHeightAt(home)).toBeGreaterThan(
      world.heightAt(home.x, home.z) + 0.3,
    );
  });
  it('is the land on open ground', () => {
    expect(groundHeightAt({ x: 100, z: 60 })).toBeCloseTo(
      world.heightAt(100, 60),
      6,
    );
  });
});
