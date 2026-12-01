/**
 * The village (M2), laid out from the user's sketch and three reference
 * renders. One road runs north–south. The canal (thodu) crosses it at a
 * small bridge.
 *
 * South of the canal is the kavala: the chayakada, the aalthara with the bus
 * stop on its laterite clearing, the party office and the provision shop,
 * paddy along the canal, and house compounds set well apart.
 *
 * North of it, going north: two houses, then the school and its playground
 * opposite the temple and its aalthara, then the bus stand, the police
 * station and the health centre, then two rows of shops, and last the godown
 * and the tile factory. Spec: docs/superpowers/specs/2026-10-04-m2-village-slice-design.md.
 *
 * Metres, north is -z, east is +x. This table drives collision, ground
 * heights and the client's greybox. Two houses use authored collision proxies;
 * the remaining buildings retain solid-box placeholders.
 */
import {
  AUTHORED_WELLS,
  authoredHouseGroundHeightAt,
  HOUSE_PLACEMENTS,
  HOUSE_BODY_MARGIN,
  HOUSE_SOLIDS,
  WELL_SOLIDS,
} from './house-placement.js';
import { landHeightAt } from './land.js';
import { kadavuHeightAt, standsOnKadavu } from './water-bodies.js';
import {
  KIT_FOOTPRINTS,
  KIT_REPLACED,
  isKitSolid,
  kitGroundHeightAt,
} from './kit-village.js';

export interface Area {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
export interface Spot {
  x: number;
  z: number;
}
interface Round extends Spot {
  radius: number;
}

export type BuildingKind =
  | 'house'
  | 'veranda'
  | 'party-office'
  | 'provision-shop'
  | 'temple'
  | 'school'
  | 'shop-row'
  | 'bus-stand'
  | 'police-station'
  | 'health-centre'
  | 'godown'
  | 'factory'
  | 'chimney';

export interface Building {
  id: string;
  kind: BuildingKind;
  label?: string;
  area: Area;
  /** Wall (or roof ridge) height above the ground, for the greybox. */
  height: number;
}

type Side = 'north' | 'south' | 'east' | 'west';
/** Most houses have wooden fences; two have low chenkallu boundaries. */
export type Enclosure = 'fence' | 'chenkallu' | 'wall';

export interface Compound {
  id: string;
  area: Area;
  enclosure: Enclosure;
  gate: {
    side: Side;
    /** Where along that side the gate opens (x or z); its middle if left out. */
    at?: number;
  };
}

/** Where anyone may walk: the village from the southern paddy to the factory yard. */
export const WORLD_BOUNDS: Area = {
  minX: -60,
  maxX: 60,
  minZ: -152,
  maxZ: 58,
};

export const ENCLOSURES: Record<
  Enclosure,
  { thickness: number; height: number }
> = {
  fence: { thickness: 0.15, height: 1 },
  chenkallu: { thickness: 0.2, height: 0.95 },
  wall: { thickness: 0.25, height: 1.6 },
};
const GATE_WIDTH = 2;

/** The enclosure round a compound as segments, with a gap for the gate. */
function enclosureSegments({ area, enclosure, gate }: Compound): Area[] {
  const t = ENCLOSURES[enclosure].thickness;
  const half = GATE_WIDTH / 2;
  const sides: Record<Side, Area> = {
    north: { ...area, maxZ: area.minZ + t },
    south: { ...area, minZ: area.maxZ - t },
    west: { ...area, maxX: area.minX + t },
    east: { ...area, minX: area.maxX - t },
  };
  const segments: Area[] = [];
  for (const side of ['north', 'south', 'west', 'east'] as const) {
    const segment = sides[side];
    if (side !== gate.side) {
      segments.push(segment);
    } else if (side === 'north' || side === 'south') {
      const at = gate.at ?? (area.minX + area.maxX) / 2;
      segments.push(
        { ...segment, maxX: at - half },
        { ...segment, minX: at + half },
      );
    } else {
      const at = gate.at ?? (area.minZ + area.maxZ) / 2;
      segments.push(
        { ...segment, maxZ: at - half },
        { ...segment, minZ: at + half },
      );
    }
  }
  return segments;
}

const COMPOUNDS = [
  // South of the canal.
  {
    id: 'house-west',
    area: { minX: -50, maxX: -32, minZ: 0, maxZ: 16 },
    enclosure: 'fence',
    gate: { side: 'east', at: 8 },
  },
  {
    id: 'house-south-west',
    // A middle-class plot: deep front yard, the house, a well and garden behind.
    area: { minX: -36, maxX: -8, minZ: 22, maxZ: 45 },
    enclosure: 'chenkallu',
    gate: { side: 'north', at: -21 },
  },
  {
    id: 'house-south-east',
    area: { minX: 12, maxX: 28, minZ: 16.5, maxZ: 36 },
    enclosure: 'fence',
    gate: { side: 'north' },
  },
  {
    id: 'house-east',
    // The better-off family's plot is the largest in the kavala.
    area: { minX: 32, maxX: 58, minZ: 16.5, maxZ: 43.5 },
    enclosure: 'chenkallu',
    gate: { side: 'north', at: 45 },
  },
  // North of the canal.
  {
    id: 'house-north',
    area: { minX: -28, maxX: -12, minZ: -52, maxZ: -37 },
    enclosure: 'fence',
    gate: { side: 'south' },
  },
  {
    id: 'house-north-west',
    area: { minX: -48, maxX: -32, minZ: -52, maxZ: -37 },
    enclosure: 'fence',
    gate: { side: 'south' },
  },
  {
    id: 'school',
    area: { minX: 8, maxX: 50, minZ: -88, maxZ: -37 },
    enclosure: 'wall',
    gate: { side: 'west', at: -40 },
  },
  {
    id: 'temple',
    area: { minX: -34, maxX: -10, minZ: -86, maxZ: -62 },
    enclosure: 'wall',
    gate: { side: 'east', at: -74 },
  },
  {
    id: 'police-station',
    area: { minX: 8, maxX: 30, minZ: -112, maxZ: -92 },
    enclosure: 'wall',
    gate: { side: 'west', at: -102 },
  },
  {
    id: 'health-centre',
    area: { minX: 34, maxX: 54, minZ: -112, maxZ: -92 },
    enclosure: 'wall',
    gate: { side: 'south' },
  },
] as const satisfies readonly Compound[];

/** A house: a whitewashed box with its red-oxide veranda on the gate side. */
function house(id: string, area: Area, veranda: Side): [Building, Building] {
  const depth = 2;
  const verandas: Record<Side, Area> = {
    north: { ...area, minZ: area.minZ - depth, maxZ: area.minZ },
    south: { ...area, minZ: area.maxZ, maxZ: area.maxZ + depth },
    west: { ...area, minX: area.minX - depth, maxX: area.minX },
    east: { ...area, minX: area.maxX, maxX: area.maxX + depth },
  };
  return [
    { id, kind: 'house', label: 'House', area, height: 5 },
    {
      id: `${id}-veranda`,
      kind: 'veranda',
      area: verandas[veranda],
      height: 0.45,
    },
  ];
}

export const village = {
  bounds: WORLD_BOUNDS,
  roads: [
    // A narrow tarred village road with laterite shoulders, end to end.
    {
      id: 'main-road',
      label: 'Main road',
      area: { minX: 0, maxX: 4, minZ: -185, maxZ: 90 },
    },
  ],
  /** Laterite ground: lanes to the gates, the kavala and the yards. */
  paths: [
    // South of the canal.
    { id: 'kavala', area: { minX: -26, maxX: 0, minZ: 1.5, maxZ: 18 } },
    {
      id: 'house-west-lane',
      area: { minX: -32, maxX: -26, minZ: 7, maxZ: 9 },
    },
    {
      id: 'house-south-west-lane',
      area: { minX: -22, maxX: -20, minZ: 18, maxZ: 22 },
    },
    { id: 'shop-front', area: { minX: 4, maxX: 32, minZ: 9.2, maxZ: 11.6 } },
    { id: 'east-lane', area: { minX: 4, maxX: 46, minZ: 14.5, maxZ: 16.5 } },
    // Walks from each compound gate to the house, kept clear of the garden.
    {
      id: 'house-west-walk',
      area: { minX: -36, maxX: -32, minZ: 7.2, maxZ: 8.8 },
    },
    {
      id: 'house-south-west-walk',
      area: { minX: -21.8, maxX: -20.2, minZ: 22, maxZ: 28.6 },
    },
    {
      id: 'house-south-east-walk',
      area: { minX: 19.2, maxX: 20.8, minZ: 16.5, maxZ: 24 },
    },
    {
      id: 'house-east-walk',
      area: { minX: 44.2, maxX: 45.8, minZ: 16.5, maxZ: 21.4 },
    },
    {
      id: 'canal-path',
      area: { minX: 4, maxX: 60, minZ: -28.4, maxZ: -27.4 },
    },
    // North of the canal.
    {
      id: 'house-north-walk',
      area: { minX: -20.8, maxX: -19.2, minZ: -39, maxZ: -37 },
    },
    {
      id: 'house-north-west-walk',
      area: { minX: -40.8, maxX: -39.2, minZ: -39, maxZ: -37 },
    },
    {
      id: 'north-bank-lane',
      area: { minX: -50, maxX: 0, minZ: -36.8, maxZ: -35.2 },
    },
    {
      id: 'school-lane',
      area: { minX: 4, maxX: 8, minZ: -41.2, maxZ: -38.8 },
    },
    {
      id: 'temple-lane',
      area: { minX: -10, maxX: 0, minZ: -75.2, maxZ: -72.8 },
    },
    {
      id: 'health-centre-lane',
      area: { minX: 4, maxX: 54, minZ: -91.4, maxZ: -89.4 },
    },
    {
      id: 'police-lane',
      area: { minX: 4, maxX: 8, minZ: -103.2, maxZ: -100.8 },
    },
    {
      id: 'bus-stand-yard',
      area: { minX: -36, maxX: 0, minZ: -112, maxZ: -92 },
    },
    {
      id: 'west-bazaar',
      area: { minX: -32, maxX: 0, minZ: -117.4, maxZ: -114 },
    },
    {
      id: 'east-bazaar',
      area: { minX: 4, maxX: 36, minZ: -117.4, maxZ: -114 },
    },
    { id: 'godown-yard', area: { minX: -40, maxX: 0, minZ: -150, maxZ: -132 } },
    { id: 'factory-yard', area: { minX: 4, maxX: 44, minZ: -150, maxZ: -132 } },
  ],
  /** The canal, its water this far below the banks, and its bridge. */
  canal: {
    area: { minX: -100, maxX: 100, minZ: -33, maxZ: -29 },
    waterDepth: 0.9,
  },
  bridge: {
    deck: { minX: -0.2, maxX: 4.2, minZ: -33.6, maxZ: -28.4 },
    parapetHeight: 0.55,
    parapets: [
      { minX: -0.2, maxX: 0.1, minZ: -33.6, maxZ: -28.4 },
      { minX: 3.9, maxX: 4.2, minZ: -33.6, maxZ: -28.4 },
    ],
  },
  /** A temple pond (kulam) by the bus stand. */
  ponds: [{ minX: -58, maxX: -42, minZ: -130, maxZ: -106 }],
  /** Paddy fields sit lower than the road; bunds (varambu) are the footpaths. */
  paddy: {
    fields: [
      // Along the canal, east of the road.
      { minX: 8, maxX: 58, minZ: -27, maxZ: -6 },
      // The southern fields, either side of the road.
      { minX: -58, maxX: -8, minZ: 46, maxZ: 58 },
      { minX: 8, maxX: 58, minZ: 44, maxZ: 58 },
      // West of the temple.
      { minX: -58, maxX: -40, minZ: -96, maxZ: -58 },
    ],
    depth: 0.45,
    bundSpacing: 8,
    bundWidth: 0.45,
  },
  /** Banyans on laterite platforms: one at the kavala, one by the temple. */
  aaltharas: [
    {
      id: 'kavala-aalthara',
      label: 'Aalthara',
      centre: { x: -15, z: 10 },
      platformRadius: 3,
      platformHeight: 0.6,
      canopyRadius: 7,
      // Its laterite steps face the road.
      steps: { x: 1, z: 0 },
    },
    {
      id: 'temple-aalthara',
      label: 'Aalthara',
      centre: { x: -5, z: -66 },
      platformRadius: 3,
      platformHeight: 0.6,
      canopyRadius: 7,
      steps: { x: 1, z: 0 },
    },
  ],
  /** The bus stops on the kavala clearing; a post with a board marks it. */
  busStop: { label: 'Bus stop', post: { x: -1, z: 9, radius: 0.12 } },
  buildings: [
    // The kavala.
    {
      id: 'party-office',
      kind: 'party-office',
      label: 'Party office',
      area: { minX: 8, maxX: 14, minZ: 2, maxZ: 8 },
      height: 3.4,
    },
    {
      id: 'party-office-veranda',
      kind: 'veranda',
      area: { minX: 8, maxX: 14, minZ: 8, maxZ: 9 },
      height: 0.35,
    },
    {
      id: 'provision-shop',
      kind: 'provision-shop',
      label: 'Palacharakku kada',
      area: { minX: 20, maxX: 30, minZ: 2, maxZ: 8 },
      height: 3.2,
    },
    {
      id: 'provision-shop-veranda',
      kind: 'veranda',
      area: { minX: 20, maxX: 30, minZ: 8, maxZ: 9 },
      height: 0.35,
    },
    ...house('house-west', { minX: -46, maxX: -38, minZ: 4, maxZ: 10 }, 'east'),
    ...house(
      'house-south-west',
      { minX: -25, maxX: -17, minZ: 32, maxZ: 38 },
      'north',
    ),
    ...house(
      'house-south-east',
      { minX: 16, maxX: 24, minZ: 26, maxZ: 32 },
      'north',
    ),
    ...house('house-east', { minX: 41, maxX: 49, minZ: 26, maxZ: 32 }, 'north'),
    // Across the bridge.
    ...house(
      'house-north',
      { minX: -24, maxX: -16, minZ: -47, maxZ: -41 },
      'south',
    ),
    ...house(
      'house-north-west',
      { minX: -44, maxX: -36, minZ: -47, maxZ: -41 },
      'south',
    ),
    {
      id: 'school',
      kind: 'school',
      label: 'School',
      area: { minX: 14, maxX: 44, minZ: -48, maxZ: -41 },
      height: 4.5,
    },
    {
      id: 'school-wing',
      kind: 'school',
      area: { minX: 42, maxX: 48, minZ: -82, maxZ: -54 },
      height: 4.5,
    },
    {
      id: 'temple',
      kind: 'temple',
      label: 'Temple',
      area: { minX: -27, maxX: -17, minZ: -79, maxZ: -69 },
      height: 6,
    },
    {
      id: 'bus-stand',
      kind: 'bus-stand',
      label: 'Bus stand',
      area: { minX: -30, maxX: -10, minZ: -108, maxZ: -102 },
      height: 4,
    },
    {
      id: 'police-station',
      kind: 'police-station',
      label: 'Police station',
      area: { minX: 14, maxX: 26, minZ: -106, maxZ: -98 },
      height: 4.2,
    },
    {
      id: 'police-station-veranda',
      kind: 'veranda',
      area: { minX: 12, maxX: 14, minZ: -106, maxZ: -98 },
      height: 0.45,
    },
    {
      id: 'health-centre',
      kind: 'health-centre',
      label: 'Health centre',
      area: { minX: 38, maxX: 50, minZ: -106, maxZ: -98 },
      height: 4.2,
    },
    {
      id: 'health-centre-veranda',
      kind: 'veranda',
      area: { minX: 38, maxX: 50, minZ: -98, maxZ: -96.5 },
      height: 0.45,
    },
    {
      id: 'west-shops',
      kind: 'shop-row',
      label: 'Shops',
      area: { minX: -30, maxX: -4, minZ: -126, maxZ: -119 },
      height: 3.6,
    },
    {
      id: 'west-shops-veranda',
      kind: 'veranda',
      area: { minX: -30, maxX: -4, minZ: -119, maxZ: -117.4 },
      height: 0.35,
    },
    {
      id: 'east-shops',
      kind: 'shop-row',
      label: 'Shops',
      area: { minX: 8, maxX: 34, minZ: -126, maxZ: -119 },
      height: 3.6,
    },
    {
      id: 'east-shops-veranda',
      kind: 'veranda',
      area: { minX: 8, maxX: 34, minZ: -119, maxZ: -117.4 },
      height: 0.35,
    },
    {
      id: 'godown',
      kind: 'godown',
      label: 'Godown',
      area: { minX: -32, maxX: -12, minZ: -146, maxZ: -138 },
      height: 5,
    },
    {
      id: 'tile-factory',
      kind: 'factory',
      label: 'Tile factory',
      area: { minX: 14, maxX: 36, minZ: -148, maxZ: -138 },
      height: 6,
    },
    {
      id: 'tile-factory-chimney',
      kind: 'chimney',
      area: { minX: 38, maxX: 40, minZ: -144, maxZ: -142 },
      height: 16,
    },
  ] satisfies Building[],
  /** Each compound with its fence or wall as segments, a gap for the gate. */
  compounds: COMPOUNDS.map((compound): Compound & { segments: Area[] } => ({
    ...compound,
    segments: enclosureSegments(compound),
  })),
  compoundWalls: COMPOUNDS.flatMap(enclosureSegments),
  wells: [
    { x: -44, z: 13.5, radius: 0.6 },
    { x: 25.5, z: 33.5, radius: 0.6 },
    { x: -14.5, z: -49.5, radius: 0.6 },
    { x: -34.5, z: -49.5, radius: 0.6 },
  ],
  /** The school's laterite playground, inside its wall. */
  playground: { minX: 14, maxX: 38, minZ: -82, maxZ: -54 },
} as const;

/** The chayakada and the ground round it: kept clear of planting (first-locality owns its solids). */
export const CHAYAKADA_GROUNDS: Area = {
  minX: -10,
  maxX: 0,
  minZ: -9.5,
  maxZ: 3,
};

/** Short, fixed chenkallu boundary beyond the shop's west wall and plantain yard.
 * The rear gap leaves a 2.4 m route; the front remains completely open.
 */
export const CHENKALLU_SHOP_WALLS: readonly Area[] = [
  { minX: -8.9, maxX: -8.7, minZ: -9.3, maxZ: -3 },
  { minX: -8.9, maxX: -5.4, minZ: -9.3, maxZ: -9.1 },
  { minX: -3, maxX: -0.6, minZ: -9.3, maxZ: -9.1 },
];

/** A road's laterite shoulder each side of its tarmac (m). */
export const ROAD_SHOULDER = 0.5;

/** A road with its shoulders: wider across its length. */
export function shoulderedRoad(area: Area): Area {
  return area.maxX - area.minX < area.maxZ - area.minZ
    ? {
        ...area,
        minX: area.minX - ROAD_SHOULDER,
        maxX: area.maxX + ROAD_SHOULDER,
      }
    : {
        ...area,
        minZ: area.minZ - ROAD_SHOULDER,
        maxZ: area.maxZ + ROAD_SHOULDER,
      };
}

/**
 * An aalthara's laterite steps (art/source/environment/build_aalthara.py):
 * they run out this far from its wall, this wide.
 */
export const AALTHARA_STEPS = { reach: 0.96, width: 1 } as const;
/** The banyan's fused trunk, with the roots winding over it, stands this wide on its thara (m). */
export const AALTHARA_TRUNK_RADIUS = 1.05;

type Aalthara = (typeof village.aaltharas)[number];

/** Where a spot lies from an aalthara's middle: how far, and along and across its steps' way. */
function fromAalthara({ centre, steps }: Aalthara, spot: Spot) {
  const dx = spot.x - centre.x;
  const dz = spot.z - centre.z;
  return {
    away: Math.hypot(dx, dz),
    along: dx * steps.x + dz * steps.z,
    across: -dx * steps.z + dz * steps.x,
  };
}

/** The aalthara whose top (within its round wall) this spot is on, if any. */
export function aaltharaAt(spot: Spot): Aalthara | undefined {
  return village.aaltharas.find(
    (aalthara) => fromAalthara(aalthara, spot).away <= aalthara.platformRadius,
  );
}

/**
 * How high the ground is on an aalthara: its top, or partway up its steps
 * (a smooth climb, as on a house's flight); none off it.
 */
function aaltharaHeightAt(spot: Spot): number | undefined {
  for (const aalthara of village.aaltharas) {
    const { platformRadius, platformHeight } = aalthara;
    const { away, along, across } = fromAalthara(aalthara, spot);
    if (away <= platformRadius) return platformHeight;
    if (
      Math.abs(across) <= AALTHARA_STEPS.width / 2 &&
      along > 0 &&
      along <= platformRadius + AALTHARA_STEPS.reach
    )
      return (
        platformHeight *
        Math.min(1, 1 - (along - platformRadius) / AALTHARA_STEPS.reach)
      );
  }
  return undefined;
}

/**
 * Whether a person (`radius` m) here meets an aalthara's round wall: it
 * keeps those on the ground off its top and those on top from stepping off
 * the edge, except where its steps meet it. Someone already at the wall
 * (`from`) may always step back from it on their own side, so nobody left
 * standing at the rim is held there.
 */
function meetsAaltharaWall(spot: Spot, radius: number, from?: Spot): boolean {
  return village.aaltharas.some((aalthara) => {
    const { platformRadius } = aalthara;
    const { away, along, across } = fromAalthara(aalthara, spot);
    if (Math.abs(away - platformRadius) >= radius) return false;
    const atTheSteps =
      along > 0 && Math.abs(across) <= AALTHARA_STEPS.width / 2 - radius;
    if (atTheSteps) return false;
    if (!from) return true;
    const was = fromAalthara(aalthara, from).away - platformRadius;
    const now = away - platformRadius;
    const backFromIt =
      Math.sign(was) === Math.sign(now) && Math.abs(now) > Math.abs(was);
    return !backFromIt;
  });
}

/** The ground an aalthara's steps stand on, beside its round wall. */
export function aaltharaSteps({
  centre,
  platformRadius,
  steps,
}: {
  centre: Spot;
  platformRadius: number;
  steps: Spot;
}): Area {
  const across = { x: -steps.z, z: steps.x };
  const corners = [
    platformRadius,
    platformRadius + AALTHARA_STEPS.reach,
  ].flatMap((out) =>
    [-1, 1].map((side) => ({
      x:
        centre.x + steps.x * out + across.x * side * (AALTHARA_STEPS.width / 2),
      z:
        centre.z + steps.z * out + across.z * side * (AALTHARA_STEPS.width / 2),
    })),
  );
  return {
    minX: Math.min(...corners.map((corner) => corner.x)),
    maxX: Math.max(...corners.map((corner) => corner.x)),
    minZ: Math.min(...corners.map((corner) => corner.z)),
    maxZ: Math.max(...corners.map((corner) => corner.z)),
  };
}

export const PALM_TRUNK_RADIUS = 0.25;
export const PLANTAIN_CLUMP_RADIUS = 0.3;

/**
 * How the coconut palms and plantains are scattered. A seeded generator
 * places them, so every machine (server and clients) gets the same plants;
 * moving a building moves the plants round it. M7's plant registry will
 * freeze them with ids.
 */
const PLANTING = {
  seed: 1980,
  attempts: 9000,
  /** Palms grow this far past the walkable edge, so the village has a horizon. */
  horizon: 24,
  /** A clear walk along the world's edge, inside it. */
  edgeWalk: 3,
  palmSpacing: 8.5,
  /** House compounds are coconut gardens: palms stand closer there. */
  gardenPalmSpacing: 6,
  /** Includes the young palm crown and the well working area, beyond trunk collision. */
  palmWellClearance: 6,
  plantainSpacing: 3,
  /** Plantain clumps per square metre of a house compound (about one per 80 m²). */
  plantainsPerSquareMetre: 1 / 80,
  /** Space kept between a plant and each kind of thing. */
  clearance: {
    road: 1.6,
    path: 1,
    building: 2.2,
    enclosure: 0.8,
    water: 0.7,
    paddy: 0.4,
    well: 1.5,
    plantain: 2.5,
  },
} as const;

/** The shopkeeper's plantains, behind the chayakada (M7-S3 harvests them). */
const SHOPKEEPER_PLANTAINS: readonly Spot[] = [
  { x: -2.6, z: -6.8 },
  { x: -1.3, z: -8.1 },
  { x: -3.9, z: -8.3 },
];

const within = (spot: Spot, area: Area, margin = 0) =>
  spot.x > area.minX - margin &&
  spot.x < area.maxX + margin &&
  spot.z > area.minZ - margin &&
  spot.z < area.maxZ + margin;

/** Ground distance from a spot to an area (0 inside it). */
function distanceTo(spot: Spot, area: Area): number {
  const x = Math.max(area.minX, Math.min(area.maxX, spot.x));
  const z = Math.max(area.minZ, Math.min(area.maxZ, spot.z));
  return Math.hypot(spot.x - x, spot.z - z);
}

function touchesArea(spot: Spot, area: Area, radius: number): boolean {
  return distanceTo(spot, area) < radius;
}

/** A random spot in an area. */
const pickIn = (random: () => number, area: Area): Spot => ({
  x: area.minX + random() * (area.maxX - area.minX),
  z: area.minZ + random() * (area.maxZ - area.minZ),
});

/** An area grown by `margin` on every side. */
const grown = (area: Area, margin: number): Area => ({
  minX: area.minX - margin,
  maxX: area.maxX + margin,
  minZ: area.minZ - margin,
  maxZ: area.maxZ + margin,
});

const isNear = (spot: Spot, others: readonly Spot[], distance: number) =>
  others.some(
    (other) => Math.hypot(spot.x - other.x, spot.z - other.z) < distance,
  );

/** mulberry32: a small seeded generator in [0, 1). */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whether a plant may grow here: clear of roads, buildings, water, fields and open ground. */
function isPlantable(
  spot: Spot,
  wellClearance: number = PLANTING.clearance.well,
): boolean {
  const { clearance } = PLANTING;
  const keptClear: Array<[readonly Area[], number]> = [
    [village.roads.map((road) => road.area), clearance.road],
    [
      [
        ...village.paths.map((path) => path.area),
        village.playground,
        CHAYAKADA_GROUNDS,
      ],
      clearance.path,
    ],
    [village.buildings.map((building) => building.area), clearance.building],
    // Mature coconut trunks can lean over 3 m from their root. Keep that
    // reach clear of the new roof, not just the trunk's collision circle.
    [HOUSE_PLACEMENTS.map((house) => house.footprint), 4.2],
    [KIT_FOOTPRINTS, 4.2],
    [village.compoundWalls, clearance.enclosure],
    [[village.canal.area, ...village.ponds], clearance.water],
    [village.paddy.fields, clearance.paddy],
  ];
  if (
    keptClear.some(([areas, margin]) =>
      areas.some((area) => within(spot, area, margin)),
    )
  )
    return false;
  if (isNear(spot, [...village.wells, ...AUTHORED_WELLS], wellClearance))
    return false;
  // Nothing grows under a banyan's canopy.
  return !village.aaltharas.some(
    ({ centre, canopyRadius }) =>
      Math.hypot(spot.x - centre.x, spot.z - centre.z) < canopyRadius,
  );
}

/** Whether a spot is on the clear walk along the world's edge. */
function onEdgeWalk(spot: Spot): boolean {
  const inner = PLANTING.edgeWalk;
  const outer = { ...WORLD_BOUNDS };
  return (
    within(spot, outer, inner) &&
    !within(spot, {
      minX: outer.minX + inner,
      maxX: outer.maxX - inner,
      minZ: outer.minZ + inner,
      maxZ: outer.maxZ - inner,
    })
  );
}

/** Scatter the plants: the shopkeeper's, plantains and a palm garden in each house compound, then palms everywhere they fit. */
function plantVillage(): { palms: Spot[]; plantains: Spot[] } {
  const random = seededRandom(PLANTING.seed);
  const pick = (area: Area) => pickIn(random, area);
  const plantains: Spot[] = [...SHOPKEEPER_PLANTAINS];
  for (const compound of village.compounds) {
    if (compound.enclosure === 'wall') continue;
    const inside = {
      minX: compound.area.minX + 1,
      maxX: compound.area.maxX - 1,
      minZ: compound.area.minZ + 1,
      maxZ: compound.area.maxZ - 1,
    };
    const wanted = Math.round(
      (compound.area.maxX - compound.area.minX) *
        (compound.area.maxZ - compound.area.minZ) *
        PLANTING.plantainsPerSquareMetre,
    );
    let placed = 0;
    for (
      let attempt = 0;
      attempt < PLANTING.attempts && placed < wanted;
      attempt++
    ) {
      const spot = pick(inside);
      if (!isPlantable(spot)) continue;
      if (isNear(spot, plantains, PLANTING.plantainSpacing)) continue;
      plantains.push(spot);
      placed++;
    }
  }
  const scatter = grown(WORLD_BOUNDS, PLANTING.horizon);
  const palms: Spot[] = [];
  // First the gardens inside the house compounds, more closely planted.
  for (const compound of village.compounds) {
    if (compound.enclosure === 'wall') continue;
    for (let attempt = 0; attempt < PLANTING.attempts / 10; attempt++) {
      const spot = pick(compound.area);
      if (!isPlantable(spot, PLANTING.palmWellClearance)) continue;
      if (isNear(spot, palms, PLANTING.gardenPalmSpacing)) continue;
      if (isNear(spot, plantains, PLANTING.clearance.plantain)) continue;
      palms.push(spot);
    }
  }
  for (let attempt = 0; attempt < PLANTING.attempts; attempt++) {
    const spot = pick(scatter);
    if (!isPlantable(spot, PLANTING.palmWellClearance) || onEdgeWalk(spot))
      continue;
    if (isNear(spot, palms, PLANTING.palmSpacing)) continue;
    if (isNear(spot, plantains, PLANTING.clearance.plantain)) continue;
    palms.push(spot);
  }
  return { palms, plantains };
}

export type TreeKind = 'mango' | 'jackfruit' | 'arecanut';
export type ShrubKind = 'chembarathi' | 'thechi' | 'croton' | 'konginipoo';
export type GrassKind = 'green' | 'flowers' | 'dry' | 'tall' | 'pebbles';
/** A plant of some kind standing at a spot. */
export interface Planted<Kind extends string> extends Spot {
  kind: Kind;
}

/** How thick each tree's trunk is (m): what a passer-by bumps into. */
export const TREE_TRUNK_RADIUS: Readonly<Record<TreeKind, number>> = {
  mango: 0.35,
  jackfruit: 0.4,
  arecanut: 0.12,
};

/** Garden shrubs in a compound: each side of its fence keeps one kind, like a hedge. Thechi also grows wild. */
const COMPOUND_SHRUBS = ['chembarathi', 'thechi', 'croton'] as const;
/** House compounds keep their fruit trees in turn. */
const FRUIT_TREES = ['mango', 'jackfruit'] as const;

/**
 * How the M2-A4/A5 trees, shrubs and grass are scattered, on their own
 * seeded generator so the palms and plantains stay where they were.
 */
export const GREENERY = {
  seed: 1981,
  attempts: 6000,
  /** A mango or jackfruit crown spreads about this far from its trunk (m). */
  crownRadius: 4.3,
  /** Trunk to trunk between fruit trees (m): their crowns just meet. */
  fruitTreeSpacing: 9,
  /** Trunk to trunk from any palm, plantain or other tree (m). */
  trunkGap: 2.5,
  /** Fruit trees in each house compound, and along lanes and banks outside them. */
  compoundFruitTrees: 2,
  waysideFruitTrees: 26,
  /** A row of arecanut along each compound's back fence: this far inside it, this far apart. */
  arecanut: { inset: 1.6, spacing: 2.8 },
  shrub: {
    /** Shrubs are set this far apart, and from any trunk. */
    spacing: 1.5,
    trunkGap: 1,
    /** A garden shrub grows this far inside its fence (m). */
    fenceBand: { from: 0.7, to: 1.5 },
    /** Garden shrubs per metre of fence. */
    perFenceMetre: 1 / 3.5,
    /** Konginipoo crowds the waysides, within this of a road, lane or bank. */
    waysideReach: 4,
    waysideSpacing: 5,
    /** Low thechi bushes dot the open ground this far apart, up to this many. */
    meadowSpacing: 3,
    meadowBushes: 260,
  },
  grass: {
    /** One patch of ground cover in each cell of this size (m), jittered within it. */
    cell: 1.1,
    /** Swept yard (muttam) left bare round each house (m). */
    muttam: 2.5,
    /**
     * A patch stands this far back from a road's shoulder, a lane, a
     * building, water or a field, so none of its leaves reach over them (m).
     */
    edgeGap: 0.9,
    /** Keep the route clear while allowing low grass close to an edavazhi. */
    pathGap: 0.45,
    /** Sparse weeds occupy the outer rim, not the walkable middle, of broad clearings. */
    clearingRim: 1.8,
    clearingTuftShare: 0.22,
    clearingInteriorShare: 0.075,
    /** Tall grass grows this close to water and to fences and walls; dry grass by roads and lanes. */
    bankReach: 1.5,
    fenceReach: 0.8,
    roadReach: 2,
    /** Shares of the open ground that is dry, and that flowers. */
    dryShare: 0.15,
    flowerShare: 0.15,
    /** Share of the laterite lanes strewn with pebbles. */
    pebbleShare: 0.12,
    /** Clear ground round a well or a stone platform (m). */
    platformGap: 0.4,
    wellGap: 1.2,
  },
} as const;

/** The space inside a compound's enclosure, `inset` metres in. */
const inside = (area: Area, inset: number): Area => grown(area, -inset);

/** The side of a compound opposite its gate. */
const BACK: Record<Side, Side> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

/** How far a spot inside a compound is from each of its sides. */
function fenceDistances(spot: Spot, area: Area): Record<Side, number> {
  return {
    north: spot.z - area.minZ,
    south: area.maxZ - spot.z,
    west: spot.x - area.minX,
    east: area.maxX - spot.x,
  };
}

/** Points every `spacing` m along the side of `area` (`inset` m inside it). */
function along(area: Area, side: Side, inset: number, spacing: number): Spot[] {
  const row = inside(area, inset);
  const horizontal = side === 'north' || side === 'south';
  const from = horizontal ? row.minX : row.minZ;
  const to = horizontal ? row.maxX : row.maxZ;
  const fixed = {
    north: row.minZ,
    south: row.maxZ,
    west: row.minX,
    east: row.maxX,
  }[side];
  const spots: Spot[] = [];
  for (let at = from; at <= to; at += spacing)
    spots.push(horizontal ? { x: at, z: fixed } : { x: fixed, z: at });
  return spots;
}

/** Whether a tree crown spreading `crown` m stays clear of roofs. */
function crownClear(spot: Spot, crown: number): boolean {
  return (
    !HOUSE_PLACEMENTS.some((house) => within(spot, house.footprint, crown)) &&
    !KIT_FOOTPRINTS.some((plot) => within(spot, plot, crown)) &&
    !village.buildings.some((building) => within(spot, building.area, crown))
  );
}

/** Mango, jackfruit and arecanut; chembarathi, thechi and croton in the gardens, konginipoo on the waysides. */
function plantGreenery(
  palms: readonly Spot[],
  plantains: readonly Spot[],
): { trees: Planted<TreeKind>[]; shrubs: Planted<ShrubKind>[] } {
  const random = seededRandom(GREENERY.seed);
  const trees: Planted<TreeKind>[] = [];
  const trunks = () => [...palms, ...plantains, ...trees];
  const fruitTreeFits = (spot: Spot) =>
    isPlantable(spot) &&
    crownClear(spot, GREENERY.crownRadius) &&
    !isNear(spot, trunks(), GREENERY.trunkGap) &&
    !isNear(
      spot,
      trees.filter((tree) => tree.kind !== 'arecanut'),
      GREENERY.fruitTreeSpacing,
    );
  const gardens = village.compounds.filter(
    (compound) => compound.enclosure !== 'wall',
  );
  for (const compound of gardens) {
    for (const spot of along(
      compound.area,
      BACK[compound.gate.side],
      GREENERY.arecanut.inset,
      GREENERY.arecanut.spacing,
    ))
      if (
        isPlantable(spot) &&
        !isNear(spot, trunks(), GREENERY.shrub.trunkGap * 1.5)
      )
        trees.push({ ...spot, kind: 'arecanut' });
    let planted = 0;
    for (
      let attempt = 0;
      attempt < GREENERY.attempts / 10 && planted < GREENERY.compoundFruitTrees;
      attempt++
    ) {
      const spot = pickIn(random, inside(compound.area, 1));
      if (!fruitTreeFits(spot)) continue;
      const kind = FRUIT_TREES[planted % FRUIT_TREES.length] ?? 'mango';
      trees.push({ ...spot, kind });
      planted++;
    }
  }
  const scatter = grown(WORLD_BOUNDS, PLANTING.horizon);
  let wayside = 0;
  for (
    let attempt = 0;
    attempt < GREENERY.attempts && wayside < GREENERY.waysideFruitTrees;
    attempt++
  ) {
    const spot = pickIn(random, scatter);
    if (onEdgeWalk(spot) || !fruitTreeFits(spot)) continue;
    const kind = FRUIT_TREES[wayside % FRUIT_TREES.length] ?? 'mango';
    trees.push({ ...spot, kind });
    wayside++;
  }

  const shrubs: Planted<ShrubKind>[] = [];
  const shrubFits = (spot: Spot) =>
    isPlantable(spot) &&
    !isNear(spot, trunks(), GREENERY.shrub.trunkGap) &&
    !isNear(spot, shrubs, GREENERY.shrub.spacing);
  const { fenceBand } = GREENERY.shrub;
  gardens.forEach((compound, index) => {
    const { area } = compound;
    const wanted = Math.round(
      2 *
        (area.maxX - area.minX + area.maxZ - area.minZ) *
        GREENERY.shrub.perFenceMetre,
    );
    let placed = 0;
    for (
      let attempt = 0;
      attempt < GREENERY.attempts / 10 && placed < wanted;
      attempt++
    ) {
      const spot = pickIn(random, inside(area, fenceBand.from));
      const distances = fenceDistances(spot, area);
      const sides = (Object.keys(distances) as Side[]).filter(
        (side) => distances[side] < fenceBand.to,
      );
      const [side] = sides;
      if (!side || !shrubFits(spot)) continue;
      const sideIndex = (['north', 'east', 'south', 'west'] as const).indexOf(
        side,
      );
      const kind =
        COMPOUND_SHRUBS[(sideIndex + index) % COMPOUND_SHRUBS.length] ??
        'chembarathi';
      shrubs.push({ ...spot, kind });
      placed++;
    }
  });
  const waysides = [
    ...village.roads.map((road) => road.area),
    ...village.paths.map((path) => path.area),
    village.canal.area,
    ...village.ponds,
  ];
  for (let attempt = 0; attempt < GREENERY.attempts; attempt++) {
    const spot = pickIn(random, WORLD_BOUNDS);
    if (village.compounds.some((compound) => within(spot, compound.area)))
      continue;
    if (
      !waysides.some(
        (area) => distanceTo(spot, area) < GREENERY.shrub.waysideReach,
      )
    )
      continue;
    if (!shrubFits(spot) || isNear(spot, shrubs, GREENERY.shrub.waysideSpacing))
      continue;
    shrubs.push({ ...spot, kind: 'konginipoo' });
  }
  let meadow = 0;
  for (
    let attempt = 0;
    attempt < GREENERY.attempts && meadow < GREENERY.shrub.meadowBushes;
    attempt++
  ) {
    const spot = pickIn(random, WORLD_BOUNDS);
    if (village.compounds.some((compound) => within(spot, compound.area)))
      continue;
    if (!shrubFits(spot) || isNear(spot, shrubs, GREENERY.shrub.meadowSpacing))
      continue;
    shrubs.push({ ...spot, kind: 'thechi' });
    meadow++;
  }
  return { trees, shrubs };
}

/**
 * Every plant in the village, scattered from seeds so server and clients
 * agree. M2-A1: coconut palms through every garden, compound and bank; the
 * shopkeeper's plantains behind the chayakada and a few in each house
 * compound. M2-A4/A5: a mango and a jackfruit in each house compound, a row
 * of arecanut along its back fence, more fruit trees along lanes and banks;
 * flowering shrubs inside the fences, konginipoo on the waysides and low
 * thechi bushes across the open ground.
 */
export const villagePlanting: {
  readonly palms: readonly Spot[];
  readonly plantains: readonly Spot[];
  readonly trees: readonly Planted<TreeKind>[];
  readonly shrubs: readonly Planted<ShrubKind>[];
} = (() => {
  const { palms, plantains } = plantVillage();
  return { palms, plantains, ...plantGreenery(palms, plantains) };
})();

/** Fully clear ground, and the ordinary verge margin round each kind (m). */
function bareGround(): Array<[readonly Area[], number]> {
  return [
    [
      [
        ...village.roads.map((road) => shoulderedRoad(road.area)),
        village.playground,
        CHAYAKADA_GROUNDS,
        ...village.buildings.map((building) => building.area),
        village.canal.area,
        ...village.ponds,
        // The fields have their rice; their bunds stay bare earth.
        ...village.paddy.fields,
        ...village.aaltharas.map(aaltharaSteps),
      ],
      GREENERY.grass.edgeGap,
    ],
    [village.paths.map((path) => path.area), GREENERY.grass.pathGap],
    [HOUSE_PLACEMENTS.map((house) => house.footprint), GREENERY.grass.muttam],
    [KIT_FOOTPRINTS, GREENERY.grass.muttam],
  ];
}

/** Broad public clearings stay mostly swept earth, with scattered low plants. */
function clearingGrowthAt(spot: Spot): 'rim' | 'interior' | undefined {
  const { grass } = GREENERY;
  const clearings = [
    ...village.paths
      .map(({ area }) => area)
      .filter(
        (area) => Math.min(area.maxX - area.minX, area.maxZ - area.minZ) >= 8,
      ),
    village.playground,
  ];
  const clearing = clearings.find((area) => {
    if (!within(spot, area)) return false;
    const inset = Math.min(
      spot.x - area.minX,
      area.maxX - spot.x,
      spot.z - area.minZ,
      area.maxZ - spot.z,
    );
    return inset >= grass.pathGap;
  });
  if (!clearing) return undefined;
  const exclusions = [
    ...village.roads.map((road) => shoulderedRoad(road.area)),
    ...village.buildings.map(({ area }) => area),
    ...village.paddy.fields,
    ...village.ponds,
    village.canal.area,
    CHAYAKADA_GROUNDS,
  ];
  if (exclusions.some((area) => within(spot, area, grass.edgeGap)))
    return undefined;
  if (
    village.paths.some(
      ({ area }) => area !== clearing && within(spot, area, grass.pathGap),
    ) ||
    HOUSE_PLACEMENTS.some(({ footprint }) => within(spot, footprint, 2)) ||
    KIT_FOOTPRINTS.some((plot) => within(spot, plot, 2)) ||
    isNear(spot, [...village.wells, ...AUTHORED_WELLS], grass.wellGap) ||
    village.aaltharas.some(
      ({ centre, platformRadius }) =>
        Math.hypot(spot.x - centre.x, spot.z - centre.z) <
        platformRadius + grass.platformGap,
    )
  )
    return undefined;
  const inset = Math.min(
    spot.x - clearing.minX,
    clearing.maxX - spot.x,
    spot.z - clearing.minZ,
    clearing.maxZ - spot.z,
  );
  if (inset <= grass.clearingRim) return 'rim';
  return clearing === village.playground ? undefined : 'interior';
}

/** Whether ground cover grows here: open ground, not road, lane, yard, water or floor. */
function isGrassGround(
  spot: Spot,
  bare: ReadonlyArray<[readonly Area[], number]>,
): boolean {
  const { grass } = GREENERY;
  if (
    bare.some(([areas, margin]) =>
      areas.some((area) => within(spot, area, margin)),
    )
  )
    return false;
  if (isNear(spot, [...village.wells, ...AUTHORED_WELLS], grass.wellGap))
    return false;
  return !village.aaltharas.some(
    ({ centre, platformRadius }) =>
      Math.hypot(spot.x - centre.x, spot.z - centre.z) <
      platformRadius + grass.platformGap,
  );
}

/**
 * Ground cover over the open ground, a patch per cell, jittered: tall grass
 * by water, fences and walls, dry grass by roads and lanes and in patches,
 * low green clumps elsewhere, some starred with wildflowers; pebbles strew
 * the laterite lanes. Low plants interrupt broad swept clearings, most at the
 * rim and a few in their interiors; road and narrow-lane centres stay open.
 * Purely visual (people walk through it), so it is built on request, not at
 * load, and only by clients.
 */
export function villageGrass(): Planted<GrassKind>[] {
  const { grass } = GREENERY;
  const random = seededRandom(GREENERY.seed + 1);
  const area = grown(WORLD_BOUNDS, PLANTING.horizon);
  const bare = bareGround();
  const banks = [village.canal.area, ...village.ponds];
  const roadsides = [
    ...village.roads.map((road) => road.area),
    ...village.paths.map((path) => path.area),
  ];
  const near = (spot: Spot, areas: readonly Area[], reach: number) =>
    areas.some((each) => distanceTo(spot, each) < reach);
  const tufts: Planted<GrassKind>[] = [];
  for (let x = area.minX; x < area.maxX; x += grass.cell)
    for (let z = area.minZ; z < area.maxZ; z += grass.cell) {
      const spot = {
        x: x + random() * grass.cell,
        z: z + random() * grass.cell,
      };
      const share = random();
      if (!isGrassGround(spot, bare)) {
        // Lanes, though not the swept yard round a house.
        const onLane =
          village.paths.some((path) => within(spot, path.area)) &&
          !HOUSE_PLACEMENTS.some((house) =>
            within(spot, house.footprint, grass.muttam),
          ) &&
          !KIT_FOOTPRINTS.some((plot) => within(spot, plot, grass.muttam));
        if (onLane && share < grass.pebbleShare)
          tufts.push({ ...spot, kind: 'pebbles' });
        else if (share >= grass.pebbleShare) {
          const growth = clearingGrowthAt(spot);
          if (
            growth === 'rim' &&
            share < grass.pebbleShare + grass.clearingTuftShare
          )
            tufts.push({
              ...spot,
              kind:
                share < grass.pebbleShare + grass.clearingTuftShare / 2
                  ? 'green'
                  : 'dry',
            });
          else if (
            growth === 'interior' &&
            share < grass.pebbleShare + grass.clearingInteriorShare
          )
            tufts.push({ ...spot, kind: 'dry' });
        }
        continue;
      }
      const kind: GrassKind =
        near(spot, banks, grass.bankReach) ||
        near(spot, village.compoundWalls, grass.fenceReach)
          ? 'tall'
          : share < grass.dryShare || near(spot, roadsides, grass.roadReach)
            ? 'dry'
            : share < grass.dryShare + grass.flowerShare
              ? 'flowers'
              : 'green';
      tufts.push({ ...spot, kind });
    }
  return tufts;
}

/** The canal is water, except where the bridge spans it. */
const CANAL_SOLIDS: Area[] = [
  { ...village.canal.area, maxX: village.bridge.deck.minX },
  { ...village.canal.area, minX: village.bridge.deck.maxX },
];

const SOLID_BOXES: readonly Area[] = [
  ...village.buildings
    .filter(
      (building) =>
        !KIT_REPLACED.has(building.id) &&
        !HOUSE_PLACEMENTS.some(
          (house) =>
            building.id === house.id || building.id === `${house.id}-veranda`,
        ),
    )
    .map((building) => building.area),
  ...WELL_SOLIDS,
  ...village.compoundWalls,
  ...CHENKALLU_SHOP_WALLS,
  ...village.bridge.parapets,
];
/** The canal and the pond: solid, but for their kadavu. */
const WATER_SOLIDS: readonly Area[] = [...CANAL_SOLIDS, ...village.ponds];
const SOLID_ROUNDS: readonly Round[] = [
  ...village.aaltharas.map(({ centre }) => ({
    ...centre,
    radius: AALTHARA_TRUNK_RADIUS,
  })),
  village.busStop.post,
  ...village.wells,
  // A house's own well is solid by its parts (WELL_SOLIDS): the parapet,
  // pillars and washing stone, so its drawer can stand at the rope.
  ...villagePlanting.palms.map((at) => ({ ...at, radius: PALM_TRUNK_RADIUS })),
  ...villagePlanting.plantains.map((at) => ({
    ...at,
    radius: PLANTAIN_CLUMP_RADIUS,
  })),
  ...villagePlanting.trees.map((tree) => ({
    ...tree,
    radius: TREE_TRUNK_RADIUS[tree.kind],
  })),
];

/**
 * Whether a person (`radius` m) standing here overlaps anything in the
 * village outside the chayakada; stepping here `from` somewhere, a step
 * back from an aalthara's rim is allowed.
 */
export function isVillageSolid(
  spot: Spot,
  radius: number,
  from?: Spot,
): boolean {
  if (SOLID_BOXES.some((area) => touchesArea(spot, area, radius))) return true;
  if (
    !standsOnKadavu(spot, radius) &&
    WATER_SOLIDS.some((area) => touchesArea(spot, area, radius))
  )
    return true;
  if (meetsAaltharaWall(spot, radius, from)) return true;
  // Indoors a body is judged by its shoulders, not its feet: no arm or knee
  // through a wall, chair or cupboard.
  if (
    HOUSE_SOLIDS.some((area) =>
      touchesArea(spot, area, radius + HOUSE_BODY_MARGIN),
    )
  )
    return true;
  // The building kit's buildings, judged the same way.
  if (isKitSolid(spot, radius + HOUSE_BODY_MARGIN)) return true;
  return SOLID_ROUNDS.some(
    (round) =>
      Math.hypot(spot.x - round.x, spot.z - round.z) < round.radius + radius,
  );
}

/** How rice is transplanted: a patch of hills every `spacing` m in rows, clear of the bunds by `bundGap`. */
const PADDY = { spacing: 0.9, bundGap: 0.4 } as const;

/** Evenly spaced points from `from` to `to`, centred, `spacing` apart. */
function rowsBetween(from: number, to: number, spacing: number): number[] {
  if (to < from) return [];
  const count = Math.floor((to - from) / spacing) + 1;
  const start = from + (to - from - (count - 1) * spacing) / 2;
  return Array.from({ length: count }, (_, index) => start + index * spacing);
}

/** Rows across each bay of a field between its bunds, along one axis. */
function bayRows(from: number, to: number): number[] {
  const { bundSpacing, bundWidth } = village.paddy;
  const clear = bundWidth / 2 + PADDY.bundGap;
  const rows: number[] = [];
  for (let bay = from; bay < to - clear; bay += bundSpacing)
    rows.push(
      ...rowsBetween(
        bay + clear,
        Math.min(bay + bundSpacing, to) - clear,
        PADDY.spacing,
      ),
    );
  return rows;
}

/**
 * Rice in the paddy fields: a patch of hills at every point of a square grid
 * in each bay between the bunds, in straight rows as transplanted. Purely
 * visual, so built on request, only by clients.
 */
export function villagePaddy(): Spot[] {
  return village.paddy.fields.flatMap((field) => {
    const columns = bayRows(field.minX, field.maxX);
    const rows = bayRows(field.minZ, field.maxZ);
    return columns.flatMap((x) => rows.map((z) => ({ x, z })));
  });
}

/** Whether this spot is on a bund of `field` (or its edge), not down in the field. */
export function onBund(spot: Spot, field: Area): boolean {
  const { bundSpacing, bundWidth } = village.paddy;
  const half = bundWidth / 2;
  const nearLine = (value: number, origin: number, end: number) => {
    const offset = (value - origin) % bundSpacing;
    return offset < half || bundSpacing - offset < half || end - value < half;
  };
  return (
    nearLine(spot.x, field.minX, field.maxX) ||
    nearLine(spot.z, field.minZ, field.maxZ)
  );
}

/**
 * Height of the village ground here: the land, plus a house floor or the
 * aalthara; the paddy fields lie lower than their bunds.
 */
export function villageGroundHeightAt(spot: Spot): number {
  const land = landHeightAt(spot);
  const houseHeight = authoredHouseGroundHeightAt(spot);
  if (houseHeight !== undefined) return land + houseHeight;
  const kitHeight = kitGroundHeightAt(spot);
  if (kitHeight !== undefined) return land + kitHeight;
  const tharaHeight = aaltharaHeightAt(spot);
  if (tharaHeight !== undefined) return land + tharaHeight;
  const kadavuHeight = kadavuHeightAt(spot);
  if (kadavuHeight !== undefined) return land + kadavuHeight;
  const field = village.paddy.fields.find((each) => within(spot, each));
  return field && !onBund(spot, field) ? land - village.paddy.depth : land;
}

/** Keep a step inside the walkable village. */
export function clampToWorld(spot: Spot): Spot {
  return {
    x: Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, spot.x)),
    z: Math.max(WORLD_BOUNDS.minZ, Math.min(WORLD_BOUNDS.maxZ, spot.z)),
  };
}
