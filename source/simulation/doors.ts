import {
  canUseStoreroomDoor,
  isInsideStoreroom,
  isInsideTeaShop,
  STOREROOM_DOORWAY,
  teaShop,
} from './first-locality.js';
import {
  HOUSE_COLLISION,
  HOUSE_PLACEMENTS,
  HOUSE_SOLIDS_BY_ID,
  houseWorldArea,
} from './house-placement.js';
import type { Area, Spot } from './village.js';
import { KIT_DOOR_LEAVES, kitSolidsOf } from './kit-village.js';

/**
 * Every hinged door in the village (the houses' and the chayakada's
 * storeroom door) as solid, swinging leaves. A leaf turns on its hinge from
 * shut (across the doorway) to open; it is a thin board that people cannot
 * walk through, and that stops where it meets someone or a piece of
 * furniture, as a real door does. Shared by the server and every client.
 */

/** One hinged door leaf, in the village. */
export interface DoorLeaf {
  /** `place:hinge`, unique in the village. */
  id: string;
  /** Its node in its model. */
  node: string;
  /** The door (`place:opening`) it belongs to. */
  door: string;
  /** The house it hangs in, or the chayakada. */
  place: string;
  hinge: Spot;
  width: number;
  /** Unit ground direction from the hinge across the doorway, shut. */
  shut: Spot;
  /** Turn about the up axis from shut to fully open (radians). */
  turn: number;
  /** How far it opens before a wall or furniture stops it (share of `turn`). */
  rest: number;
  /** Where it stands when the village starts: house doors open, the storeroom shut. */
  initial: number;
  /** The storey it hangs on: 0 the ground (the default), 1 upstairs. Only people on that storey meet it. */
  level?: number;
}

type HouseDoorKind =
  (typeof HOUSE_COLLISION)[keyof typeof HOUSE_COLLISION]['doors'][number]['kind'];

/** A doorway and its leaves (one, or two meeting in the middle). */
export interface Door {
  id: string;
  /** The house it opens, or the chayakada. */
  place: string;
  kind: HouseDoorKind | 'storeroom-door' | 'kit-door';
  /** The storey it is on (0 by default); it is worked from that storey only. */
  level?: number;
  /** The doorway the shut door closes, in the village. */
  bounds: Area;
  /** The doorway's middle. */
  x: number;
  z: number;
  leaves: readonly DoorLeaf[];
}

/** A leaf is a board this thick either side of its middle line (m). */
const LEAF_HALF_THICKNESS = 0.03;
/**
 * Near its hinge a leaf turns inside the jamb's own wall; walls and
 * furniture are only checked beyond this along it (m).
 */
const LEAF_CLEAR_OF_JAMB = 0.25;
/** People are checked from this far along the leaf (m). */
const LEAF_FROM_HINGE = 0.1;
/** The leaf's tip stops this short of the far jamb (m). */
const LEAF_TIP_SPARE = 0.05;
/** The handle sits this far in from the leaf's free edge (m). */
const HANDLE_IN = 0.12;
/** A swing is checked in steps of this share of the full turn. */
const SWEEP_STEP = 0.02;
/** Points along a leaf are checked this far apart (m). */
const ALONG_STEP = 0.05;

/** Seconds a leaf takes to swing from shut to fully open. */
export const DOOR_SWING_SECONDS = 0.9;
/**
 * Working a door by hand: the hand reaches the handle and holds it while
 * the leaves swing (s); the worker steps clear of a leaf coming toward them
 * within `step` of it.
 */
export const DOOR_WORK = { seconds: 1.3, step: 0.55 } as const;
/** Ground distance from a house doorway's middle within which a hand reaches its door (m). */
const HOUSE_DOOR_REACH = 0.95;
/** A hand also takes a door by its handle, wherever the leaf stands, this far off (m). */
const HANDLE_REACH = 0.6;

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** The leaf's ground direction from its hinge at a share of its turn. */
export function leafDirection(leaf: DoorLeaf, share: number): Spot {
  // A turn about the up axis (three.js): x' = x cos + z sin, z' = −x sin + z cos.
  const angle = leaf.turn * share;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: leaf.shut.x * cos + leaf.shut.z * sin,
    z: -leaf.shut.x * sin + leaf.shut.z * cos,
  };
}

const along = (leaf: DoorLeaf, share: number, metres: number): Spot => {
  const direction = leafDirection(leaf, share);
  return {
    x: leaf.hinge.x + direction.x * metres,
    z: leaf.hinge.z + direction.z * metres,
  };
};

/** Where the leaf's handle is (on the ground plane) at a share of its turn. */
export const leafHandle = (leaf: DoorLeaf, share: number): Spot =>
  along(leaf, share, leaf.width - HANDLE_IN);

/** Ground distance from a point to the leaf's board at a share of its turn. */
export function distanceToLeaf(
  at: Spot,
  leaf: DoorLeaf,
  share: number,
): number {
  const direction = leafDirection(leaf, share);
  const offset =
    (at.x - leaf.hinge.x) * direction.x + (at.z - leaf.hinge.z) * direction.z;
  const clamped = Math.max(
    LEAF_FROM_HINGE,
    Math.min(leaf.width - LEAF_TIP_SPARE, offset),
  );
  return distance(at, along(leaf, share, clamped));
}

const inside = (at: Spot, box: Area, grow: number) =>
  at.x > box.minX - grow &&
  at.x < box.maxX + grow &&
  at.z > box.minZ - grow &&
  at.z < box.maxZ + grow;

/** Whether the leaf at this share runs into a wall or a piece of furniture. */
function leafMeetsSolid(
  leaf: Omit<DoorLeaf, 'rest' | 'initial'>,
  share: number,
  solids: readonly Area[],
): boolean {
  const full = { ...leaf, rest: 1, initial: 1 };
  for (
    let metres = LEAF_CLEAR_OF_JAMB;
    metres <= leaf.width - LEAF_TIP_SPARE;
    metres += ALONG_STEP
  ) {
    const point = along(full, share, metres);
    if (solids.some((box) => inside(point, box, LEAF_HALF_THICKNESS)))
      return true;
  }
  return false;
}

/** Whether the leaf at this share would touch someone (`radius` m) standing here. */
const leafTouches = (leaf: DoorLeaf, share: number, at: Spot, radius: number) =>
  distanceToLeaf(at, leaf, share) < radius + LEAF_HALF_THICKNESS;

/** How far a leaf swings from `from` toward `to` before `stops` says it meets something. */
function sweep(
  from: number,
  to: number,
  stops: (share: number) => boolean,
): number {
  const sign = Math.sign(to - from);
  let reached = from;
  while (Math.abs(to - reached) > 1e-9) {
    const next =
      sign * (to - reached) > SWEEP_STEP ? reached + sign * SWEEP_STEP : to;
    if (stops(next)) return reached;
    reached = next;
  }
  return to;
}

export const HOUSE_DOOR_LEAVES: readonly DoorLeaf[] = HOUSE_PLACEMENTS.flatMap(
  (placement) => {
    const solids = HOUSE_SOLIDS_BY_ID.get(placement.id) ?? [];
    return HOUSE_COLLISION[placement.asset].doors.flatMap((door) =>
      door.leaves.map((leaf) => {
        // Houses face north: their plan is turned half a circle, which
        // flips ground directions but not turns about the up axis.
        const placed = {
          id: `${placement.id}:${leaf.name}`,
          node: leaf.name,
          door: `${placement.id}:${door.name}`,
          place: placement.id,
          hinge: {
            x: placement.x - leaf.hinge.x,
            z: placement.z - leaf.hinge.z,
          },
          width: leaf.width,
          shut: { x: -leaf.shut.x, z: -leaf.shut.z },
          turn: leaf.turn,
        };
        const rest = sweep(0, 1, (share) =>
          leafMeetsSolid(placed, share, solids),
        );
        return { ...placed, rest, initial: rest };
      }),
    );
  },
);

/** The chayakada's storeroom door: one plank leaf opening 95° into the shop. */
export const STOREROOM_DOOR = 'chayakada:storeroom';
const STOREROOM_LEAF = {
  id: `${STOREROOM_DOOR}-leaf`,
  // The prop (`build_m4_props.storeroom_door`) hangs its leaf on the jamb
  // nearer the counter; turned to face the shop, it reaches west across the doorway.
  node: 'door_leaf',
  door: STOREROOM_DOOR,
  place: 'chayakada',
  hinge: { x: -4.36, z: -3.515 },
  width: 0.77,
  shut: { x: -1, z: 0 },
  turn: (95 * Math.PI) / 180,
} as const;
export const STOREROOM_DOOR_LEAF: DoorLeaf = {
  ...STOREROOM_LEAF,
  rest: sweep(0, 1, (share) =>
    leafMeetsSolid(STOREROOM_LEAF, share, teaShop.obstacles),
  ),
  // A restart finds it shut.
  initial: 0,
};

/** The building kit's ground-floor doors in the village (kit-village.ts): they start open, as the houses' do. */
export const KIT_VILLAGE_DOOR_LEAVES: readonly DoorLeaf[] = KIT_DOOR_LEAVES.map(
  (kit) => {
    const leaf = {
      id: kit.id,
      node: kit.node,
      door: kit.door,
      place: kit.place,
      hinge: kit.hinge,
      width: kit.width,
      shut: kit.shut,
      turn: kit.turn,
      level: kit.level,
    };
    // Swung against the walls and furniture of its own storey.
    const rest = sweep(0, 1, (share) =>
      leafMeetsSolid(leaf, share, kitSolidsOf(leaf.place, leaf.level)),
    );
    return { ...leaf, rest, initial: rest };
  },
);

export const DOOR_LEAVES: readonly DoorLeaf[] = [
  ...HOUSE_DOOR_LEAVES,
  STOREROOM_DOOR_LEAF,
  ...KIT_VILLAGE_DOOR_LEAVES,
];

const LEAVES_BY_DOOR = new Map<string, DoorLeaf[]>();
for (const leaf of DOOR_LEAVES)
  LEAVES_BY_DOOR.set(leaf.door, [
    ...(LEAVES_BY_DOOR.get(leaf.door) ?? []),
    leaf,
  ]);

export const leavesOfDoor = (door: string): readonly DoorLeaf[] =>
  LEAVES_BY_DOOR.get(door) ?? [];

export const HOUSE_DOORS: readonly Door[] = HOUSE_PLACEMENTS.flatMap(
  (placement) =>
    HOUSE_COLLISION[placement.asset].doors.map((door) => {
      const id = `${placement.id}:${door.name}`;
      const bounds = houseWorldArea(placement, door.bounds);
      return {
        id,
        place: placement.id,
        kind: door.kind,
        bounds,
        x: (bounds.minX + bounds.maxX) / 2,
        z: (bounds.minZ + bounds.maxZ) / 2,
        leaves: leavesOfDoor(id),
      };
    }),
);

export const KIT_DOORS: readonly Door[] = [
  ...new Map(KIT_DOOR_LEAVES.map((leaf) => [leaf.door, leaf])).values(),
].map((leaf) => ({
  id: leaf.door,
  place: leaf.place,
  kind: 'kit-door',
  level: leaf.level,
  bounds: leaf.bounds,
  x: (leaf.bounds.minX + leaf.bounds.maxX) / 2,
  z: (leaf.bounds.minZ + leaf.bounds.maxZ) / 2,
  leaves: leavesOfDoor(leaf.door),
}));

export const DOORS: readonly Door[] = [
  ...HOUSE_DOORS,
  ...KIT_DOORS,
  {
    id: STOREROOM_DOOR,
    place: 'chayakada',
    kind: 'storeroom-door',
    bounds: STOREROOM_DOORWAY,
    x: teaShop.fixtures.storeroomDoor.x,
    z: teaShop.fixtures.storeroomDoor.z,
    leaves: leavesOfDoor(STOREROOM_DOOR),
  },
];
const DOORS_BY_ID = new Map(DOORS.map((door) => [door.id, door]));
export const doorById = (id: string) => DOORS_BY_ID.get(id);

/** Each leaf's share open: those not listed stand where the village starts them. */
export type DoorLeafShares = Readonly<Record<string, number>>;

export const leafShare = (leaf: DoorLeaf, shares: DoorLeafShares | undefined) =>
  shares?.[leaf.id] ?? leaf.initial;

/**
 * How far a hand here is from a door, if it reaches it: near its doorway
 * (from either side), or by a handle wherever its leaf stands. The
 * storeroom door is worked from the shop or the storeroom, never through
 * the shop's walls.
 */
export function doorReach(
  at: Spot & { level?: number },
  id: string,
  shares: DoorLeafShares | undefined,
): number | undefined {
  const door = DOORS_BY_ID.get(id);
  if (!door || (at.level ?? 0) !== (door.level ?? 0)) return undefined;
  const doorway = distance(at, door);
  const handle = Math.min(
    ...door.leaves.map((leaf) =>
      distance(at, leafHandle(leaf, leafShare(leaf, shares))),
    ),
  );
  const storeroom = door.id === STOREROOM_DOOR;
  if (storeroom && !isInsideTeaShop(at) && !isInsideStoreroom(at))
    return undefined;
  const byDoorway = storeroom
    ? canUseStoreroomDoor(at)
    : doorway <= HOUSE_DOOR_REACH;
  if (!byDoorway && handle > HANDLE_REACH) return undefined;
  return Math.min(byDoorway ? doorway : Infinity, handle);
}

export const canReachDoor = (
  at: Spot & { level?: number },
  id: string,
  shares: DoorLeafShares | undefined,
) => doorReach(at, id, shares) !== undefined;

/** A doorway's normal (either way through it), from its first leaf shut. */
export function doorNormal(door: Door): Spot {
  const [first] = door.leaves;
  return first ? { x: -first.shut.z, z: first.shut.x } : { x: 0, z: 1 };
}

/** A leaf is out of reach of anyone this far from its hinge. */
const nearLeaf = (at: Spot, leaf: DoorLeaf, radius: number) =>
  distance(at, leaf.hinge) < leaf.width + radius + LEAF_HALF_THICKNESS;

/** Whether a person (`radius` m) here overlaps a door leaf where it stands. */
export function isInDoorLeaf(
  at: Spot & { level?: number },
  shares: DoorLeafShares | undefined,
  radius: number,
): boolean {
  return DOOR_LEAVES.some(
    (leaf) =>
      (leaf.level ?? 0) === (at.level ?? 0) &&
      nearLeaf(at, leaf, radius) &&
      leafTouches(leaf, leafShare(leaf, shares), at, radius),
  );
}

/**
 * Whether a step runs into a door leaf. Stepping away from a leaf one
 * already touches is always allowed, so nobody is ever pinned by one.
 */
export function leafBlocksStep(
  from: Spot & { level?: number },
  to: Spot & { level?: number },
  shares: DoorLeafShares | undefined,
  radius: number,
): boolean {
  return DOOR_LEAVES.some((leaf) => {
    if ((leaf.level ?? 0) !== (to.level ?? 0)) return false;
    if (!nearLeaf(to, leaf, radius)) return false;
    const share = leafShare(leaf, shares);
    const next = distanceToLeaf(to, leaf, share);
    return (
      next < radius + LEAF_HALF_THICKNESS &&
      next < distanceToLeaf(from, leaf, share)
    );
  });
}

/**
 * How far a leaf can swing from `from` toward `to` before it meets a wall,
 * furniture, or one of `people` (`radius` m) standing in its way.
 */
export function leafSwingLimit(
  leaf: DoorLeaf,
  from: number,
  to: number,
  people: readonly Spot[],
  radius: number,
): number {
  const near = people.filter((person) => nearLeaf(person, leaf, radius));
  // Walls and furniture already bound its swing at `rest`.
  return sweep(from, Math.min(to, leaf.rest), (share) =>
    near.some((person) => leafTouches(leaf, share, person, radius)),
  );
}

/** Whether someone (`radius` m) here stands anywhere a leaf passes swinging between two shares. */
export function isInLeafSweep(
  at: Spot,
  leaf: DoorLeaf,
  from: number,
  to: number,
  radius: number,
): boolean {
  if (!nearLeaf(at, leaf, radius)) return false;
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / SWEEP_STEP));
  for (let step = 0; step <= steps; step++)
    if (leafTouches(leaf, from + ((to - from) * step) / steps, at, radius))
      return true;
  return false;
}

/** Rings searched for a place to step aside to, and how many spots on each. */
const ASIDE = { nearest: 0.1, farthest: 1.2, ring: 0.1, around: 24 } as const;

/**
 * Where someone working a door steps to so its leaves can swing past them
 * (between the shares given), staying on their own side of the doorway:
 * they keep hold of the handle and step back as a pulled door comes to
 * them. Where they stand already clears the swing; undefined if nowhere does.
 */
export function standAsideFromDoor(
  at: Spot & { level?: number },
  swings: ReadonlyArray<{ leaf: DoorLeaf; from: number; to: number }>,
  doorway: Spot & { normal: Spot },
  radius: number,
  free: (spot: Spot) => boolean,
): Spot | undefined {
  const clear = (spot: Spot) =>
    swings.every(
      ({ leaf, from, to }) => !isInLeafSweep(spot, leaf, from, to, radius),
    );
  if (clear(at)) return { x: at.x, z: at.z };
  const sideOf = (spot: Spot) =>
    (spot.x - doorway.x) * doorway.normal.x +
    (spot.z - doorway.z) * doorway.normal.z;
  const side = sideOf(at);
  for (
    let ring = ASIDE.nearest;
    ring <= ASIDE.farthest + 1e-9;
    ring += ASIDE.ring
  ) {
    let best: { spot: Spot; side: number } | undefined;
    for (let step = 0; step < ASIDE.around; step++) {
      const angle = (step / ASIDE.around) * Math.PI * 2;
      const spot = {
        x: at.x + Math.cos(angle) * ring,
        z: at.z + Math.sin(angle) * ring,
      };
      // Never through the doorway: on the side they stand, or either side
      // when they stand in it.
      const onSide = sideOf(spot) * Math.sign(side);
      if (Math.abs(side) > radius && onSide <= 0) continue;
      if (!clear(spot) || !free(spot)) continue;
      if (!best || onSide > best.side) best = { spot, side: onSide };
    }
    if (best) return best.spot;
  }
  return undefined;
}
