import { describe, expect, it } from 'vitest';
import {
  canReachHouseBoard,
  freeSeatNear,
  HOUSE_BOARDS,
  HOUSE_CUPBOARDS,
  HOUSE_SEATS,
  houseFixtureAt,
  isInOpenCupboardSweep,
  seatsOfFixture,
} from './house-fixtures.js';
import {
  HOUSE_DOOR_LEAVES,
  HOUSE_DOORS,
  isInDoorLeaf,
  leafBlocksStep,
  leafDirection,
  leafHandle,
  leavesOfDoor,
} from './doors.js';
import { HOUSE_PLACEMENTS, housePorch } from './house-placement.js';
import {
  applyMovement,
  isStandingSpot,
  STANDING_RADIUS,
  type Position,
} from './movement.js';

/** Spots around a point, on rings out to a reach, on one storey. */
function around(at: { x: number; z: number }, level: number): Position[] {
  const spots: Position[] = [];
  for (const radius of [0.45, 0.55, 0.65, 0.72, 0.8, 0.9])
    for (let step = 0; step < 24; step++) {
      const angle = (step / 24) * Math.PI * 2;
      const spot = {
        x: at.x + Math.cos(angle) * radius,
        z: at.z + Math.sin(angle) * radius,
      };
      spots.push(level ? { ...spot, level } : spot);
    }
  return spots;
}

describe('house fixtures', () => {
  it('furnishes each veranda with its own porch, picked per house', () => {
    expect(HOUSE_PLACEMENTS.map(housePorch)).toEqual(['thinna', 'bench']);
    for (const placement of HOUSE_PLACEMENTS) {
      const kinds = new Set(
        HOUSE_SEATS.filter((seat) => seat.house === placement.id).map(
          (seat) => seat.kind,
        ),
      );
      expect(kinds.has('thinna')).toBe(housePorch(placement) === 'thinna');
    }
    expect(new Set(HOUSE_SEATS.map((seat) => seat.id)).size).toBe(
      HOUSE_SEATS.length,
    );
  });

  it('offers chairs, benches, beds and the oonjal, a place for each sitter', () => {
    const kinds = new Set(HOUSE_SEATS.map((seat) => seat.kind));
    for (const kind of ['chair', 'bench', 'thinna', 'swing', 'bed'] as const)
      expect(kinds.has(kind)).toBe(true);
    // A thinna seats several people side by side, between its pillars.
    const thinna = HOUSE_SEATS.find((seat) => seat.kind === 'thinna');
    expect(
      thinna && seatsOfFixture(thinna.fixture).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it('lets someone standing nearby reach every seat', () => {
    const fixtures = new Map(HOUSE_SEATS.map((seat) => [seat.fixture, seat]));
    for (const [fixture, seat] of fixtures) {
      const places = seatsOfFixture(fixture);
      const reached = places.some((place) =>
        around(place, place.level).some(
          (spot) =>
            isStandingSpot(spot) &&
            freeSeatNear(fixture, spot, () => true) !== undefined,
        ),
      );
      expect(reached, `${fixture} (${seat.kind})`).toBe(true);
    }
  });

  it('picks the nearest free place and skips taken ones', () => {
    const thinna = HOUSE_SEATS.find((seat) => seat.kind === 'thinna');
    if (!thinna) throw new Error('A house needs an ummarathinna');
    const [first, second] = seatsOfFixture(thinna.fixture);
    if (!first || !second) throw new Error('A thinna seats several people');
    // In front of the first place, a little toward the second.
    const front = {
      x: first.x + (second.x - first.x) * 0.3 + Math.sin(first.heading) * 0.5,
      z: first.z + (second.z - first.z) * 0.3 + Math.cos(first.heading) * 0.5,
    };
    expect(freeSeatNear(thinna.fixture, front, () => true)?.id).toBe(first.id);
    expect(
      freeSeatNear(thinna.fixture, front, (seat) => seat.id !== first.id)?.id,
    ).toBe(second.id);
    expect(houseFixtureAt(front)?.kind).toBe('seat');
    // With every place taken, nobody else can sit there.
    expect(freeSeatNear(thinna.fixture, front, () => false)).toBeUndefined();
  });

  it('blocks a shut doorway and lets people through an open one', () => {
    const front = HOUSE_DOORS.find(
      (door) => door.place === 'house-south-west' && door.kind === 'front-door',
    );
    if (!front) throw new Error('The middle house needs a front door');
    expect(front.leaves).toHaveLength(2);
    const shut = Object.fromEntries(
      leavesOfDoor(front.id).map((leaf) => [leaf.id, 0]),
    );
    // The house faces north: walk south from the veranda through the doorway.
    const outside = { x: front.x, z: front.z - 0.6 };
    const walk = (leaves: Record<string, number>) => {
      let at: Position = outside;
      for (let tick = 0; tick < 45; tick++)
        at = applyMovement(at, { sequence: 1, x: 0, z: 1 }, 1 / 30, 1.4, {
          storeroomDoorOpen: false,
          doorLeaves: leaves,
        });
      return at;
    };
    expect(walk({}).z).toBeGreaterThan(front.bounds.maxZ);
    expect(walk(shut).z).toBeLessThan(front.bounds.minZ);
  });

  it('opens every door leaf fully, clear of walls and furniture', () => {
    for (const leaf of HOUSE_DOOR_LEAVES) expect(leaf.rest, leaf.id).toBe(1);
  });

  it('never pins anyone against a door leaf: a step away is always allowed', () => {
    const [leaf] = HOUSE_DOOR_LEAVES;
    if (!leaf) throw new Error('A house needs a door');
    const middle = leafHandle(leaf, 0.5);
    const across = leafDirection(leaf, 0.5);
    const normal = { x: -across.z, z: across.x };
    const touching = {
      x: middle.x + normal.x * STANDING_RADIUS,
      z: middle.z + normal.z * STANDING_RADIUS,
    };
    const shares = { [leaf.id]: 0.5 };
    expect(isInDoorLeaf(touching, shares, STANDING_RADIUS)).toBe(true);
    const step = (by: number) => ({
      x: touching.x + normal.x * by,
      z: touching.z + normal.z * by,
    });
    expect(leafBlocksStep(touching, step(0.05), shares, STANDING_RADIUS)).toBe(
      false,
    );
    expect(leafBlocksStep(touching, step(-0.05), shares, STANDING_RADIUS)).toBe(
      true,
    );
  });

  it('puts every switchboard and alamara within reach of a standing spot', () => {
    // Every room has its own board, upstairs too.
    for (const placement of HOUSE_PLACEMENTS)
      expect(
        HOUSE_BOARDS.filter((board) => board.house === placement.id).map(
          (board) => board.room,
        ),
      ).toEqual(
        placement.asset === 'kerala-house-middle'
          ? ['bedroom-a', 'bedroom-b', 'hall', 'kitchen']
          : ['dining', 'hall', 'kitchen', 'upper-room'],
      );
    for (const board of HOUSE_BOARDS) {
      const stand = board.level
        ? { ...board.stand, level: board.level }
        : board.stand;
      expect(isStandingSpot(stand), board.id).toBe(true);
      expect(canReachHouseBoard(stand, board.id)).toBe(true);
    }
    for (const cupboard of HOUSE_CUPBOARDS)
      expect(
        around(cupboard, cupboard.level).some(
          (spot) =>
            isStandingSpot(spot) && houseFixtureAt(spot)?.kind === 'cupboard',
        ),
        cupboard.id,
      ).toBe(true);
  });

  it('draws a chair back from its table for the sitter, and leaves free chairs be', () => {
    const chairs = HOUSE_SEATS.filter((seat) => seat.kind === 'chair');
    const drawn = (seat: (typeof chairs)[number]) =>
      Math.hypot(seat.drawnBack.x, seat.drawnBack.z);
    // The dining chairs are pushed in under their tables.
    const dining = chairs.filter((seat) => seat.fixture.includes('dining'));
    expect(dining.length).toBeGreaterThanOrEqual(2);
    for (const seat of dining) {
      expect(drawn(seat), seat.id).toBeGreaterThan(0.05);
      expect(drawn(seat), seat.id).toBeLessThanOrEqual(0.35);
      // Back, away from the way the sitter faces.
      expect(
        seat.drawnBack.x * Math.sin(seat.heading) +
          seat.drawnBack.z * Math.cos(seat.heading),
      ).toBeLessThan(0);
    }
    for (const seat of HOUSE_SEATS.filter((seat) => seat.kind !== 'chair'))
      expect(drawn(seat)).toBe(0);
  });

  it("keeps people off the floor an open alamara's doors stand on", () => {
    const cupboard = HOUSE_CUPBOARDS[0];
    if (!cupboard) throw new Error('A house needs an alamara');
    const level = cupboard.level ? { level: cupboard.level } : {};
    const middle = {
      x: (cupboard.sweep.minX + cupboard.sweep.maxX) / 2,
      z: (cupboard.sweep.minZ + cupboard.sweep.maxZ) / 2,
    };
    // Two metres out from the doors, walking straight at them.
    const out = {
      x: cupboard.x + (middle.x - cupboard.x) * 6,
      z: cupboard.z + (middle.z - cupboard.z) * 6,
      ...level,
    };
    const toward = Math.hypot(cupboard.x - out.x, cupboard.z - out.z);
    const walk = (open: readonly string[]) => {
      let at: Position = out;
      for (let tick = 0; tick < 60; tick++)
        at = applyMovement(
          at,
          {
            sequence: 1,
            x: (cupboard.x - out.x) / toward,
            z: (cupboard.z - out.z) / toward,
          },
          1 / 30,
          1.4,
          { storeroomDoorOpen: false, openCupboards: open },
        );
      return at;
    };
    expect(
      isInOpenCupboardSweep(walk([]), [cupboard.id], STANDING_RADIUS),
    ).toBe(true);
    expect(
      isInOpenCupboardSweep(
        walk([cupboard.id]),
        [cupboard.id],
        STANDING_RADIUS,
      ),
    ).toBe(false);
  });
});
