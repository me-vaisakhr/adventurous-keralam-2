import type { BottleKind, InsectPoint, JarredCondition } from '@ak/contracts';
import {
  HOUSE_COLLISION,
  HOUSE_PLACEMENTS,
  houseWorldArea,
} from './house-placement.js';
import { landHeightAt } from './land.js';
import { insectHabitat } from './insect-habitat.js';
import { overWater } from './water-bodies.js';
import {
  village,
  villageGrass,
  villageGroundHeightAt,
  villagePlanting,
} from './village.js';

/**
 * Empty glass for keeping insects, by kind: how many it holds, whether it
 * tucks at the waist (leaving the hands free), and its size for drawing (m).
 */
export const BOTTLES: Readonly<
  Record<
    BottleKind,
    {
      name: string;
      capacity: number;
      waist: boolean;
      height: number;
      radius: number;
    }
  >
> = {
  kuppi: {
    name: 'kuppi',
    capacity: 1,
    waist: true,
    height: 0.12,
    radius: 0.03,
  },
  soda: {
    name: 'soda bottle',
    capacity: 2,
    waist: false,
    height: 0.22,
    radius: 0.035,
  },
  jar: {
    name: 'wide jar',
    capacity: 4,
    waist: false,
    height: 0.16,
    radius: 0.06,
  },
};

/**
 * An insect alone in a bottle is weak after `weakAfter` and dead after
 * `deadAfter` (s); each one sharing the bottle multiplies both by `crowding`.
 */
export const JAR_LIFE = { weakAfter: 300, deadAfter: 600, crowding: 0.7 };

/** A bottle within this of someone's feet can be picked up or used (m). */
export const BOTTLE_REACH = 1.2;

/** How an insect is after `seconds` in a bottle shared by `sharing` insects (itself included). */
export function jarredCondition(
  seconds: number,
  sharing: number,
): JarredCondition {
  const scale = JAR_LIFE.crowding ** Math.max(0, sharing - 1);
  if (seconds >= JAR_LIFE.deadAfter * scale) return 'dead';
  if (seconds >= JAR_LIFE.weakAfter * scale) return 'weak';
  return 'lively';
}

/** Where a bottle lies: on a kitchen worktop, behind the chayakada, or thrown away outdoors. */
export interface BottleSpot extends InsectPoint {
  kind: BottleKind;
  source: 'kitchen' | 'shop' | 'wayside';
}

/** Just on the ground (m), so a lying bottle is not sunk in it. */
const ON_GROUND = 0.02;
/** Old soda bottles behind the chayakada, against its back wall. */
const SHOP_SPOTS = [
  { x: -6.5, z: -8.7 },
  { x: -1.8, z: -8.7 },
] as const;
/** Thrown away beside a roadside konginipoo, this far from its middle (m). */
const BESIDE_SHRUB = 1.1;
/** One in this many open-ground grass patches is a spot a bottle may lie. */
const OPEN_GROUND_EVERY = 40;
/** Thrown-away bottles are kuppis and soda bottles, this share kuppis. */
const KUPPI_SHARE = 0.6;
/** The golden ratio's fraction: successive spots' kinds spread evenly. */
const GOLDEN = 0.6180339887;
const KITCHEN_SOLID = /kitchen_work(top|table)/;

function kitchenSpots(): BottleSpot[] {
  return HOUSE_PLACEMENTS.flatMap((placement, index) => {
    const solid = HOUSE_COLLISION[placement.asset].solids.find((each) =>
      KITCHEN_SOLID.test(each.name),
    );
    if (!solid) return [];
    const area = houseWorldArea(placement, solid);
    return [
      {
        // A wide jar in the bigger house, a kuppi in the other.
        kind: index % 2 === 0 ? 'kuppi' : 'jar',
        source: 'kitchen',
        x: (area.minX + area.maxX) / 2,
        y: landHeightAt(placement) + solid.maxY,
        z: (area.minZ + area.maxZ) / 2,
      },
    ];
  });
}

const thrownAway = (
  index: number,
  at: { x: number; z: number },
): BottleSpot => ({
  kind: (index * GOLDEN) % 1 < KUPPI_SHARE ? 'kuppi' : 'soda',
  source: 'wayside',
  x: at.x,
  y: villageGroundHeightAt(at) + ON_GROUND,
  z: at.z,
});

let spots: { fixed: BottleSpot[]; wayside: BottleSpot[] } | undefined;

/**
 * Every place a bottle can be found: fixed (kitchen worktops, the
 * chayakada's back) and wayside ones (by roadside konginipoo, on canal
 * banks and other open ground), where thrown-away bottles turn up anew.
 */
export function bottleSpots(): {
  fixed: BottleSpot[];
  wayside: BottleSpot[];
} {
  if (spots) return spots;
  const shop: BottleSpot[] = SHOP_SPOTS.map((at) => ({
    kind: 'soda',
    source: 'shop',
    x: at.x,
    y: villageGroundHeightAt(at) + ON_GROUND,
    z: at.z,
  }));
  const shrubs = villagePlanting.shrubs
    .filter((shrub) => shrub.kind === 'konginipoo')
    .map((shrub) => ({ x: shrub.x + BESIDE_SHRUB, z: shrub.z }));
  const banks = insectHabitat()
    .spots.filter(
      (spot) =>
        spot.kind === 'dragonfly' &&
        Math.abs(spot.z - village.canal.area.minZ) < 0.5,
    )
    .map(({ x, z }) => ({ x, z }));
  const open = villageGrass()
    .filter(
      (patch, index) =>
        patch.kind !== 'flowers' && index % OPEN_GROUND_EVERY === 0,
    )
    .map(({ x, z }) => ({ x, z }));
  spots = {
    fixed: [...kitchenSpots(), ...shop],
    wayside: [...shrubs, ...banks, ...open]
      .map((at, index) => thrownAway(index, at))
      // Not over water, nor down in a paddy field below the land's level.
      .filter(
        (spot) =>
          !overWater(spot) && spot.y - ON_GROUND >= landHeightAt(spot) - 1e-6,
      ),
  };
  return spots;
}
