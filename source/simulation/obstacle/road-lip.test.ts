import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyMovement, type Position } from '../movement.js';
import { useWalkWorld } from '../walk-world.js';
import { compileWorld, type CompiledWorld } from '../world/compile.js';
import { WORLD } from '../world/world.js';
import { buildWalkGrid } from '../world/walk-grid.js';

describe('small lips are stepped over, not taken for cliffs', () => {
  let world: CompiledWorld;
  beforeAll(() => {
    world = compileWorld(WORLD);
    useWalkWorld(world);
  }, 300_000);
  afterAll(() => useWalkWorld(undefined));

  /** Walks along (dx, dz) at 1.4 m/s for `seconds`; where they end. */
  const walk = (from: Position, dx: number, dz: number, seconds: number) => {
    let at = from;
    for (let t = 0; t < seconds * 30; t++)
      at = applyMovement(at, { sequence: 1, x: dx, z: dz }, 1 / 30, 1.4);
    return at;
  };

  it('steps up from the verge onto the main road at the junction south of today’s village (a 4 cm edge)', () => {
    // The spot the player was stuck at (2026-11-14): the road surface stands about 4 cm over the verge.
    const from = { x: 26.88, z: 114.77 };
    expect(
      world.heightAt(26.88, 114.52) - world.heightAt(26.88, 114.77),
    ).toBeGreaterThan(0.03);
    const end = walk(from, 0, -1, 2);
    expect(end.z).toBeLessThan(113);
  });

  it('steps over a paddy bund (a knee-high earth ridge), both ways', () => {
    // Found by the stuck audit: a bund rising about 0.45 m from the paddy, steep at its sides.
    const up = walk({ x: -852.5, z: 282.5 }, 0, 1, 3);
    expect(up.z).toBeGreaterThan(284.5);
    const down = walk({ x: -917.5, z: 441.5 }, -1, 0, 2);
    expect(down.x).toBeLessThan(-918.7);
  });

  it('still refuses a laterite face nearly 2 m tall in today’s village', () => {
    const end = walk({ x: -44.5, z: -96.5 }, 0, -1, 2);
    expect(end.z).toBeGreaterThan(-97.2);
  });

  it('gives villagers no path through a thin wall (the Puthenkavala substation’s)', () => {
    const grid = buildWalkGrid(world);
    // Two cell middles either side of the wall: before, neither was within a walker's radius of it, so both were open.
    expect(grid.blockedAt(155.5, 79.5) || grid.blockedAt(154.5, 79.5)).toBe(
      true,
    );
  }, 60_000);

  it('still refuses a real cut face', () => {
    // Somewhere the land itself is steeper than walkable over half a metre, walking straight up it.
    let found: { x: number; z: number; dx: number; dz: number } | undefined;
    for (let x = -1500; x < 1500 && !found; x += 7)
      for (let z = -1100; z < 1100 && !found; z += 7)
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const rise =
            world.heightAt(x + dx * 0.5, z + dz * 0.5) - world.heightAt(x, z);
          const further =
            world.heightAt(x + dx * 1.5, z + dz * 1.5) - world.heightAt(x, z);
          if (rise / 0.5 > 1.2 && further / 1.5 > 1.2) {
            found = { x, z, dx, dz };
            break;
          }
        }
    if (!found) throw new Error('the big map has no cut face to test');
    const end = walk({ x: found.x, z: found.z }, found.dx, found.dz, 1);
    expect(Math.hypot(end.x - found.x, end.z - found.z)).toBeLessThan(0.6);
  });
});
