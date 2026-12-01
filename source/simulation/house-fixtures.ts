import {
  HOUSE_COLLISION,
  HOUSE_PLACEMENTS,
  housePorch,
  houseWorldArea,
} from './house-placement.js';
import { landHeightAt } from './land.js';
import { village, type Area, type Spot } from './village.js';
import {
  doorReach,
  HOUSE_DOORS,
  type Door,
  type DoorLeafShares,
} from './doors.js';
import { KIT_DOORS } from './doors.js';
import {
  KIT_BUILDINGS,
  bellNear,
  type KitBell,
  shopfrontDistance,
  shopfrontNear,
  type KitShopfront,
} from './kit-village.js';
import * as buildings from './buildings/index.js';

/**
 * What people use in the authored houses: seats (chairs, benches, the
 * ummarathinna, the oonjal, bed edges), doors, alamaras and each house's
 * switchboard. Positions come from the Blender export, turned into the
 * village by each house's placement; the server and every client agree.
 */

type Placement = (typeof HOUSE_PLACEMENTS)[number];
type AssetData = (typeof HOUSE_COLLISION)[Placement['asset']];

/** The houses' seats, and the stone rim of an aalthara (`thara`). */
export type HouseSeatKind = AssetData['seats'][number]['kind'] | 'thara';

/** Above this height (m) a fixture stands on a house's upper floor. */
const UPPER_FLOOR_ABOVE = 1.5;
/**
 * A seat is reached from this far beyond its front edge (m): half its depth
 * plus this from its place. Short enough that nobody sits through a wall.
 */
const SEAT_REACH_BEYOND = 0.55;
const seatReach = (seat: { depth: number }) =>
  seat.depth / 2 + SEAT_REACH_BEYOND;
/** Ground distance from the front of an alamara within which its doors are reached (m). */
const CUPBOARD_REACH = 1.0;
/** Where someone stands to work a switchboard, out from the wall (m). */
const BOARD_STAND_OUT = 0.45;
const BOARD_REACH = 0.55;
/**
 * A sitter's knees and feet need this much room in front of a chair seat's
 * centre (m); with less (a table edge), the chair is drawn back, at most
 * `MOST_DRAWN_BACK`.
 */
const KNEE_ROOM = 0.62;
const MOST_DRAWN_BACK = 0.35;
/** An alamara door swings out this much beyond half the carcass's width (m). */
const CUPBOARD_SWING_SPARE = 0.05;

export interface HouseSeat {
  /** `house:socket`, unique in the village. */
  id: string;
  house: string;
  /** `house:furniture`: the places on one bench or thinna share it. */
  fixture: string;
  kind: HouseSeatKind;
  x: number;
  z: number;
  /** Floor height under the seat (m). */
  floor: number;
  level: number;
  /** The way a sitter faces, as an avatar heading (atan2 of x and z). */
  heading: number;
  /** Seat top above its floor, and its depth front to back (m). */
  height: number;
  depth: number;
  /** How far the chair is drawn back for a sitter (zero for fixed seats), in the village. */
  drawnBack: Spot;
  hands: SeatHands;
  /** For the oonjal: which way along it the nearer chain is, in the village. */
  outward: Spot;
  /** For a bed: the edge toward the room (±1, the lier's left is +1); 0 otherwise. */
  side: number;
}

export interface HouseCupboard {
  id: string;
  house: string;
  x: number;
  z: number;
  level: number;
  /** Where its open doors stand, in front of it: nobody stands there. */
  sweep: Area;
}

/** A ceiling fan in a house, at its hub. */
export interface HouseFan {
  house: string;
  /** The board (`house:room`) that runs it. */
  board: string;
  x: number;
  y: number;
  z: number;
}

/** A room's switchboard: its light, and its fan if the room has one. */
export interface HouseBoard {
  /** `house:room`, unique in the village. */
  id: string;
  house: string;
  room: string;
  x: number;
  y: number;
  z: number;
  level: number;
  /** The room has a ceiling fan on this board. */
  fan: boolean;
  /** Where a hand works it from. */
  stand: Spot;
}

/**
 * Where a sitter's hands go: on a table in front (the Sit clip's own pose),
 * on a chair's armrests, flat on the seat beside the hips, or on an oonjal's
 * chain. Lying, they stay by the sides.
 */
export type SeatHands = 'table' | 'armrests' | 'seat' | 'chain' | 'sides';
/** A table top in front of a chair is this high above its floor (m). */
const TABLE_TOP = { low: 0.6, high: 1.1 } as const;

const levelAt = (height: number) => (height > UPPER_FLOOR_ABOVE ? 1 : 0);

/** The floor in front of an alamara (house-local) that its open doors stand on. */
function cupboardSweep(front: {
  x: number;
  z: number;
  facing: Spot;
  width: number;
}): Area {
  const reach = front.width / 2 + CUPBOARD_SWING_SPARE;
  const half = front.width / 2;
  const far = {
    x: front.x + front.facing.x * reach,
    z: front.z + front.facing.z * reach,
  };
  const across = Math.abs(front.facing.x) > 0.5;
  return {
    minX: across ? Math.min(front.x, far.x) : front.x - half,
    maxX: across ? Math.max(front.x, far.x) : front.x + half,
    minZ: across ? front.z - half : Math.min(front.z, far.z),
    maxZ: across ? front.z + half : Math.max(front.z, far.z),
  };
}

/** A house-local glTF point in the village: houses face north, turned half a circle. */
const toWorld = (placement: Placement, local: Spot): Spot => ({
  x: placement.x - local.x,
  z: placement.z - local.z,
});

/** How far from `from` along a ground direction before one of `boxes` (slab method). */
function clearAhead(
  from: Spot,
  along: Spot,
  boxes: readonly Area[],
  limit: number,
): number {
  let nearest = limit;
  for (const box of boxes) {
    let enter = 0;
    let exit = nearest;
    for (const [origin, direction, low, high] of [
      [from.x, along.x, box.minX, box.maxX],
      [from.z, along.z, box.minZ, box.maxZ],
    ] as const) {
      if (Math.abs(direction) < 1e-9) {
        if (origin < low || origin > high) enter = Infinity;
        continue;
      }
      const a = (low - origin) / direction;
      const b = (high - origin) / direction;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
    }
    if (enter <= exit && enter < nearest) nearest = enter;
  }
  return nearest;
}

const INDOOR_SEATS: readonly HouseSeat[] = HOUSE_PLACEMENTS.flatMap(
  (placement) => {
    const porch = housePorch(placement);
    const data = HOUSE_COLLISION[placement.asset];
    const porches: Partial<
      Record<string, readonly (Area & { name: string; maxY: number })[]>
    > = data.porches;
    const solids = [...data.solids, ...(porches[porch] ?? [])];
    const seats = data.seats.filter(
      (seat) => !('porch' in seat) || seat.porch === porch,
    );
    return seats.map((seat) => {
      // A chair pushed in under a table is drawn back for the sitter's knees.
      const ahead =
        seat.kind === 'chair'
          ? clearAhead(
              seat,
              seat.facing,
              solids.filter(
                (solid) => solid.name !== `${seat.fixture}_collision`,
              ),
              KNEE_ROOM,
            )
          : KNEE_ROOM;
      const back = Math.min(MOST_DRAWN_BACK, KNEE_ROOM - ahead);
      // A chair at a table-height top rests the hands on it; otherwise on its arms.
      const tables = solids.filter(
        (solid) =>
          solid.name !== `${seat.fixture}_collision` &&
          solid.maxY - seat.y >= TABLE_TOP.low &&
          solid.maxY - seat.y <= TABLE_TOP.high,
      );
      const atTable =
        clearAhead(seat, seat.facing, tables, KNEE_ROOM + 0.2) <
        KNEE_ROOM + 0.2;
      const hands: SeatHands =
        seat.kind === 'chair'
          ? atTable
            ? 'table'
            : 'armrests'
          : seat.kind === 'swing'
            ? 'chain'
            : seat.kind === 'bed'
              ? 'sides'
              : 'seat';
      // The nearer chain is on the far side of this place from the swing's middle.
      const others = seats.filter((other) => other.fixture === seat.fixture);
      const middle = {
        x: others.reduce((sum, other) => sum + other.x, 0) / others.length,
        z: others.reduce((sum, other) => sum + other.z, 0) / others.length,
      };
      const away = Math.hypot(seat.x - middle.x, seat.z - middle.z);
      // A bed is got onto from its edge nearer the middle of the house.
      // Local axes are turned half a circle in the village, so its left
      // (relative to facing f) is (f.z, −f.x) in the house's own plan.
      const left = { x: seat.facing.z, z: -seat.facing.x };
      const side =
        seat.kind === 'bed'
          ? -(left.x * seat.x + left.z * seat.z) >= 0
            ? 1
            : -1
          : 0;
      const outward =
        away > 1e-6
          ? { x: -(seat.x - middle.x) / away, z: -(seat.z - middle.z) / away }
          : { x: 0, z: 0 };
      // In the village a house's plan is turned half a circle.
      const drawnBack = { x: seat.facing.x * back, z: seat.facing.z * back };
      const at = toWorld(placement, seat);
      return {
        id: `${placement.id}:${seat.name}`,
        house: placement.id,
        fixture: `${placement.id}:${seat.fixture}`,
        kind: seat.kind,
        x: at.x + drawnBack.x,
        z: at.z + drawnBack.z,
        floor: landHeightAt(placement) + seat.y,
        level: levelAt(seat.y),
        heading: Math.atan2(-seat.facing.x, -seat.facing.z),
        height: seat.height,
        depth: seat.depth,
        drawnBack,
        hands,
        outward,
        side,
      };
    });
  },
);

/**
 * Places round each aalthara's rim, where people sit on the capstones facing
 * out from under the banyan to rest in the breeze: `places` evenly round,
 * `inset` in from the wall's outer face, none in front of its steps.
 */
const THARA = {
  places: 14,
  inset: 0.18,
  depth: 0.36,
  stepsClear: 0.45,
} as const;

const THARA_SEATS: readonly HouseSeat[] = village.aaltharas.flatMap(
  (aalthara) => {
    const steps = Math.atan2(aalthara.steps.z, aalthara.steps.x);
    return Array.from({ length: THARA.places }, (_, index) => {
      // Half a place round from the steps, so none sits right before them.
      const angle = steps + (Math.PI * (2 * index + 1)) / THARA.places;
      const out = { x: Math.cos(angle), z: Math.sin(angle) };
      const reach = aalthara.platformRadius - THARA.inset;
      return { index, angle, out, reach };
    })
      .filter(
        ({ angle }) =>
          Math.abs(
            Math.atan2(Math.sin(angle - steps), Math.cos(angle - steps)),
          ) > THARA.stepsClear,
      )
      .map(({ index, out, reach }) => ({
        id: `${aalthara.id}:place-${index}`,
        house: aalthara.id,
        fixture: `${aalthara.id}:thara`,
        kind: 'thara' as const,
        x: aalthara.centre.x + out.x * reach,
        z: aalthara.centre.z + out.z * reach,
        floor: landHeightAt(aalthara.centre),
        level: 0,
        heading: Math.atan2(out.x, out.z),
        height: aalthara.platformHeight,
        depth: THARA.depth,
        drawnBack: { x: 0, z: 0 },
        hands: 'seat' as const,
        outward: { x: 0, z: 0 },
        side: 0,
      }));
  },
);

/** Sitting cross-legged up on an aalthara, one shifts this far in from a place on its rim (m). */
const THARA_CROSS_LEGGED_IN = 0.32;

/** Where someone sitting at a place on an aalthara's rim sits cross-legged on its top instead. */
export function tharaCrossLeggedSpot(seat: HouseSeat): {
  x: number;
  z: number;
} {
  return {
    x: seat.x - Math.sin(seat.heading) * THARA_CROSS_LEGGED_IN,
    z: seat.z - Math.cos(seat.heading) * THARA_CROSS_LEGGED_IN,
  };
}

/**
 * The building kit's seats in the village (kit-village.ts), ground storey only: thinna places, and the places on
 * benches, stools, chairs, cinema rows and the barber's chair. A chair's sitter rests their hands on the table in
 * front of it, else on the seat (kit chairs are armless unless asked).
 */
const KIT_SEATS: readonly HouseSeat[] = KIT_BUILDINGS.flatMap((building) => {
  const p = building.placement;
  const plinth = building.layout.config.plinth;
  const land = landHeightAt(p);
  const tables = building.layout.boxes.filter(
    (b) =>
      b.part === 'fixture' &&
      b.name.endsWith('-top') &&
      b.maxY - plinth >= TABLE_TOP.low &&
      b.maxY - plinth <= TABLE_TOP.high,
  );
  return building.layout.seats
    .filter((seat) => seat.y - seat.height < plinth + 0.1)
    .map((seat) => {
      const fixture = seat.id.slice(0, seat.id.lastIndexOf('-'));
      const piece = fixture.replace(/\d+$/, '');
      const kind: HouseSeatKind =
        piece === 'thinna'
          ? 'thinna'
          : piece === 'chair' || piece === 'barber-chair'
            ? 'chair'
            : 'bench';
      const at = buildings.toVillage(p, seat);
      const facing = buildings.turnDirection(p, seat.facing);
      const atTable =
        kind === 'chair' &&
        clearAhead(seat, seat.facing, tables, KNEE_ROOM + 0.2) <
          KNEE_ROOM + 0.2;
      return {
        id: `${p.id}:${seat.id}`,
        house: p.id,
        fixture: `${p.id}:${fixture}`,
        kind,
        x: at.x,
        z: at.z,
        floor: land + seat.y - seat.height,
        level: 0,
        heading: Math.atan2(facing.x, facing.z),
        height: seat.height,
        depth: seat.depth,
        drawnBack: { x: 0, z: 0 },
        hands: atTable ? ('table' as const) : ('seat' as const),
        outward: { x: 0, z: 0 },
        side: 0,
      };
    });
});

/** Every seat: in the houses, on the aaltharas' rims, and in the kit's buildings. */
export const HOUSE_SEATS: readonly HouseSeat[] = [
  ...INDOOR_SEATS,
  ...THARA_SEATS,
  ...KIT_SEATS,
];

export const HOUSE_CUPBOARDS: readonly HouseCupboard[] =
  HOUSE_PLACEMENTS.flatMap((placement) =>
    HOUSE_COLLISION[placement.asset].cupboards.map((cupboard) => ({
      id: `${placement.id}:${cupboard.name}`,
      house: placement.id,
      ...toWorld(placement, cupboard),
      level: levelAt(cupboard.y),
      sweep: houseWorldArea(placement, cupboardSweep(cupboard)),
    })),
  );

export const HOUSE_FANS: readonly HouseFan[] = HOUSE_PLACEMENTS.flatMap(
  (placement) =>
    HOUSE_COLLISION[placement.asset].fans.map((fan) => ({
      house: placement.id,
      board: `${placement.id}:${fan.room}`,
      ...toWorld(placement, fan),
      y: fan.y,
    })),
);

export const HOUSE_BOARDS: readonly HouseBoard[] = HOUSE_PLACEMENTS.flatMap(
  (placement) =>
    HOUSE_COLLISION[placement.asset].switchboards.map((board) => {
      const at = toWorld(placement, board);
      return {
        id: `${placement.id}:${board.room}`,
        house: placement.id,
        room: board.room,
        ...at,
        y: board.y,
        level: levelAt(board.y - 1),
        fan: board.fan,
        stand: {
          x: at.x - board.facing.x * BOARD_STAND_OUT,
          z: at.z - board.facing.z * BOARD_STAND_OUT,
        },
      };
    }),
);

const SEATS_BY_ID = new Map(HOUSE_SEATS.map((seat) => [seat.id, seat]));
/** A window's shutters, both leaves; worked from inside or out. */
export interface HouseWindow {
  id: string;
  house: string;
  x: number;
  y: number;
  z: number;
  level: number;
  leaves: readonly string[];
}

/** Ground distance from a window's middle within which a hand reaches its shutters (m). */
const WINDOW_REACH = 0.9;

export const HOUSE_WINDOWS: readonly HouseWindow[] = HOUSE_PLACEMENTS.flatMap(
  (placement) =>
    HOUSE_COLLISION[placement.asset].windows.map((window) => ({
      id: `${placement.id}:${window.name}`,
      house: placement.id,
      ...toWorld(placement, window),
      y: window.y,
      // The sill is a metre or more above its floor.
      level: levelAt(window.y - 1),
      leaves: window.leaves,
    })),
);
const WINDOWS_BY_ID = new Map(
  HOUSE_WINDOWS.map((window) => [window.id, window]),
);
export const houseWindow = (id: string) => WINDOWS_BY_ID.get(id);

export function canReachHouseWindow(
  at: Spot & { level?: number },
  id: string,
): boolean {
  const window = WINDOWS_BY_ID.get(id);
  return Boolean(
    window &&
    (at.level ?? 0) === window.level &&
    Math.hypot(at.x - window.x, at.z - window.z) <= WINDOW_REACH,
  );
}

const CUPBOARDS_BY_ID = new Map(
  HOUSE_CUPBOARDS.map((cupboard) => [cupboard.id, cupboard]),
);

export const houseSeat = (id: string) => SEATS_BY_ID.get(id);
export const houseCupboard = (id: string) => CUPBOARDS_BY_ID.get(id);
export const houseBoard = (id: string) =>
  HOUSE_BOARDS.find((board) => board.id === id);

/** The places on one bench, thinna or swing. */
export const seatsOfFixture = (fixture: string) =>
  HOUSE_SEATS.filter((seat) => seat.fixture === fixture);

/** What a person's hand would use here, nearest first. */
export type HouseFixture =
  | { kind: 'seat'; fixture: string; seat: HouseSeat }
  | { kind: 'door'; door: Door }
  | { kind: 'cupboard'; cupboard: HouseCupboard }
  | { kind: 'board'; board: HouseBoard }
  | { kind: 'window'; window: HouseWindow }
  /** A kit shop's plank shutters: open or shut the shop. */
  | { kind: 'planks'; shop: KitShopfront }
  /** A school bell: strike it. */
  | { kind: 'bell'; bell: KitBell };

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** Half the stretch of a bed someone lies along, either side of its middle (m). */
const BED_REACH_ALONG = 0.55;

/**
 * How far someone is from a seat: from its place, or for a bed from the
 * middle of its length, so it is reached from anywhere along its side.
 */
function seatDistance(at: Spot, seat: HouseSeat): number {
  if (seat.kind !== 'bed') return distance(at, seat);
  const along = { x: Math.sin(seat.heading), z: Math.cos(seat.heading) };
  const offset = (at.x - seat.x) * along.x + (at.z - seat.z) * along.z;
  const clamped = Math.max(-BED_REACH_ALONG, Math.min(BED_REACH_ALONG, offset));
  return distance(at, {
    x: seat.x + along.x * clamped,
    z: seat.z + along.z * clamped,
  });
}

/**
 * The nearest house fixture within reach of someone standing here on
 * `level`. Seats can be taken by others: `free` says which places are open.
 */
export function houseFixtureAt(
  at: Spot & { level?: number },
  free: (seat: HouseSeat) => boolean = () => true,
  /** Where door leaves stand: a hand also takes a door by its handle. */
  doorLeaves?: DoorLeafShares,
): HouseFixture | undefined {
  const level = at.level ?? 0;
  let best: { fixture: HouseFixture; reach: number } | undefined;
  const offer = (fixture: HouseFixture, reach: number, within: number) => {
    if (reach <= within && (!best || reach < best.reach))
      best = { fixture, reach };
  };
  for (const seat of HOUSE_SEATS)
    if (seat.level === level && free(seat))
      offer(
        { kind: 'seat', fixture: seat.fixture, seat },
        seatDistance(at, seat),
        seatReach(seat),
      );
  for (const door of [...HOUSE_DOORS, ...KIT_DOORS]) {
    const reach = doorReach(at, door.id, doorLeaves);
    if (reach !== undefined) offer({ kind: 'door', door }, reach, Infinity);
  }
  for (const cupboard of HOUSE_CUPBOARDS)
    if (cupboard.level === level)
      offer(
        { kind: 'cupboard', cupboard },
        distance(at, cupboard),
        CUPBOARD_REACH,
      );
  for (const board of HOUSE_BOARDS)
    if (board.level === level)
      offer({ kind: 'board', board }, distance(at, board.stand), BOARD_REACH);
  for (const window of HOUSE_WINDOWS)
    if (window.level === level)
      offer({ kind: 'window', window }, distance(at, window), WINDOW_REACH);
  const shop = level === 0 ? shopfrontNear(at) : undefined;
  const bell = level === 0 ? bellNear(at) : undefined;
  if (bell) offer({ kind: 'bell', bell }, distance(at, bell), Infinity);
  if (shop)
    offer({ kind: 'planks', shop }, shopfrontDistance(at, shop), Infinity);
  return best?.fixture;
}

/** The nearest open place on a piece of furniture within reach, if any. */
export function freeSeatNear(
  fixture: string,
  at: Spot & { level?: number },
  free: (seat: HouseSeat) => boolean,
): HouseSeat | undefined {
  const level = at.level ?? 0;
  let best: HouseSeat | undefined;
  for (const seat of seatsOfFixture(fixture)) {
    if (seat.level !== level || !free(seat)) continue;
    const reach = seatDistance(at, seat);
    if (reach <= seatReach(seat) && (!best || reach < seatDistance(at, best)))
      best = seat;
  }
  return best;
}

export function canReachHouseCupboard(
  at: Spot & { level?: number },
  id: string,
): boolean {
  const cupboard = CUPBOARDS_BY_ID.get(id);
  return Boolean(
    cupboard &&
    (at.level ?? 0) === cupboard.level &&
    distance(at, cupboard) <= CUPBOARD_REACH,
  );
}

export function canReachHouseBoard(
  at: Spot & { level?: number },
  id: string,
): boolean {
  const board = houseBoard(id);
  return Boolean(
    board &&
    (at.level ?? 0) === board.level &&
    distance(at, board.stand) <= BOARD_REACH,
  );
}

/** Whether a person (`radius` m) here stands where an open alamara's doors are. */
export function isInOpenCupboardSweep(
  at: Spot & { level?: number },
  openCupboards: readonly string[] | undefined,
  radius: number,
): boolean {
  if (!openCupboards?.length) return false;
  return openCupboards.some((id) => {
    const cupboard = CUPBOARDS_BY_ID.get(id);
    if (!cupboard || cupboard.level !== (at.level ?? 0)) return false;
    const { sweep } = cupboard;
    const x = Math.max(sweep.minX, Math.min(sweep.maxX, at.x));
    const z = Math.max(sweep.minZ, Math.min(sweep.maxZ, at.z));
    return Math.hypot(at.x - x, at.z - z) < radius;
  });
}
