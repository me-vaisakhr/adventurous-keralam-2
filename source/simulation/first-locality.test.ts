import { describe, expect, it } from 'vitest';
import {
  canInspectTeaShop,
  canOrderTea,
  canRequestTeaService,
  isInsideTeaShop,
  isWithinTeaShopPremises,
  groundHeightAt,
  teaServingPosition,
  canSitAtTeaShopBench,
  canSitOnFloorAt,
  canUseStoreroomDoor,
  isInsideStoreroom,
  teaShopInteractionAt,
  teaShopBenchStandPosition,
  isTeaShopSolid,
  teaShop,
  teaShopFixtureAt,
  traySurfaceAt,
  bananaBunchAt,
  BANANAS_PER_BUNCH,
} from './first-locality.js';
import {
  applyMovement,
  isStandingSpot,
  STOREROOM_DOOR_LEAF,
  type ShopState,
} from './movement.js';

/** The storeroom door's leaf standing fully open. */
const OPEN_STOREROOM: ShopState = {
  storeroomDoorOpen: true,
  doorLeaves: { [STOREROOM_DOOR_LEAF.id]: STOREROOM_DOOR_LEAF.rest },
};

it('keeps the road and ground beyond every shop wall walkable', () => {
  for (const position of [
    { x: 0, z: -0.6 },
    { x: -7.3, z: -1 },
    { x: -3, z: 1.4 },
    { x: -3, z: -4.4 },
  ]) {
    expect(isTeaShopSolid(position)).toBe(false);
  }
});

it('allows a complete road-to-counter walk through the doorway', () => {
  let position = { x: -3.8, z: 1.7 };
  for (let i = 0; i < 27; i++)
    position = applyMovement(position, { sequence: i, x: 0, z: -1 }, 1 / 30);
  expect(position.z).toBeCloseTo(0.08);
  for (let i = 0; i < 28; i++)
    position = applyMovement(
      position,
      { sequence: i + 27, x: 1, z: 0 },
      1 / 30,
    );
  expect(position.x).toBeCloseTo(-2.12);
  expect(canInspectTeaShop(position)).toBe(true);
});

it('allows the open-front approach through the central doorway', () => {
  let position = { x: -3.8, z: 1.5 };
  for (let sequence = 0; sequence < 10; sequence++)
    position = applyMovement(position, { sequence, x: 0, z: -1 }, 1 / 30);
  expect(position.z).toBeLessThan(1);
});

it('accepts inspection only from the visible tea-shop display reach', () => {
  expect(canInspectTeaShop({ x: -2.17, z: -0.35 })).toBe(true);
  expect(canInspectTeaShop({ x: 0, z: 0 })).toBe(false);
  expect(
    canInspectTeaShop({ x: teaShop.display.x, z: teaShop.display.z }),
  ).toBe(true);
});

it('distinguishes a nearby bench from the service counter', () => {
  expect(canSitAtTeaShopBench({ x: -4.22, z: -0.72 }, 'bench-left')).toBe(true);
  expect(canOrderTea({ x: -2.17, z: 0.05 })).toBe(true);
  expect(teaShopInteractionAt({ x: -4.22, z: -0.72 })).toBe('bench-left');
  expect(teaShopInteractionAt({ x: -2.17, z: 0.05 })).toBe('tea-counter');
  expect(teaShopInteractionAt({ x: 0, z: 0 })).toBeUndefined();
});

it('allows ordering at the display or while seated inside, but not from outside', () => {
  expect(canRequestTeaService({ x: -2.17, z: 0.05 })).toBe(true);
  expect(canRequestTeaService({ x: -5.84, z: -0.72 }, 'bench-left-a')).toBe(
    true,
  );
  expect(canRequestTeaService({ x: -5.84, z: -0.72 })).toBe(false);
  expect(canRequestTeaService({ x: 0, z: 0 }, 'bench-left-a')).toBe(false);
  expect(isInsideTeaShop({ x: -3.8, z: -1.4 })).toBe(true);
  expect(isInsideTeaShop({ x: -3.8, z: 1.4 })).toBe(false);
});

it('treats the grass beyond the earth floor as outside, even beside the veranda bench', () => {
  const onGrass = { x: -4.6, z: 1 };
  expect(isWithinTeaShopPremises(onGrass)).toBe(false);
  expect(canRequestTeaService(onGrass)).toBe(false);
  expect(canSitAtTeaShopBench(onGrass, 'bench-veranda')).toBe(false);
  expect(teaShopInteractionAt(onGrass)).toBeUndefined();
  expect(teaShopInteractionAt(teaShop.benches['bench-veranda'].approach)).toBe(
    'bench-veranda',
  );
});

it('places served tea on the reachable table edge instead of inside the player', () => {
  expect(
    teaServingPosition({ x: -5.84, z: -0.72 }, 'bench-left-a').z,
  ).toBeLessThan(-1.1);
  expect(
    teaServingPosition({ x: -5.84, z: -2.28 }, 'bench-rear-a').z,
  ).toBeGreaterThan(-1.85);
  expect(teaServingPosition({ x: -2.17, z: 0.05 })).toEqual({
    x: -2.17,
    z: 0.05,
  });
});

it('provides two distinct reachable seats on each visible bench', () => {
  expect(Object.keys(teaShop.benches)).toHaveLength(3);
  for (const [bench, positions] of Object.entries(teaShop.benches)) {
    const id = bench as keyof typeof teaShop.benches;
    expect(positions.seats).toHaveLength(2);
    expect(canSitAtTeaShopBench(positions.approach, id)).toBe(true);
    expect(isTeaShopSolid(positions.approach)).toBe(false);
    for (const seat of positions.seats) {
      expect(isTeaShopSolid(teaShop.seats[seat])).toBe(true);
      expect(isTeaShopSolid(teaShopBenchStandPosition(seat))).toBe(false);
    }
  }
});

it('blocks the modelled walls, benches, tables and service bay but leaves the open front free', () => {
  for (const position of [
    { x: -6.63, z: -2 },
    { x: -3.8, z: -3.55 },
    { x: -5.4, z: -0.72 },
    { x: -5.4, z: -1.5 },
    { x: -0.85, z: 0.12 },
  ])
    expect(isTeaShopSolid(position)).toBe(true);
  expect(isTeaShopSolid({ x: -3.8, z: 0.35 })).toBe(false);
});

it('lets a player walk up to all three bench ends without crossing furniture', () => {
  for (const bench of Object.keys(teaShop.benches) as Array<
    keyof typeof teaShop.benches
  >) {
    const approach = teaShop.benches[bench].approach;
    let position = { x: -3.8, z: 1.7 };
    const stepsZ = Math.round((position.z - approach.z) / 0.06);
    for (let i = 0; i < stepsZ; i++)
      position = applyMovement(position, { sequence: i, x: 0, z: -1 }, 1 / 30);
    const stepsX = Math.round((position.x - approach.x) / 0.06);
    for (let i = 0; i < stepsX; i++)
      position = applyMovement(
        position,
        { sequence: i + stepsZ, x: -1, z: 0 },
        1 / 30,
      );
    expect(canSitAtTeaShopBench(position, bench)).toBe(true);
    expect(isTeaShopSolid(position)).toBe(false);
  }
});

it('finds where a standing customer can set a tray down', () => {
  expect(traySurfaceAt({ x: -2.17, z: 0.05 })?.kind).toBe('counter');
  const table = traySurfaceAt({ x: -4.4, z: -1.5 });
  expect(table?.kind).toBe('table');
  expect(table?.x).toBeLessThan(-4.65);
  expect(table?.height).toBeCloseTo(0.79);
  expect(traySurfaceAt({ x: 2, z: 3 })).toBeUndefined();
});

it('lets a customer at either bench approach set a tray on the table', () => {
  for (const bench of ['bench-left', 'bench-rear'] as const)
    expect(traySurfaceAt(teaShop.benches[bench].approach)?.kind).toBe('table');
});

it('reaches a hanging banana bunch and lets the nearer of bunch and counter take E', () => {
  const left = teaShop.bananaBunches['banana-left'];
  expect(bananaBunchAt({ x: left.x, z: left.z + 0.2 })).toBe('banana-left');
  expect(bananaBunchAt({ x: left.x, z: left.z + 1 })).toBeUndefined();
  expect(teaShopInteractionAt({ x: left.x - 0.05, z: left.z + 0.1 })).toBe(
    'banana-left',
  );
  expect(teaShopInteractionAt(teaShop.display)).toBe('tea-counter');
  const right = teaShop.bananaBunches['banana-right'];
  expect(teaShopInteractionAt({ x: right.x, z: right.z + 0.3 })).toBe(
    'banana-right',
  );
  expect(BANANAS_PER_BUNCH).toBe(21);
});

it('stands people on the raised earth floor inside the shop and on the grass outside', () => {
  expect(groundHeightAt(teaShop.seats['bench-left-a'])).toBeCloseTo(0.07);
  expect(groundHeightAt(teaShop.display)).toBeCloseTo(0.07);
  expect(groundHeightAt({ x: -3.8, z: 1.3 })).toBe(0);
});

it('walls in the raised storeroom and keeps its doorway shut while the door is closed', () => {
  // From the lane behind the shop: back and side walls.
  expect(isTeaShopSolid({ x: -4.7, z: -5.95 })).toBe(true);
  expect(isTeaShopSolid({ x: -5.7, z: -4.8 })).toBe(true);
  expect(isTeaShopSolid({ x: -3.75, z: -4.8 })).toBe(true);
  // The door is a swinging leaf like every door: shut across the doorway
  // when the village starts, out of the way once open.
  const door = teaShop.fixtures.storeroomDoor;
  expect(isTeaShopSolid({ x: door.x, z: door.z })).toBe(false);
  expect(isStandingSpot({ x: door.x, z: door.z })).toBe(false);
  expect(isStandingSpot({ x: door.x, z: door.z }, OPEN_STOREROOM)).toBe(true);
  // Every counter fixture is inside the shop's walls.
  for (const fixture of [
    teaShop.fixtures.snackCabinet,
    teaShop.fixtures.teaBoiler,
    teaShop.fixtures.glassRack,
    ...Object.values(teaShop.fixtures.snackJars),
  ])
    expect(isInsideTeaShop(fixture)).toBe(true);
});

it('climbs the storeroom steps through the open door, one tread at a time', () => {
  const open = OPEN_STOREROOM;
  const door = teaShop.fixtures.storeroomDoor;
  let position = { x: door.x - 0.15, z: -3.1 };
  const heights: number[] = [];
  for (let step = 0; step < 120; step++) {
    position = applyMovement(
      position,
      { sequence: step, x: 0, z: -1 },
      1 / 30,
      undefined,
      open,
    );
    heights.push(groundHeightAt(position));
  }
  // Up four 15 cm treads from the shop floor to the raised floor, never down.
  expect(heights[0]).toBeCloseTo(0.07);
  expect(heights.at(-1)).toBeCloseTo(0.67);
  expect(new Set(heights.map((height) => height.toFixed(2)))).toEqual(
    new Set(['0.07', '0.22', '0.37', '0.52', '0.67']),
  );
  for (let i = 1; i < heights.length; i++)
    expect(heights[i] ?? 0).toBeGreaterThanOrEqual(
      (heights[i - 1] ?? 0) - 1e-9,
    );
  // Inside the storeroom is still the shop: no bill moves to credit.
  expect(isInsideStoreroom(position)).toBe(true);
  expect(isWithinTeaShopPremises(position)).toBe(true);
  // With the door shut the same walk stops at the doorway.
  let shut = { x: door.x - 0.15, z: -3.1 };
  for (let step = 0; step < 120; step++)
    shut = applyMovement(shut, { sequence: step, x: 0, z: -1 }, 1 / 30);
  expect(shut.z).toBeGreaterThan(-3.47);
  expect(canUseStoreroomDoor({ x: door.x, z: -3.1 })).toBe(true);
  expect(canUseStoreroomDoor(position)).toBe(false);
  expect(canUseStoreroomDoor({ x: door.x, z: -4.0 })).toBe(true);
});
it('lets people sit on the floor only where there is room around them', () => {
  // Open ground in front of the shop, and the open middle of the shop floor.
  expect(canSitOnFloorAt({ x: -3.8, z: 1.6 })).toBe(true);
  expect(canSitOnFloorAt({ x: -3.8, z: -2.0 })).toBe(true);
  // Against the counter, on a bench, or beside a post there is no room.
  expect(canSitOnFloorAt({ x: -2.17, z: -0.2 })).toBe(false);
  expect(canSitOnFloorAt(teaShop.seats['bench-left-a'])).toBe(false);
  expect(canSitOnFloorAt({ x: -3.35, z: 0.6 })).toBe(false);
  expect(canSitOnFloorAt({ x: Number.NaN, z: 0 })).toBe(false);
});

describe('which fixture E works', () => {
  it('works the board at its stand point and the door at the doorway', () => {
    expect(teaShopFixtureAt(teaShop.fixtures.switchboardStand)).toBe(
      'switchboard',
    );
    expect(teaShopFixtureAt({ x: -4.75, z: -3.2 })).toBe('storeroom-door');
    expect(teaShopFixtureAt({ x: -4.75, z: -4.0 })).toBe('storeroom-door');
  });
  it('never reaches the door from behind the rear wall', () => {
    expect(canUseStoreroomDoor({ x: -3.4, z: -3.85 })).toBe(false);
  });
});

describe('walking through the open storeroom doorway', () => {
  const open = OPEN_STOREROOM;
  const walk = (
    from: { x: number; z: number },
    direction: { x: number; z: number },
    state = open,
  ) => {
    let at = from;
    for (let tick = 0; tick < 90; tick++)
      at = applyMovement(at, { sequence: 1, ...direction }, 1 / 30, 1.4, state);
    return at;
  };
  it('guides someone walking at it off line in, instead of along the wall', () => {
    const inside = walk({ x: -5.08, z: -3.0 }, { x: -0.3, z: -0.95 });
    expect(inside.z).toBeLessThan(-3.9);
  });
  it('guides them back out the same way', () => {
    const out = walk({ x: -4.6, z: -4.4 }, { x: 0.3, z: 0.95 });
    expect(out.z).toBeGreaterThan(-3.3);
  });
  it('leaves walking along the wall and a shut door alone', () => {
    const along = walk({ x: -4.75, z: -3.0 }, { x: 1, z: 0 });
    expect(along.z).toBeCloseTo(-3.0);
    const shut = walk(
      { x: -5.08, z: -3.0 },
      { x: -0.3, z: -0.95 },
      {
        storeroomDoorOpen: false,
      },
    );
    expect(shut.z).toBeGreaterThan(-3.47);
  });
});
