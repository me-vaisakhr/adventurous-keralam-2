import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { useWalkWorld } from '../walk-world.js';
import { compileWorld } from '../world/compile.js';
import { doorwaysOf } from '../world/doors.js';
import { LIVED_IN } from './fixture.test-support.js';
import { ADULT } from './body.js';
import { groundOf, obstacleField, standHeightAt } from './field.js';
import { react } from './react.js';

const world = compileWorld(LIVED_IN);
const found = world.plots.find((p) => p.plot.id === 'e-house');
if (!found) throw new Error('fixture e-house missing');
const house = found.placed;
const floor = house.placement.y + house.layout.config.plinth;
const door = doorwaysOf(house)[0];
if (!door) throw new Error('e-house has no door');

beforeAll(() => useWalkWorld(world));
afterAll(() => useWalkWorld(undefined));

describe('obstacle field', () => {
  it('stands a body on the plinth floor inside the house, and on the land outside it', () => {
    expect(
      standHeightAt(world, house.placement.x, house.placement.z),
    ).toBeCloseTo(floor, 3);
    const x = house.plot.minX - 2;
    const z = house.plot.minZ - 2;
    expect(standHeightAt(world, x, z)).toBeCloseTo(world.heightAt(x, z), 3);
  });
  it('has the walls as obstacles too tall to climb, resting on the land', () => {
    const walls = obstacleField(world).obstacles.filter(
      (o) => o.id === 'e-house' && o.top - o.bottom > 2,
    );
    expect(walls.length).toBeGreaterThan(0);
    for (const w of walls) expect(w.bottom).toBeCloseTo(house.placement.y, 3);
  });
  it('stands the home spot on the veranda floor (no sinking)', () => {
    const home = world.spots.find((s) => s.id === 'home-e-house');
    if (!home) throw new Error('no home spot');
    expect(standHeightAt(world, home.x, home.z)).toBeCloseTo(floor, 3);
  });
  it('walks out of the front door and down the steps without a climb', () => {
    const ground = groundOf(world);
    let at = { x: door.x + door.nx * 0.3, z: door.z + door.nz * 0.3 };
    for (let i = 0; i < 40; i += 1) {
      const next = { x: at.x + door.nx * 0.1, z: at.z + door.nz * 0.1 };
      expect(react(ADULT, at, next, ground).kind).toBe('walk');
      at = next;
    }
    expect(standHeightAt(world, at.x, at.z)).toBeCloseTo(
      world.heightAt(at.x, at.z),
      3,
    );
  });
  it('climbs onto the veranda beside its steps', () => {
    const ground = groundOf(world);
    // Beside the steps, 1.5 m along the front: the plinth edge (0.45 m) is climbed.
    const edge = { x: door.x + 2.5, z: house.plot.maxZ };
    const plinth = house.solids.find((b) => b.part === 'plinth');
    if (!plinth) throw new Error('no plinth');
    const start = { x: edge.x, z: plinth.maxZ + ADULT.radius + 0.05 };
    const r = react(ADULT, start, { x: start.x, z: start.z - 0.08 }, ground);
    expect(r.kind).toBe('climb');
  });
});
