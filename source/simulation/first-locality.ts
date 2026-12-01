import { villageGroundHeightAt } from './village.js';
import { landHeightAt } from './land.js';
import { houseLevelHeightAt } from './house-placement.js';
import type { Position } from './movement.js';
import { kitLevelHeightAt } from './kit-village.js';
import { inLegacy, walkLandAt, walkWorld } from './walk-world.js';
import { standHeightAt } from './obstacle/field.js';

interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const benchBounds = {
  'bench-left': { minX: -6.28, maxX: -4.52, minZ: -0.88, maxZ: -0.56 },
  'bench-rear': { minX: -6.28, maxX: -4.52, minZ: -2.44, maxZ: -2.12 },
  'bench-veranda': { minX: -6.38, maxX: -4.72, minZ: 0.34, maxZ: 0.66 },
} satisfies Record<string, Bounds>;

/** Bananas per hanging bunch: three rows of seven. */
export const BANANAS_PER_BUNCH = 21;
/** How far (ground distance) a customer reaches up to pluck a hanging banana. */
const PLUCK_REACH = 0.6;
/** How far from a bench's open end a customer can sit down. */
const BENCH_REACH = 0.54;

/** Metre coordinates traced from the Blender shop and visible village props. */
export const teaShop = {
  display: { x: -2.17, z: 0.05 },
  inspectRadius: 0.68,
  counter: { minX: -3.13, maxX: -1.21, minZ: -1.03, maxZ: -0.38 },
  /** Glass snack cabinet on the counter's left end, reached from the staff side. */
  snackCabinet: {
    staffStand: { x: -2.8, z: -1.35 },
    shelf: { x: -2.8, z: -0.73 },
  },
  /**
   * The charcoal tea boiler on the counter. Tea is drawn from its tap on the
   * staff side and pulled right there, facing the customers.
   */
  teaBoiler: { staffStand: { x: -1.76, z: -1.4 } },
  /** The raised storeroom, worked from the middle of its floor. */
  storeroom: {
    stand: { x: -4.75, z: -5.2 },
    /** Where someone stands to work the door: on the shop floor, and on the second tread. */
    doorFront: {
      shop: { x: -4.75, z: -3.05 },
      store: { x: -4.75, z: -3.95 },
    },
  },
  /** Customer table between the left and rear benches. */
  customerTable: {
    minX: -6.15,
    maxX: -4.65,
    minZ: -1.83,
    maxZ: -1.17,
    height: 0.79,
  },
  /** Counter space between the snack cabinet and the tea urn where customers leave trays. */
  trayReturn: {
    x: -2.25,
    z: -0.74,
    height: 0.97,
    staffStand: { x: -2.25, z: -1.35 },
  },
  /**
   * Two hanging banana bunches at the shop front (cord top 2.42 m, fruit
   * 1.48–2.05 m), and the spare bunch (vazha kula) on a storeroom rafter hook
   * above the rice sack. All three are the shop's banana stock.
   */
  bananaBunches: {
    'banana-left': { x: -2.55, z: 0.05, top: 2.05, bottom: 1.48 },
    'banana-right': { x: -1.39, z: 0.05, top: 2.05, bottom: 1.48 },
    'banana-store': { x: -5.2, z: -5.5, top: 2.55, bottom: 1.98 },
  },
  benches: {
    'bench-left': {
      approach: { x: -4.22, z: -0.72 },
      seats: ['bench-left-b', 'bench-left-a'],
      bounds: benchBounds['bench-left'],
      height: 0.46,
    },
    'bench-rear': {
      approach: { x: -4.22, z: -2.28 },
      seats: ['bench-rear-b', 'bench-rear-a'],
      bounds: benchBounds['bench-rear'],
      height: 0.46,
    },
    'bench-veranda': {
      approach: { x: -4.42, z: 0.5 },
      seats: ['bench-veranda-b', 'bench-veranda-a'],
      bounds: benchBounds['bench-veranda'],
      height: 0.46,
    },
  },
  seats: {
    'bench-left-a': { x: -5.84, z: -0.72 },
    'bench-left-b': { x: -4.96, z: -0.72 },
    'bench-rear-a': { x: -5.84, z: -2.28 },
    'bench-rear-b': { x: -4.96, z: -2.28 },
    'bench-veranda-a': { x: -5.95, z: 0.5 },
    'bench-veranda-b': { x: -5.15, z: 0.5 },
  },
  /**
   * M4-A1 fixtures at their mounting points (y is the mount height). Every
   * prop's front faces +z, into the shop; the storeroom door opens away (−z).
   */
  fixtures: {
    /** Turned to face the storeroom, so the door swings out into the shop. */
    storeroomDoor: { x: -4.75, y: 0.07, z: -3.55, facing: Math.PI },
    switchboard: { x: -3.58, y: 1.4, z: -3.47 },
    /** Where someone stands to reach the switchboard, inside the shop. */
    switchboardStand: { x: -3.58, z: -3.12 },
    bulb: { x: -2.17, y: 2.865, z: -0.7 },
    ceilingFan: { x: -5.4, y: 3.01, z: -1.5 },
    snackCabinet: { x: -2.81, y: 0.958, z: -0.7 },
    teaBoiler: { x: -1.76, y: 0.958, z: -0.72 },
    glassRack: { x: -2.27, y: 0.958, z: -0.88 },
    snackJars: {
      pazhampori: { x: -1.35, y: 0.958, z: -0.5 },
      parippuvada: { x: -1.35, y: 0.958, z: -0.88 },
    },
    riceSack: { x: -5.3, y: 0.67, z: -5.4 },
    onionBasket: { x: -4.2, y: 0.67, z: -5.3 },
  },
  obstacles: [
    // Limewash rear wall either side of the storeroom doorway, and the side walls.
    { minX: -6.7, maxX: -5.19, minZ: -3.63, maxZ: -3.47 },
    { minX: -4.31, maxX: -0.9, minZ: -3.63, maxZ: -3.47 },
    // The raised storeroom: back and side walls, and the plinth beside its steps.
    { minX: -5.75, maxX: -3.7, minZ: -5.96, maxZ: -5.84 },
    { minX: -5.75, maxX: -5.63, minZ: -5.96, maxZ: -3.63 },
    { minX: -3.82, maxX: -3.7, minZ: -5.96, maxZ: -3.63 },
    { minX: -5.63, maxX: -5.19, minZ: -4.63, maxZ: -3.63 },
    { minX: -4.31, maxX: -3.82, minZ: -4.63, maxZ: -3.63 },
    { minX: -6.71, maxX: -6.55, minZ: -3.5, maxZ: -0.8 },
    { minX: -1.05, maxX: -0.89, minZ: -3.5, maxZ: -0.8 },
    // Counter, customer table, preparation table and cooking hearth.
    { minX: -3.13, maxX: -1.21, minZ: -1.03, maxZ: -0.38 },
    { minX: -6.15, maxX: -4.65, minZ: -1.83, maxZ: -1.17 },
    { minX: -3.13, maxX: -1.23, minZ: -3.31, maxZ: -2.69 },
    { minX: -6.43, maxX: -5.37, minZ: -3.41, maxZ: -2.71 },
    // Three wooden benches.
    benchBounds['bench-left'],
    benchBounds['bench-rear'],
    benchBounds['bench-veranda'],
  ] satisfies Bounds[],
  roundObstacles: [
    { x: -6.63, z: 0.35, radius: 0.09 },
    { x: -3.35, z: 0.35, radius: 0.09 },
    { x: -0.97, z: 0.35, radius: 0.09 },
    // The storeroom's rice sack and onion basket.
    { x: -5.3, z: -5.4, radius: 0.24 },
    { x: -4.2, z: -5.3, radius: 0.22 },
    // Water pot, wash basin and milk can beside the open service bay.
    { x: -0.85, z: 0.12, radius: 0.29 },
    { x: -0.6, z: 0.6, radius: 0.31 },
    { x: -0.82, z: -0.54, radius: 0.15 },
  ],
} as const;

export type TeaShopBench = keyof typeof teaShop.benches;
export type TeaShopSeat = keyof typeof teaShop.seats;
export type BananaBunchId = keyof typeof teaShop.bananaBunches;
export function isBananaBunch(target: string): target is BananaBunchId {
  return Object.hasOwn(teaShop.bananaBunches, target);
}
/** The spare bunch in the storeroom; the shopkeeper moves it to a bare front hook. */
export const STORE_BUNCH: BananaBunchId = 'banana-store';
export type TeaShopInteraction = TeaShopBench | 'tea-counter' | BananaBunchId;

export function canInspectTeaShop(position: Position): boolean {
  return canOrderTea(position);
}

/** Slot layout on a serving tray, in tray space (metres): teas behind, snacks in front. */
export function trayItemOffset(
  index: number,
  snack: boolean,
): { x: number; y: number; z: number } {
  return { x: -0.17 + (index % 4) * 0.11, y: 0.015, z: snack ? 0.11 : -0.09 };
}

export interface TraySurface {
  /**
   * The counter return space (the shop clears it), the customer table, or
   * the floor (only for a glass set down on its own).
   */
  kind: 'counter' | 'table' | 'floor';
  x: number;
  z: number;
  height: number;
  /** No tray here: a glass set straight down on the surface. */
  bare?: boolean;
}

/**
 * How far a standing customer reaches to set a tray on the table; covers the
 * bench approach spots, which are about 0.62 m from the table corners.
 */
const TABLE_REACH = 0.8;
/** A tray keeps this far (x, z) inside the table edges. */
const TRAY_INSET = { x: 0.3, z: 0.22 } as const;
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

/**
 * Where a standing customer can set down a carried tray: the counter's return
 * space from where they order, or the customer table right beside them.
 */
export function traySurfaceAt(position: Position): TraySurface | undefined {
  if (canOrderTea(position)) {
    const { x, z, height } = teaShop.trayReturn;
    return { kind: 'counter', x, z, height };
  }
  const table = teaShop.customerTable;
  const edgeX = clamp(position.x, table.minX, table.maxX);
  const edgeZ = clamp(position.z, table.minZ, table.maxZ);
  if (Math.hypot(position.x - edgeX, position.z - edgeZ) > TABLE_REACH)
    return undefined;
  return {
    kind: 'table',
    x: clamp(position.x, table.minX + TRAY_INSET.x, table.maxX - TRAY_INSET.x),
    z: clamp(position.z, table.minZ + TRAY_INSET.z, table.maxZ - TRAY_INSET.z),
    height: table.height,
  };
}

export function canOrderTea(position: Position): boolean {
  return (
    Math.hypot(
      position.x - teaShop.display.x,
      position.z - teaShop.display.z,
    ) <= teaShop.inspectRadius
  );
}

/** Between the side walls and back wall, behind the front posts. */
const shopInterior: Bounds = {
  minX: -6.55,
  maxX: -1.05,
  minZ: -3.47,
  maxZ: 0.35,
};
/** The interior plus the veranda, out to the front edge of the earth floor. */
const shopPremises: Bounds = { ...shopInterior, maxZ: 0.85 };

function isWithin(position: Position, bounds: Bounds): boolean {
  return (
    position.x > bounds.minX &&
    position.x < bounds.maxX &&
    position.z > bounds.minZ &&
    position.z < bounds.maxZ
  );
}

export function isInsideTeaShop(position: Position): boolean {
  return isWithin(position, shopInterior);
}

/** On the shop's floor (inside, on the veranda or in the storeroom); the grass beyond is outside. */
export function isWithinTeaShopPremises(position: Position): boolean {
  return isWithin(position, shopPremises) || isInsideStoreroom(position);
}

/** The packed-earth floor slab: its top stands this far above the grass. */
const shopFloor: Bounds & { height: number } = {
  minX: -6.9,
  maxX: -0.7,
  minZ: -3.85,
  maxZ: 0.85,
  height: 0.07,
};

/** Height of the ground people stand on here: grass, shop floor, a storeroom tread or its raised floor. */
export function groundHeightAt(position: Position): number {
  // Out on the big map: its land, or the floor, step or ledge stood on there.
  if (!inLegacy(position)) {
    const compiled = walkWorld();
    return compiled
      ? standHeightAt(compiled, position.x, position.z)
      : walkLandAt(position);
  }
  // A house, its stairs and the chayakada stand on level land (a terrace,
  // the kavala): their own heights sit on top of it.
  const land = landHeightAt(position);
  const house = houseLevelHeightAt(position);
  if (house !== undefined) return land + house;
  const kit = kitLevelHeightAt(position);
  if (kit !== undefined) return land + kit;
  if (isInsideStoreroom(position)) {
    const { firstZ, tread, rise, count } = STOREROOM_STEPS;
    const climbed = Math.floor((firstZ - position.z) / tread) + 1;
    return (
      land + SHOP_FLOOR_HEIGHT + rise * Math.min(count, Math.max(1, climbed))
    );
  }
  return isWithin(position, shopFloor)
    ? land + shopFloor.height
    : villageGroundHeightAt(position);
}

export function canRequestTeaService(
  position: Position,
  seatedAt?: TeaShopSeat,
): boolean {
  return (
    isWithinTeaShopPremises(position) &&
    (seatedAt !== undefined || !isTeaShopSolid(position))
  );
}

export function teaServingPosition(
  position: Position,
  seatedAt?: TeaShopSeat,
): Position {
  if (seatedAt?.startsWith('bench-left')) return { x: position.x, z: -1.25 };
  if (seatedAt?.startsWith('bench-rear')) return { x: position.x, z: -1.75 };
  if (seatedAt?.startsWith('bench-veranda'))
    return { x: position.x, z: position.z };
  return { ...position };
}

export function canSitAtTeaShopBench(
  position: Position,
  bench: TeaShopBench,
): boolean {
  const approach = teaShop.benches[bench].approach;
  return (
    isWithinTeaShopPremises(position) &&
    Math.hypot(position.x - approach.x, position.z - approach.z) <= BENCH_REACH
  );
}

export function teaShopBenchPosition(seat: TeaShopSeat): Position {
  return { ...teaShop.seats[seat] };
}

export function teaShopBenchStandPosition(seat: TeaShopSeat): Position {
  const bench = seat.slice(0, -2) as TeaShopBench;
  return { ...teaShop.benches[bench].approach };
}

/** The storeroom doorway in the rear wall (closed by the door). */
export const STOREROOM_DOORWAY: Bounds = {
  minX: -5.19,
  maxX: -4.31,
  minZ: -3.63,
  maxZ: -3.47,
};
/** Inside the raised storeroom, steps included. */
const STOREROOM: Bounds = {
  minX: -5.63,
  maxX: -3.82,
  minZ: -5.84,
  maxZ: -3.63,
};
/**
 * Four 15 cm treads, 25 cm deep, climb from the doorway to the raised floor
 * 0.6 m above the shop floor.
 */
export const STOREROOM_STEPS = {
  firstZ: -3.63,
  tread: 0.25,
  rise: 0.15,
  count: 4,
} as const;
const SHOP_FLOOR_HEIGHT = 0.07;

/** State that changes the walkable world: the doors, and open alamaras. */
export interface ShopState {
  /** The storeroom door was last worked open (its leaf may still be swinging). */
  storeroomDoorOpen: boolean;
  /** Doors (`place:opening`) last worked shut; the others were last opened. */
  closedDoors?: readonly string[];
  /** Where each door leaf stands, as a share of its turn open (see `leafShare`). */
  doorLeaves?: Readonly<Record<string, number>>;
  /** Alamaras standing open: their doors take up the floor in front of them. */
  openCupboards?: readonly string[];
  /** Kit shopfronts: how many planks are out (stacked inside) of each (see kit-village.ts). */
  planksOut?: Readonly<Record<string, number>>;
}
export const CLOSED_SHOP: ShopState = { storeroomDoorOpen: false };

export function isInsideStoreroom(position: Position): boolean {
  return isWithin(position, STOREROOM);
}

/** On the threshold between the shop and the storeroom, in the rear wall's thickness. */
export function isInStoreroomDoorway(position: Position): boolean {
  return isWithin(position, STOREROOM_DOORWAY);
}

/** How far (ground distance) from the doorway's centre the door can be reached. */
const DOOR_REACH = 0.85;

/** Ground distance from the storeroom doorway's middle. */
function storeroomDoorDistance(position: Position): number {
  const door = teaShop.fixtures.storeroomDoor;
  return Math.hypot(position.x - door.x, position.z - door.z);
}

/**
 * Within reach of the storeroom doorway, from the shop or from inside the
 * storeroom (the door's handle, wherever its leaf stands, is `canReachDoor`'s).
 */
export function canUseStoreroomDoor(position: Position): boolean {
  if (!isInsideTeaShop(position) && !isInsideStoreroom(position)) return false;
  return storeroomDoorDistance(position) <= DOOR_REACH;
}

/** How far (ground distance) from its stand point the switchboard can be reached. */
const SWITCHBOARD_REACH = 0.6;

/**
 * Within reach of the switchboard, from inside the shop: the rear wall
 * blocks anyone standing behind it in the storeroom lane.
 */
export function canUseSwitchboard(position: Position): boolean {
  const stand = teaShop.fixtures.switchboardStand;
  return (
    isInsideTeaShop(position) &&
    Math.hypot(position.x - stand.x, position.z - stand.z) <= SWITCHBOARD_REACH
  );
}

/**
 * The open storeroom doorway leaves a lane only ~0.56 m wide for a standing
 * person, so walking at it a little off line slides along the wall. Near the
 * doorway, someone heading through it is steered onto its centre line.
 */
const DOORWAY_FUNNEL = {
  centreX: (STOREROOM_DOORWAY.minX + STOREROOM_DOORWAY.maxX) / 2,
  wallZ: (STOREROOM_DOORWAY.minZ + STOREROOM_DOORWAY.maxZ) / 2,
  /** How far either side of the centre line, and of the wall, it helps. */
  halfWidth: 0.7,
  depth: 0.7,
  /** Only when this much of the step heads through the wall. */
  heading: 0.35,
  /** Sideways steer per metre off the centre line. */
  gain: 3,
} as const;

/** A walking direction, bent onto the open doorway's centre line when heading through it. */
export function steerThroughDoorway(
  position: Position,
  direction: Position,
  state: ShopState = CLOSED_SHOP,
): Position {
  if (!state.storeroomDoorOpen) return direction;
  const { centreX, wallZ, halfWidth, depth, heading, gain } = DOORWAY_FUNNEL;
  const offset = position.x - centreX;
  const fromWall = position.z - wallZ;
  if (Math.abs(offset) > halfWidth || Math.abs(fromWall) > depth)
    return direction;
  const length = Math.hypot(direction.x, direction.z);
  if (length === 0) return direction;
  // Towards the wall from whichever side the walker is on.
  const through = (fromWall > 0 ? -direction.z : direction.z) / length;
  if (through < heading) return direction;
  const sideways = Math.max(-1, Math.min(1, -offset * gain));
  const x = sideways;
  const z = Math.sign(fromWall > 0 ? -1 : 1) * Math.sqrt(1 - x * x);
  return { x: x * length, z: z * length };
}

export type TeaShopFixture = 'switchboard' | 'storeroom-door';

/**
 * The fixture E works here, if any: the nearer of the switchboard and the
 * storeroom door, unless a bench's open end is nearer still.
 */
export function teaShopFixtureAt(
  position: Position,
  /**
   * How far the storeroom door is from a hand here, if it reaches it (the
   * doorway, or its handle wherever the leaf stands: `doorReach`).
   */
  storeroomDoorReach: number | undefined = canUseStoreroomDoor(position)
    ? storeroomDoorDistance(position)
    : undefined,
): TeaShopFixture | undefined {
  const reachable: { fixture: TeaShopFixture; distance: number }[] = [];
  if (canUseSwitchboard(position)) {
    const stand = teaShop.fixtures.switchboardStand;
    reachable.push({
      fixture: 'switchboard',
      distance: Math.hypot(position.x - stand.x, position.z - stand.z),
    });
  }
  if (storeroomDoorReach !== undefined)
    reachable.push({ fixture: 'storeroom-door', distance: storeroomDoorReach });
  const [nearest] = reachable.sort((a, b) => a.distance - b.distance);
  if (!nearest) return undefined;
  const bench = Math.min(
    ...Object.values(teaShop.benches).map(({ approach }) =>
      Math.hypot(position.x - approach.x, position.z - approach.z),
    ),
  );
  return bench <= BENCH_REACH && bench < nearest.distance
    ? undefined
    : nearest.fixture;
}

/** The hanging bunch a customer standing here can reach up to, if any. */
export function bananaBunchAt(position: Position): BananaBunchId | undefined {
  let closest: BananaBunchId | undefined;
  let distance = PLUCK_REACH;
  for (const id of Object.keys(teaShop.bananaBunches) as BananaBunchId[]) {
    const bunch = teaShop.bananaBunches[id];
    const next = Math.hypot(position.x - bunch.x, position.z - bunch.z);
    if (next <= distance) {
      closest = id;
      distance = next;
    }
  }
  return closest;
}

/**
 * What E would use here: a bench approach first, otherwise the nearer of the
 * ordering spot at the counter and a hanging banana bunch.
 */
export function teaShopInteractionAt(
  position: Position,
): TeaShopInteraction | undefined {
  if (!isWithinTeaShopPremises(position)) return undefined;
  let closest: TeaShopBench | undefined;
  let distance = Infinity;
  for (const bench of Object.keys(teaShop.benches) as TeaShopBench[]) {
    const approach = teaShop.benches[bench].approach;
    const next = Math.hypot(position.x - approach.x, position.z - approach.z);
    if (next <= BENCH_REACH && next < distance) {
      closest = bench;
      distance = next;
    }
  }
  if (closest) return closest;
  const bunch = bananaBunchAt(position);
  const counter = canOrderTea(position);
  if (bunch && counter) {
    const { x, z } = teaShop.bananaBunches[bunch];
    const toBunch = Math.hypot(position.x - x, position.z - z);
    const toCounter = Math.hypot(
      position.x - teaShop.display.x,
      position.z - teaShop.display.z,
    );
    return toBunch < toCounter ? bunch : 'tea-counter';
  }
  return bunch ?? (counter ? 'tea-counter' : undefined);
}

function circleHitsBounds(
  position: Position,
  bounds: Bounds,
  radius: number,
): boolean {
  const x = Math.max(bounds.minX, Math.min(bounds.maxX, position.x));
  const z = Math.max(bounds.minZ, Math.min(bounds.maxZ, position.z));
  return Math.hypot(position.x - x, position.z - z) < radius;
}

/** Standing players have a 16 cm ground radius; seated players occupy a bench. */
/**
 * Whether a standing person here overlaps the chayakada's walls, furniture
 * or trees. Its storeroom door is a swinging leaf like every door (`doors.ts`).
 */
export function isTeaShopSolid(position: Position): boolean {
  return blockedWithin(position, STANDING_RADIUS);
}

/** Whether a circle of this radius here overlaps any wall, furniture or trunk. */
function blockedWithin(position: Position, radius: number): boolean {
  return (
    teaShop.obstacles.some((bounds) =>
      circleHitsBounds(position, bounds, radius),
    ) ||
    teaShop.roundObstacles.some(
      (trunk) =>
        Math.hypot(position.x - trunk.x, position.z - trunk.z) <
        radius + trunk.radius,
    )
  );
}

/** A standing person's ground radius (m). */
export const STANDING_RADIUS = 0.16;
/**
 * Sitting cross-legged on the floor takes about this much clear floor around
 * the hips: knees out to the sides, feet in front.
 */
const FLOOR_SIT_RADIUS = 0.35;

/** Room to sit cross-legged here: clear floor all round, not on furniture. */
export function canSitOnFloorAt(position: Position): boolean {
  return (
    Number.isFinite(position.x) &&
    Number.isFinite(position.z) &&
    !blockedWithin(position, FLOOR_SIT_RADIUS)
  );
}
