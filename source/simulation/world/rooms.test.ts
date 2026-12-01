import { describe, expect, it } from 'vitest';
import { LIVED_IN } from '../obstacle/fixture.test-support.js';
import { compileWorld } from './compile.js';
import { doorwaysOf } from './doors.js';
import { isWorldRoomSolid, worldRoomAt, worldSightLine } from './rooms.js';

const world = compileWorld(LIVED_IN);
const found = world.plots.find((p) => p.plot.id === 'e-house');
if (!found) throw new Error('fixture e-house missing');
const house = found.placed;
const door = doorwaysOf(house)[0];
if (!door) throw new Error('no door');

describe('worldRoomAt', () => {
  it('finds the building someone stands in, with its floor and walls', () => {
    const room = worldRoomAt(world, house.placement);
    expect(room?.id).toBe('e-house');
    expect(room?.floor).toBeCloseTo(
      house.placement.y + house.layout.config.plinth,
      6,
    );
    expect(room?.solids.some((b) => b.part === 'wall')).toBe(true);
    expect(room?.solids.some((b) => b.part === 'plinth')).toBe(false);
  });
  it('is nobody’s room outside: on the veranda step-out, in the yard', () => {
    expect(
      worldRoomAt(world, {
        x: door.x + door.nx * 4,
        z: door.z + door.nz * 4,
      }),
    ).toBeUndefined();
    expect(worldRoomAt(world, { x: 100, z: 60 })).toBeUndefined();
  });
  it('says where the walls are, not the open middle of the room', () => {
    const room = worldRoomAt(world, house.placement);
    if (!room) throw new Error('no room');
    const wall = room.solids.find((b) => b.part === 'wall');
    if (!wall) throw new Error('no wall');
    expect(
      isWorldRoomSolid(
        room,
        { x: (wall.minX + wall.maxX) / 2, z: (wall.minZ + wall.maxZ) / 2 },
        0.1,
      ),
    ).toBe(true);
  });
});

describe('worldSightLine', () => {
  const chest = (x: number, z: number) => ({
    x,
    y: world.heightAt(x, z) + 1.2,
    z,
  });
  it('meets the house between a player in the yard and a camera behind it', () => {
    // From 4 m out of the door, looking back through the house (away from the door) and up.
    const from = chest(door.x + door.nx * 4, door.z + door.nz * 4);
    const up = 0.5;
    const norm = Math.hypot(1, up);
    const seen = worldSightLine(
      world,
      from,
      { x: -door.nx / norm, y: up / norm, z: -door.nz / norm },
      20,
    );
    expect(seen).toBeLessThan(15);
    expect(seen).toBeGreaterThan(1);
  });
  it('is clear looking away from the house over open ground', () => {
    const from = chest(door.x + door.nx * 4, door.z + door.nz * 4);
    const norm = Math.hypot(1, 0.5);
    expect(
      worldSightLine(
        world,
        from,
        { x: door.nx / norm, y: 0.5 / norm, z: door.nz / norm },
        12,
      ),
    ).toBe(12);
  });
});
