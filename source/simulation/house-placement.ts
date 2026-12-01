import { HOUSE_COLLISION } from './house-collision.generated.js';
import type { Area, Spot } from './village.js';

/**
 * The first two authored homes replace these village greyboxes. Middle-class
 * and better-off families had large plots: the house stands well inside its
 * compound with a front yard, and its own well behind, by the kitchen.
 */
export const HOUSE_PLACEMENTS = [
  {
    id: 'house-south-west',
    asset: 'kerala-house-middle',
    x: -21,
    z: 34.25,
    yaw: Math.PI,
    floor: 0.45,
    halfWidth: 4.1,
    back: -5.4,
    front: 4.7,
    stepEnd: 5.63,
    footprint: { minX: -25.8, maxX: -16.2, minZ: 28.5, maxZ: 40.7 },
    well: { x: -12, z: 40 },
  },
  {
    id: 'house-east',
    asset: 'kerala-house-upper',
    x: 45,
    z: 29,
    yaw: Math.PI,
    floor: 0.54,
    halfWidth: 5.4,
    back: -5.3,
    front: 6.65,
    stepEnd: 7.61,
    footprint: { minX: 38.8, maxX: 51.2, minZ: 21.1, maxZ: 35.9 },
    well: { x: 54, z: 38 },
  },
] as const;

/**
 * Added to a person's standing radius against house walls and furniture: the
 * shoulders and knees reach further than the feet (m).
 */
export const HOUSE_BODY_MARGIN = 0.06;
/**
 * A climber keeps this far in from each side of a flight, so no handrail
 * passes through their shoulders (m).
 */
const CLIMBER_HALF_WIDTH = 0.22;

/** The authored well's footprint: its rim, pillars and washing stone (m). */
const WELL_RADIUS = 1.55;
/** Each authored house's own well, inside its plot. */
export const AUTHORED_WELLS = HOUSE_PLACEMENTS.map(({ well }) => ({
  ...well,
  radius: WELL_RADIUS,
}));
export { HOUSE_COLLISION };

const contains = (area: Area, at: Spot) =>
  at.x >= area.minX &&
  at.x <= area.maxX &&
  at.z >= area.minZ &&
  at.z <= area.maxZ;

/** Both house fronts face north, so the local X/Z ground plane is flipped. */
export function houseLocal(
  placement: (typeof HOUSE_PLACEMENTS)[number],
  at: Spot,
): Spot {
  return { x: placement.x - at.x, z: placement.z - at.z };
}

export function houseWorldArea(
  placement: (typeof HOUSE_PLACEMENTS)[number],
  local: Area,
): Area {
  return {
    minX: placement.x - local.maxX,
    maxX: placement.x - local.minX,
    minZ: placement.z - local.maxZ,
    maxZ: placement.z - local.minZ,
  };
}

/** How a veranda is furnished: a loose bench, or an ummarathinna either side of the door. */
export type HousePorch = 'bench' | 'thinna';
/** About half of the village's verandas have an ummarathinna. */
const THINNA_SHARE = 0.5;
const PORCH_SEED = 1980;

/** A deterministic [0, 1) hash of a house id (FNV-1a), the same on every client and server. */
function unitHashOf(id: string, seed: number): number {
  let hash = (2166136261 ^ seed) >>> 0;
  for (const character of id) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash / 0x1_0000_0000;
}

/** The porch this house was built with, picked per house from its id. */
export function housePorch(placement: { id: string }): HousePorch {
  return unitHashOf(placement.id, PORCH_SEED) < THINNA_SHARE
    ? 'thinna'
    : 'bench';
}

/** The ground-floor solids of a house, with its own porch's furniture. */
function houseLocalSolids(placement: (typeof HOUSE_PLACEMENTS)[number]) {
  const data = HOUSE_COLLISION[placement.asset];
  const porches: Partial<Record<HousePorch, readonly Area[]>> = data.porches;
  return [...data.solids, ...(porches[housePorch(placement)] ?? [])];
}

export const HOUSE_SOLIDS_BY_ID = new Map(
  HOUSE_PLACEMENTS.map((placement) => [
    placement.id,
    houseLocalSolids(placement).map((solid) =>
      houseWorldArea(placement, solid),
    ),
  ]),
);
/** Each house's upper-storey walls, guards and furniture, in the village. */
export const HOUSE_UPPER_SOLIDS_BY_ID = new Map(
  HOUSE_PLACEMENTS.map((placement) => [
    placement.id,
    (HOUSE_COLLISION[placement.asset].upper?.solids ?? []).map((solid) =>
      houseWorldArea(placement, solid),
    ),
  ]),
);
export const HOUSE_SOLIDS: readonly Area[] = [
  ...HOUSE_SOLIDS_BY_ID.values(),
].flat();

/** Same ground-floor collision as movement, scoped to one house for camera placement. */
export function isAuthoredHouseSolid(
  placement: (typeof HOUSE_PLACEMENTS)[number],
  at: Spot,
  radius: number,
): boolean {
  return (HOUSE_SOLIDS_BY_ID.get(placement.id) ?? []).some((area) => {
    const x = Math.max(area.minX, Math.min(area.maxX, at.x));
    const z = Math.max(area.minZ, Math.min(area.maxZ, at.z));
    return Math.hypot(at.x - x, at.z - z) < radius;
  });
}

/** Each well is open and must block entry across the rim. */
export const WELL_SOLIDS: readonly Area[] = AUTHORED_WELLS.flatMap((well) =>
  HOUSE_COLLISION['kerala-well'].solids.map((solid) => ({
    minX: well.x + solid.minX,
    maxX: well.x + solid.maxX,
    minZ: well.z + solid.minZ,
    maxZ: well.z + solid.maxZ,
  })),
);

/** Used for the indoor camera and the floor elevation, never as collision. */
export function occupiedHouseAt(
  at: Spot,
): (typeof HOUSE_PLACEMENTS)[number] | undefined {
  return HOUSE_PLACEMENTS.find((placement) => {
    const local = houseLocal(placement, at);
    return HOUSE_COLLISION[placement.asset].floors.some((floor) =>
      contains(floor, local),
    );
  });
}

export function authoredHouseGroundHeightAt(at: Spot): number | undefined {
  for (const placement of HOUSE_PLACEMENTS) {
    const local = houseLocal(placement, at);
    const floor = HOUSE_COLLISION[placement.asset].floors.find((area) =>
      contains(area, local),
    );
    if (floor) return floor.maxY;
    if (
      Math.abs(local.x) < 1.1 &&
      local.z >= placement.front &&
      local.z < placement.stepEnd
    )
      return (
        placement.floor *
        (1 -
          (local.z - placement.front) / (placement.stepEnd - placement.front))
      );
  }
  return undefined;
}

type Placement = (typeof HOUSE_PLACEMENTS)[number];
type Flight =
  (typeof HOUSE_COLLISION)[keyof typeof HOUSE_COLLISION]['flights'][number];

/** Where a point lies along a house's stair flight: metres up the run, and off its centre line. */
interface OnFlight {
  placement: Placement;
  flight: Flight;
  along: number;
  across: number;
}

function flightOf(at: Spot): OnFlight | undefined {
  for (const placement of HOUSE_PLACEMENTS)
    for (const flight of HOUSE_COLLISION[placement.asset].flights) {
      const local = houseLocal(placement, at);
      const dx = local.x - flight.start.x;
      const dz = local.z - flight.start.z;
      const along = dx * flight.direction.x + dz * flight.direction.z;
      const across = -dx * flight.direction.z + dz * flight.direction.x;
      // Near enough the flight to be stepping on or off it.
      if (
        Math.abs(across) <= flight.width / 2 + 1 &&
        along > -1.5 &&
        along < flight.run + 1.5
      )
        return { placement, flight, along, across };
    }
  return undefined;
}

const onTheFlight = (where: OnFlight) =>
  where.along >= 0 &&
  where.along <= where.flight.run &&
  Math.abs(where.across) <= where.flight.width / 2;

function upperStoreyOf(placement: Placement) {
  return HOUSE_COLLISION[placement.asset].upper;
}

/** Whether a person (`radius` m) can stand here on the house's upper floor. */
function standsUpstairs(
  placement: Placement,
  at: Spot,
  radius: number,
): boolean {
  const upper = upperStoreyOf(placement);
  if (!upper) return false;
  const local = houseLocal(placement, at);
  if (!upper.floors.some((floor) => contains(floor, local))) return false;
  return !upper.solids.some((solid) => {
    const x = Math.max(solid.minX, Math.min(solid.maxX, local.x));
    const z = Math.max(solid.minZ, Math.min(solid.maxZ, local.z));
    return Math.hypot(local.x - x, local.z - z) < radius + HOUSE_BODY_MARGIN;
  });
}

/**
 * A step through a house with stairs. A flight is entered only at its foot
 * (from the ground floor) or its top (from the upper floor) and left only at
 * its ends; upstairs a person stays on the upper floor. Returns the level the
 * step arrives on and whether the house decided it, or `blocked`.
 * Elsewhere (`decided` false) the ordinary ground rules apply.
 */
export function stepThroughHouse(
  from: Spot & { level?: number },
  to: Spot,
  radius: number,
): { level: number; decided: boolean } | 'blocked' {
  const level = from.level ?? 0;
  const before = flightOf(from);
  const after = flightOf(to);
  const wasOn = before !== undefined && onTheFlight(before);
  const isOn = after !== undefined && onTheFlight(after);
  if (isOn && after) {
    // Up the middle of the flight, clear of both handrails (someone already
    // too near one may still step back toward the middle).
    const beyond =
      Math.abs(after.across) - (after.flight.width / 2 - CLIMBER_HALF_WIDTH);
    if (
      beyond > 0 &&
      !(wasOn && before && Math.abs(after.across) < Math.abs(before.across))
    )
      return 'blocked';
    if (wasOn) return { level, decided: true };
    if (!before) return 'blocked';
    const fromFoot = level === 0 && before.along < 0;
    const fromTop = level > 0 && before.along > before.flight.run;
    return fromFoot || fromTop ? { level, decided: true } : 'blocked';
  }
  if (wasOn && before) {
    if (!after || Math.abs(after.across) > after.flight.width / 2)
      return 'blocked';
    if (after.along < 0) return { level: 0, decided: false };
    return standsUpstairs(before.placement, to, radius)
      ? { level: 1, decided: true }
      : 'blocked';
  }
  // On the ground floor, keep a body's width clear of the flight's sides and
  // underside, so nobody stands half inside its handrail or stringer.
  if (
    level === 0 &&
    after &&
    after.along > 0 &&
    after.along <= after.flight.run &&
    Math.abs(after.across) < after.flight.width / 2 + radius
  )
    return 'blocked';
  if (level > 0) {
    const house = occupiedHouseAt(from) ?? occupiedHouseAt(to);
    return house && standsUpstairs(house, to, radius)
      ? { level, decided: true }
      : 'blocked';
  }
  return { level: 0, decided: false };
}

/** Height of a house floor or stair tread under a person on `level`, if a house decides it. */
export function houseLevelHeightAt(
  at: Spot & { level?: number },
): number | undefined {
  const where = flightOf(at);
  if (where && onTheFlight(where)) {
    const { flight } = where;
    // A smooth climb along the flight: stepping tread by tread would jolt
    // the camera that follows the player's height.
    return (
      flight.bottom + ((flight.top - flight.bottom) * where.along) / flight.run
    );
  }
  if ((at.level ?? 0) > 0) {
    const house = occupiedHouseAt(at);
    const upper = house && upperStoreyOf(house);
    if (upper) return upper.floor;
  }
  return undefined;
}
