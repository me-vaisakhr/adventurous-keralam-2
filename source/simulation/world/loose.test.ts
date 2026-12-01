import { describe, expect, it } from 'vitest';
import { compileWorld } from './compile.js';
import { LIVED_IN } from '../obstacle/fixture.test-support.js';
import { FIXTURE } from './fixture.test-support.js';
import { CLOTHESLINE } from './loose.js';
import { isWorldSolidAt } from './solids.js';

describe('loose things', () => {
  const world = compileWorld(LIVED_IN);
  const homes = world.spots.filter((s) => s.kind === 'home');

  it('places the same things for the same world', () => {
    expect(compileWorld(LIVED_IN).loose).toEqual(world.loose);
  });
  it('places a kudam, a bucket and a stool by each home, clear of solids', () => {
    expect(homes.length).toBeGreaterThan(0);
    for (const kind of ['kudam', 'bucket', 'stool'] as const)
      expect(world.loose.things.filter((t) => t.kind === kind)).toHaveLength(
        homes.length,
      );
    for (const t of world.loose.things)
      expect(isWorldSolidAt(world, t.x, t.z, 0.2, 'walker')).toBe(false);
  });
  it('puts the stool on a deep veranda and the kudam in the yard', () => {
    // The fixture's middle-class house has a veranda; the poor house has none.
    const house = world.plots.find((p) => p.plot.id === 'e-house')?.placed;
    const stool = world.loose.things.find((t) => t.id === 'e-house/stool');
    const kudam = world.loose.things.find((t) => t.id === 'e-house/kudam');
    if (!house || !stool || !kudam) throw new Error('missing things');
    const onPlinth = (x: number, z: number) =>
      house.solids.some(
        (b) =>
          b.part === 'plinth' &&
          x >= b.minX &&
          x <= b.maxX &&
          z >= b.minZ &&
          z <= b.maxZ,
      );
    expect(onPlinth(stool.x, stool.z)).toBe(true);
    expect(onPlinth(kudam.x, kudam.z)).toBe(false);
  });
  it('hangs clotheslines low enough to duck under, high enough not to block', () => {
    for (const o of world.loose.overheads.filter(
      (each) => each.kind === 'clothesline',
    )) {
      const land = world.heightAt(o.a.x, o.a.z);
      expect(o.bottom - land).toBeCloseTo(CLOTHESLINE.clothes, 1);
      expect(o.bottom - land).toBeGreaterThan(0.6 * 1.65);
    }
  });
  it('has nothing in a world without homes', () => {
    expect(compileWorld(FIXTURE).loose.things).toHaveLength(0);
  });
});
