import { describe, expect, it } from 'vitest';
import { buildings } from './movement.js';
import { KIT_BUILDINGS, kitLand } from './kit-village.js';
import { applyMovement, groundHeightAt, type Position } from './movement.js';

function site(id: string) {
  const b = KIT_BUILDINGS.find((each) => each.placement.id === id);
  if (!b) throw new Error(`no ${id}`);
  return b;
}

/** Walk along a direction in the building's own frame for some seconds at a walking pace. */
function walk(
  b: ReturnType<typeof site>,
  from: Position,
  local: { x: number; z: number },
  seconds: number,
): Position {
  const way = buildings.turnDirection(b.placement, local);
  let at = from;
  for (let t = 0; t < seconds * 30; t++)
    at = applyMovement(at, { sequence: 1, x: way.x, z: way.z }, 1 / 30, 1.4);
  return at;
}

describe('kit stairs and upper floors', () => {
  it('climbs the upper house’s outside stair, steps onto the landing and in through the side door upstairs', () => {
    const b = site('house-south-east');
    const flight = b.layout.flights.find((f) => f.id === 'stair');
    if (!flight) throw new Error('no stair');
    const foot = buildings.toVillage(b.placement, {
      x: flight.start.x,
      z: flight.start.z - flight.direction.z * 0.4,
    });
    const land = kitLand(b);
    const start: Position = { ...foot };
    const top = walk(b, start, flight.direction, 6);
    expect(top.level).toBe(1);
    expect(groundHeightAt(top)).toBeCloseTo(land + flight.top, 2);
    // Halfway up, the height is between the ground and the landing.
    const half = walk(b, start, flight.direction, (flight.run / 2 + 0.4) / 1.4);
    expect(groundHeightAt(half)).toBeGreaterThan(land + 0.5);
    expect(groundHeightAt(half)).toBeLessThan(land + flight.top);
    // Along the landing to the side door's middle, then into the upper room (+x in the house's frame).
    const door = b.layout.openings.find(
      (o) => o.face === 'left' && o.storey === 1,
    );
    if (!door) throw new Error('no upper side door');
    const doorZ = (door.hole.minZ + door.hole.maxZ) / 2;
    const onLanding = buildings.toBuilding(b.placement, top);
    const lined = walk(
      b,
      top,
      { x: 0, z: Math.sign(doorZ - onLanding.z) || 1 },
      Math.abs(doorZ - onLanding.z) / 1.4,
    );
    expect(lined.level).toBe(1);
    const inside = walk(b, lined, { x: 1, z: 0 }, 2);
    const local = buildings.toBuilding(b.placement, inside);
    expect(inside.level).toBe(1);
    expect(local.x).toBeGreaterThan(-b.layout.half.x + 0.3);
    expect(groundHeightAt(inside)).toBeCloseTo(land + flight.top, 2);
  });

  it('comes back down the upper house’s outside stair and walks off its foot onto the ground', () => {
    const b = site('house-south-east');
    const flight = b.layout.flights.find((f) => f.id === 'stair');
    if (!flight) throw new Error('no stair');
    const foot = buildings.toVillage(b.placement, {
      x: flight.start.x,
      z: flight.start.z - flight.direction.z * 0.4,
    });
    const top = walk(b, { ...foot }, flight.direction, 6);
    expect(top.level).toBe(1);
    const down = { x: -flight.direction.x, z: -flight.direction.z };
    // Down the flight and on past its foot, 1.5 m out over the ground.
    const off = walk(b, top, down, (flight.run + 1.9) / 1.4);
    expect(off.level ?? 0).toBe(0);
    const local = buildings.toBuilding(b.placement, off);
    const along =
      (local.x - flight.start.x) * flight.direction.x +
      (local.z - flight.start.z) * flight.direction.z;
    expect(along).toBeLessThan(-1);
    expect(groundHeightAt(off)).toBeCloseTo(kitLand(b), 2);
  });

  it('cannot step onto the stair from its side, only at its foot', () => {
    const b = site('house-south-east');
    const flight = b.layout.flights.find((f) => f.id === 'stair');
    if (!flight) throw new Error('no stair');
    // Beside the flight's middle, walking across toward it: the stair's side wall stops them.
    const beside = buildings.toVillage(b.placement, {
      x: flight.start.x - 1.4,
      z: flight.start.z + flight.direction.z * (flight.run / 2),
    });
    const after = walk(b, { ...beside }, { x: 1, z: 0 }, 2);
    expect(after.level ?? 0).toBe(0);
    expect(groundHeightAt(after)).toBeLessThan(kitLand(b) + 0.2);
  });

  it('climbs the cinema’s inside stair to the projection booth and walks in through its door', () => {
    const b = site('cinema');
    const flight = b.layout.flights.find((f) => f.id === 'booth-stair');
    if (!flight) throw new Error('no booth stair');
    const foot = buildings.toVillage(b.placement, {
      x: flight.start.x,
      z: flight.start.z - flight.direction.z * 0.4,
    });
    const booth = walk(b, { ...foot }, flight.direction, 7);
    const local = buildings.toBuilding(b.placement, booth);
    const floor = b.layout.boxes.find((box) => box.name === 'booth-floor');
    expect(booth.level).toBe(1);
    expect(local.z).toBeGreaterThan(floor?.minZ ?? Infinity);
    expect(groundHeightAt(booth)).toBeCloseTo(
      kitLand(b) + (floor?.maxY ?? 0),
      2,
    );
  });
});

describe('kit doors upstairs', () => {
  it('works an upstairs door from upstairs only, and its leaf blocks only people up there', async () => {
    const { DOORS, doorReach, leafBlocksStep, DOOR_LEAVES } =
      await import('./doors.js');
    const upstairs = DOORS.filter(
      (door) => door.place === 'house-south-east' && door.level === 1,
    );
    expect(upstairs.length).toBeGreaterThanOrEqual(2);
    const booth = DOORS.find(
      (door) => door.place === 'cinema' && door.level === 1,
    );
    expect(booth).toBeDefined();
    const door = upstairs[0];
    if (!door) throw new Error('no upstairs door');
    // Beside the doorway, on its own storey: in reach. The same spot on the ground floor: not.
    expect(
      doorReach({ x: door.x, z: door.z, level: 1 }, door.id, undefined),
    ).toBeDefined();
    expect(
      doorReach({ x: door.x, z: door.z, level: 0 }, door.id, undefined),
    ).toBeUndefined();
    // Shut, its leaf stops someone walking through the doorway upstairs, but not anyone on the floor below.
    const leaf = DOOR_LEAVES.find((each) => each.door === door.id);
    if (!leaf) throw new Error('no leaf');
    const shut = { [leaf.id]: 0 };
    const mid = {
      x: leaf.hinge.x + leaf.shut.x * leaf.width * 0.5,
      z: leaf.hinge.z + leaf.shut.z * leaf.width * 0.5,
    };
    const normal = { x: -leaf.shut.z, z: leaf.shut.x };
    const from = { x: mid.x + normal.x * 0.6, z: mid.z + normal.z * 0.6 };
    const to = { x: mid.x + normal.x * 0.2, z: mid.z + normal.z * 0.2 };
    expect(
      leafBlocksStep({ ...from, level: 1 }, { ...to, level: 1 }, shut, 0.25),
    ).toBe(true);
    expect(
      leafBlocksStep({ ...from, level: 0 }, { ...to, level: 0 }, shut, 0.25),
    ).toBe(false);
  });
});
