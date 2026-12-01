import {
  BARBER_SHOP,
  CASHEW_FACTORY_VILLAGE,
  CINEMA_VILLAGE,
  BUS_SHED,
  BUS_STAND,
  CHAYAKADA,
  COIR_SHED,
  EAST_SHOPS,
  GODOWN,
  HEALTH_CENTRE,
  POLICE_STATION,
  RATION_SHOP,
  RICE_MILL,
  SCHOOL,
  SCHOOL_WING,
  TEMPLE,
  TODDY_SHOP,
  VAYANASHALA,
  WEST_SHOPS,
  HOUSE_MIDDLE,
  HOUSE_POOR,
  HOUSE_UPPER,
  PALACHARAKKU_KADA,
  PARTY_OFFICE,
  TILE_FACTORY,
  layoutBuilding,
  placeBuilding,
  toBuilding,
  toVillage,
  turnDirection,
  type BuildingConfig,
  type Box,
  type PlacedBuilding,
  type QuarterTurn,
} from './buildings/index.js';
import { landHeightAt } from './land.js';

/**
 * The building kit's buildings in the village (docs/superpowers/specs/2026-11-06-building-kit-design.md, phase 5).
 * Each replaces a greybox of the same id in its existing compound or yard, so the compound's gate, terrace and lane
 * serve it. Here: where each stands, the solids a walker meets on its ground floor, its floor heights and front
 * steps, its door leaves and its shop planks. Upper storeys and stairs come in a later step.
 */

export interface KitSite {
  /** The greybox id it replaces (its veranda and chimney go with it). */
  id: string;
  config: BuildingConfig;
  x: number;
  z: number;
  turns: QuarterTurn;
  /** False for a new site on open land (no greybox to replace): its plot gets its own level flat. */
  replaces?: boolean;
  /** A new site beside an existing flat joins it at its level (`bazaar`, `works`), so the ground does not step between them. */
  joins?: 'bazaar' | 'works' | 'pond' | 'kavala';
}

/** The tile factory's chimney stands beside it here, where the greybox's stood, inside the factory yard. */
const VILLAGE_TILE_FACTORY: BuildingConfig = {
  ...TILE_FACTORY,
  fixtures: [
    ...(TILE_FACTORY.fixtures ?? []).filter((f) => f.kind !== 'chimney'),
    { kind: 'chimney', x: 12.5, z: 0, facing: 'front' },
  ],
};

/** A preset finished for its site: its walls' wash, its age, the paint on its doors (so no two look alike). */
const finish = (
  config: BuildingConfig,
  look: {
    wall?: Partial<BuildingConfig['wall']>;
    age?: number;
    trim?: number;
  },
): BuildingConfig => ({
  ...config,
  wall: { ...config.wall, ...look.wall },
  ...(look.age === undefined ? {} : { age: look.age }),
  ...(look.trim === undefined ? {} : { trim: look.trim }),
});

export const KIT_SITES: readonly KitSite[] = [
  {
    id: 'house-west',
    config: finish(HOUSE_MIDDLE, { age: 0.55, trim: 0x2f6b4a }),
    x: -42,
    z: 6.5,
    turns: 1,
  },
  {
    id: 'house-south-east',
    config: finish(HOUSE_UPPER, {
      wall: { colour: 0xeadfa6 },
      age: 0.35,
      trim: 0x3c5a7a,
    }),
    x: 20,
    z: 27,
    turns: 2,
  },
  {
    id: 'house-north',
    config: finish(HOUSE_POOR, { age: 0.75 }),
    x: -20,
    z: -44.5,
    turns: 0,
  },
  {
    id: 'house-north-west',
    // Plain laterite, never plastered: the commonest house of the time.
    config: finish(
      {
        ...HOUSE_MIDDLE,
        roof: { kind: 'tile-gable', pitch: 30, overhang: 0.75 },
      },
      { wall: { material: 'laterite' }, age: 0.65, trim: 0x5a3a24 },
    ),
    x: -41.5,
    z: -44.5,
    turns: 0,
  },
  {
    id: 'party-office',
    config: finish(PARTY_OFFICE, { age: 0.7, trim: 0x2f4f6b }),
    x: 11,
    z: 5,
    turns: 0,
  },
  {
    id: 'provision-shop',
    config: finish(PALACHARAKKU_KADA, { age: 0.6, trim: 0x3c5a7a }),
    x: 25,
    z: 5,
    turns: 0,
  },
  {
    id: 'tile-factory',
    config: VILLAGE_TILE_FACTORY,
    x: 25,
    z: -142,
    turns: 0,
  }, // Phase 6: the rest of the village's greyboxes.
  {
    id: 'school',
    config: finish(SCHOOL, { age: 0.6, trim: 0x2f6b4a }),
    x: 29,
    z: -43,
    turns: 2,
  },
  {
    id: 'school-wing',
    config: finish(SCHOOL_WING, { age: 0.45, trim: 0x2f6b4a }),
    x: 44.5,
    z: -68.5,
    turns: 3,
  },
  {
    id: 'police-station',
    config: finish(POLICE_STATION, { age: 0.5, trim: 0x5b4a2a }),
    x: 20,
    z: -102,
    turns: 3,
  },
  {
    id: 'health-centre',
    config: finish(HEALTH_CENTRE, { age: 0.45, trim: 0x3c6a8a }),
    x: 44,
    z: -102,
    turns: 0,
  },
  { id: 'godown', config: GODOWN, x: -22, z: -142, turns: 0 },
  { id: 'bus-stand', config: BUS_STAND, x: -20, z: -105, turns: 0 },
  {
    id: 'east-shops',
    config: finish(EAST_SHOPS, { age: 0.6, trim: 0x3c5a7a }),
    x: 21,
    z: -122.25,
    turns: 0,
  },
  {
    id: 'west-shops',
    config: finish(WEST_SHOPS, {
      wall: { colour: 0xe8c9bd },
      age: 0.75,
      trim: 0x2f6b4a,
    }),
    x: -17,
    z: -122.25,
    turns: 0,
  },
  { id: 'temple', config: TEMPLE, x: -23, z: -74, turns: 1 },
  // Phase 6: new buildings on open land, each on its own level flat. The church and the mosque moved out to
  // Vayalkara and Malayoram (big map, spec revision 1 item 7): one main place of worship per village.
  {
    id: 'rice-mill',
    config: finish(RICE_MILL, { age: 0.7 }),
    x: 41.75,
    z: -124.5,
    turns: 0,
    replaces: false,
    joins: 'bazaar',
  },
  {
    id: 'ration-shop',
    config: finish(RATION_SHOP, {
      wall: { material: 'colourwash', colour: 0xece0b0 },
      age: 0.6,
      trim: 0x2f6b4a,
    }),
    x: 52.25,
    z: -124,
    turns: 0,
    replaces: false,
    joins: 'bazaar',
  },
  {
    id: 'toddy-shop',
    config: TODDY_SHOP,
    x: -42.6,
    z: -101.4,
    turns: 0,
    replaces: false,
    joins: 'pond',
  },
  {
    id: 'coir-shed',
    config: COIR_SHED,
    x: 51,
    z: -141.5,
    turns: 3,
    replaces: false,
    joins: 'works',
  },
  {
    id: 'vayanashala',
    config: finish(VAYANASHALA, {
      wall: { material: 'colourwash', colour: 0xcfe0ec },
      age: 0.55,
      trim: 0x3c5a7a,
    }),
    x: -48,
    z: -141,
    turns: 1,
    replaces: false,
    joins: 'works',
  },
  {
    id: 'bus-shed',
    config: BUS_SHED,
    x: -52,
    z: -101.4,
    turns: 0,
    replaces: false,
    joins: 'pond',
  },
  // Village-sized versions where the ground allows (the full cinema and cashew factory do not fit).
  {
    id: 'cinema',
    config: finish(CINEMA_VILLAGE, { age: 0.55 }),
    x: -21,
    z: -5,
    turns: 1,
    replaces: false,
    joins: 'kavala',
  },
  {
    id: 'cashew-factory',
    config: CASHEW_FACTORY_VILLAGE,
    x: -7,
    z: -19,
    turns: 1,
    replaces: false,
  },
  {
    id: 'barber-shop',
    config: finish(BARBER_SHOP, { age: 0.5, trim: 0x8a2f2f }),
    x: -6.5,
    z: -45,
    turns: 1,
    replaces: false,
  },
];

/** Greybox buildings the kit replaces: each site's own, its veranda, the factory's chimney. */
export const KIT_REPLACED: ReadonlySet<string> = new Set(
  KIT_SITES.filter((site) => site.replaces !== false).flatMap((site) => [
    site.id,
    `${site.id}-veranda`,
    `${site.id}-chimney`,
  ]),
);

/** Clear ground kept round each building and its roof (m). */
const SETBACK = 1;

interface Built {
  site: KitSite;
  placed: PlacedBuilding;
}

/** Built once, without the land (so the village can read plots while it is itself being built). */
const BUILT: readonly Built[] = KIT_SITES.map((site) => ({
  site,
  placed: placeBuilding(layoutBuilding(site.config), {
    id: site.id,
    x: site.x,
    z: site.z,
    y: 0,
    turns: site.turns,
    setback: SETBACK,
  }),
}));

/** Each kit building's plot: building, roof, outdoor pieces and setback; plots never share ground. */
export const KIT_PLOTS = BUILT.map(({ placed }) => placed.plot);
/** The building with its roof and outdoor pieces, no setback: trees, palms and grass keep their own distance from this, as from the authored houses' footprints. */
export const KIT_FOOTPRINTS = KIT_PLOTS.map((plot) => ({
  minX: plot.minX + SETBACK,
  maxX: plot.maxX - SETBACK,
  minZ: plot.minZ + SETBACK,
  maxZ: plot.maxZ - SETBACK,
}));

/** The plots of the new sites on open land: each is levelled as its own flat (land.ts). */

/**
 * The plots of the new sites on open land: each is levelled (land.ts), as its own flat or as part of the flat it
 * joins.
 */
export const KIT_NEW_FLATS: readonly {
  id: string;
  area: { minX: number; maxX: number; minZ: number; maxZ: number };
  joins?: 'bazaar' | 'works' | 'pond' | 'kavala';
}[] = BUILT.filter(({ site }) => site.replaces === false).map(
  ({ site, placed }) => ({
    id: `kit-${site.id}`,
    area: placed.plot,
    ...(site.joins ? { joins: site.joins } : {}),
  }),
);

export const kitBuilding = (id: string): PlacedBuilding | undefined =>
  BUILT.find((b) => b.site.id === id)?.placed;
export const KIT_BUILDINGS: readonly PlacedBuilding[] = BUILT.map(
  (b) => b.placed,
);

/** The land the building stands on (its compound terrace or flat), at its middle. */
export const kitLand = (building: PlacedBuilding): number =>
  landHeightAt({ x: building.placement.x, z: building.placement.z });

const plinthOf = (b: PlacedBuilding) => b.layout.config.plinth;

/**
 * The solids a person on the ground floor meets (2D, as the village's other solids): everything between the
 * plinth's top and head height, but not what they stand on (plinth, steps) or what is overhead (slabs, an upper
 * storey, a roof). Shop planks are left to `planksBlockStep`, as they move.
 */
let groundSolids: { building: PlacedBuilding; boxes: Box[] }[] | undefined;
function kitGroundSolids() {
  groundSolids ??= KIT_BUILDINGS.map((building) => {
    const floor = plinthOf(building);
    return {
      building,
      boxes: building.solids.filter(
        (b) =>
          b.part !== 'plinth' &&
          b.part !== 'step' &&
          b.part !== 'sign' &&
          // A flight's treads are the stair rules' business (stepThroughKit), not walls.
          !(b.part === 'stair' && b.name.includes('-step')) &&
          b.minY < floor + 1.7 &&
          b.maxY > floor + 0.05,
      ),
    };
  });
  return groundSolids;
}

type PlanArea = { minX: number; maxX: number; minZ: number; maxZ: number };
const touches = (spot: { x: number; z: number }, b: PlanArea, radius: number) =>
  spot.x > b.minX - radius &&
  spot.x < b.maxX + radius &&
  spot.z > b.minZ - radius &&
  spot.z < b.maxZ + radius;

/** Whether someone `radius` m round, standing here, meets a kit building's wall, pillar or furniture. */
export function isKitSolid(
  spot: { x: number; z: number },
  radius: number,
): boolean {
  return kitGroundSolids().some(
    ({ building, boxes }) =>
      touches(spot, building.plot, 0) &&
      boxes.some((b) => touches(spot, b, radius)),
  );
}

/**
 * The height of a kit building's floor or front step here, above the land; undefined off its plinth and steps.
 * The front steps rise evenly along their run.
 */
export function kitGroundHeightAt(spot: {
  x: number;
  z: number;
}): number | undefined {
  for (const building of KIT_BUILDINGS) {
    const local = toBuilding(building.placement, spot);
    const plinth = building.layout.boxes.find((b) => b.name === 'plinth');
    if (!plinth) continue;
    if (
      local.x >= plinth.minX &&
      local.x <= plinth.maxX &&
      local.z >= plinth.minZ &&
      local.z <= plinth.maxZ
    )
      return plinth.maxY;
    const steps = building.layout.flights.find((f) => f.id === 'steps');
    if (!steps || steps.run === 0) continue;
    // In front of the plinth, on the flight: the steps run from their foot (start) back to the plinth's edge.
    const along =
      (local.x - steps.start.x) * steps.direction.x +
      (local.z - steps.start.z) * steps.direction.z;
    const across =
      (local.x - steps.start.x) * -steps.direction.z +
      (local.z - steps.start.z) * steps.direction.x;
    if (along >= 0 && along <= steps.run && Math.abs(across) <= steps.width / 2)
      return (
        steps.bottom +
        (steps.top - steps.bottom) * (along / (steps.run + steps.tread))
      );
  }
  return undefined;
}

/** A kit door leaf in the village: hinge, shut direction and width on the ground, its turn and the building's own rest. */
export interface KitLeaf {
  /** `place:leafId`, as door leaves are named in the village. */
  id: string;
  /** Its leaf id in the building's layout (for the view). */
  node: string;
  door: string;
  place: string;
  hinge: { x: number; z: number };
  width: number;
  shut: { x: number; z: number };
  turn: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** 0 on the ground floor, 1 upstairs (an upper storey or the cinema booth). */
  level: number;
}

/** Every door leaf, downstairs and up (window shutters stay at their windows, out of anyone's way). */
export const KIT_DOOR_LEAVES: readonly KitLeaf[] = KIT_BUILDINGS.flatMap(
  (building) => {
    const p = building.placement;
    const floor = plinthOf(building);
    return building.layout.leaves
      .filter((leaf) => leaf.kind === 'door')
      .map((leaf) => {
        const opening = building.layout.openings.find(
          (o) => o.id === leaf.opening,
        );
        // A door with no wall opening of its own (the cinema booth's) is bounded by its leaf shut.
        const end = {
          x: leaf.hinge.x + leaf.shut.x * leaf.width,
          z: leaf.hinge.z + leaf.shut.z * leaf.width,
        };
        const hole = opening?.hole ?? {
          minX: Math.min(leaf.hinge.x, end.x) - 0.1,
          maxX: Math.max(leaf.hinge.x, end.x) + 0.1,
          minZ: Math.min(leaf.hinge.z, end.z) - 0.1,
          maxZ: Math.max(leaf.hinge.z, end.z) + 0.1,
        };
        const a = toVillage(p, { x: hole.minX, z: hole.minZ });
        const b = toVillage(p, { x: hole.maxX, z: hole.maxZ });
        return {
          id: `${p.id}:${leaf.id}`,
          node: leaf.id,
          door: `${p.id}:${leaf.opening}`,
          place: p.id,
          hinge: toVillage(p, leaf.hinge),
          width: leaf.width,
          shut: turnDirection(p, leaf.shut),
          turn: leaf.turn,
          bounds: {
            minX: Math.min(a.x, b.x),
            maxX: Math.max(a.x, b.x),
            minZ: Math.min(a.z, b.z),
            maxZ: Math.max(a.z, b.z),
          },
          level: leaf.bottom > floor + 0.1 ? 1 : 0,
        };
      });
  },
);

/** Furniture lower than this above the floor (m) does not bound the indoor camera. */
const CAMERA_OVER = 1.5;

/**
 * The kit building whose walls someone here stands within, if any: its floor's height (the land plus its plinth) and
 * the solids of its ground storey, for the indoor camera.
 */
export function kitRoomAt(spot: {
  x: number;
  z: number;
}): { id: string; floor: number; solids: readonly Box[] } | undefined {
  for (const { building, boxes } of kitGroundSolids()) {
    const local = toBuilding(building.placement, spot);
    const { x: X, z: Z } = building.layout.half;
    if (Math.abs(local.x) < X && Math.abs(local.z) < Z)
      return {
        id: building.placement.id,
        floor: kitLand(building) + plinthOf(building),
        // The camera passes over tables and benches: only what stands taller than a look over them bounds it.
        solids: boxes.filter(
          (box) => box.maxY > plinthOf(building) + CAMERA_OVER,
        ),
      };
  }
  return undefined;
}

/** The solids of a building's storey (0 the ground, 1 upstairs), in the village: what a door leaf there swings against. */
export function kitSolidsOf(place: string, level = 0): readonly Box[] {
  if (level === 0)
    return (
      kitGroundSolids().find(({ building }) => building.placement.id === place)
        ?.boxes ?? []
    );
  const upper = KIT_UPPERS.find((each) => each.building.placement.id === place);
  if (!upper) return [];
  const { building } = upper;
  return building.solids.filter((_, i) => {
    const local = building.layout.boxes[i];
    return local !== undefined && upper.solids.includes(local);
  });
}

/** A shopfront in the village: its planks' slots and stack places on the ground, in number order. */
export interface KitShopfront {
  /** `place:openingId`. */
  id: string;
  place: string;
  slots: readonly Box[];
  stacks: readonly Box[];
}

export const KIT_SHOPFRONTS: readonly KitShopfront[] = KIT_BUILDINGS.flatMap(
  (building) => {
    const p = building.placement;
    const byOpening = new Map<string, { slots: Box[]; stacks: Box[] }>();
    for (const plank of building.layout.planks) {
      const entry = byOpening.get(plank.opening) ?? { slots: [], stacks: [] };
      const place = (b: Box): Box => {
        const a = toVillage(p, { x: b.minX, z: b.minZ });
        const c = toVillage(p, { x: b.maxX, z: b.maxZ });
        return {
          ...b,
          minX: Math.min(a.x, c.x),
          maxX: Math.max(a.x, c.x),
          minZ: Math.min(a.z, c.z),
          maxZ: Math.max(a.z, c.z),
        };
      };
      entry.slots.push(place(plank.slot));
      entry.stacks.push(place(plank.stack));
      byOpening.set(plank.opening, entry);
    }
    return [...byOpening].map(([opening, { slots, stacks }]) => ({
      id: `${p.id}:${opening}`,
      place: p.id,
      slots,
      stacks,
    }));
  },
);

/** How many of each shopfront's planks are out (stacked inside); those not listed are all in (shut). */
export type PlanksOut = Readonly<Record<string, number>>;

/**
 * Whether a step here (`radius` m round) meets a plank: one standing in its slot, or stacked inside. The
 * lowest-numbered come out first, so the first `out` are in the stack and the rest in their slots.
 */
export function planksBlockStep(
  spot: { x: number; z: number },
  radius: number,
  planksOut: PlanksOut | undefined,
): boolean {
  return KIT_SHOPFRONTS.some((shop) => {
    const out = planksOut?.[shop.id] ?? 0;
    return (
      shop.slots.some((slot, i) => i >= out && touches(spot, slot, radius)) ||
      shop.stacks.some((stack, i) => i < out && touches(spot, stack, radius))
    );
  });
}

// ---- Stairs and upper floors (phase 5, step 4) ----

/** A body keeps this far in from each side of a flight, clear of its rails (m). */
const CLIMBER_HALF_WIDTH = 0.22;
/** Added to a person's radius against upstairs walls and rails (m), as indoors on the ground floor. */
const UPSTAIRS_MARGIN = 0.06;

/** An upper floor reached by a flight: its height over the building's base, where one can stand, and what is solid there. */
interface KitUpper {
  building: PlacedBuilding;
  flight: PlacedBuilding['layout']['flights'][number];
  floor: number;
  floors: Box[];
  solids: Box[];
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** Every flight that leads to an upper floor (not the front steps): the upper house's outside stair, the cinema booth's. */
const KIT_UPPERS: readonly KitUpper[] = KIT_BUILDINGS.flatMap((building) =>
  building.layout.flights
    .filter((flight) => flight.id !== 'steps')
    .map((flight) => {
      const floor = flight.top;
      const boxes = building.layout.boxes;
      return {
        building,
        flight,
        floor,
        floors: boxes.filter(
          (b) =>
            (b.part === 'slab' || b.part === 'stair') && near(b.maxY, floor),
        ),
        solids: boxes.filter(
          (b) =>
            b.part !== 'plinth' &&
            b.part !== 'step' &&
            b.part !== 'slab' &&
            b.part !== 'sign' &&
            !(b.part === 'stair' && near(b.maxY, floor)) &&
            b.minY < floor + 1.7 &&
            b.maxY > floor + 0.05,
        ),
      };
    }),
);

interface OnKitFlight {
  upper: KitUpper;
  along: number;
  across: number;
}

function kitFlightOf(at: { x: number; z: number }): OnKitFlight | undefined {
  for (const upper of KIT_UPPERS) {
    const { flight } = upper;
    const local = toBuilding(upper.building.placement, at);
    const dx = local.x - flight.start.x;
    const dz = local.z - flight.start.z;
    const along = dx * flight.direction.x + dz * flight.direction.z;
    const across = -dx * flight.direction.z + dz * flight.direction.x;
    if (
      Math.abs(across) <= flight.width / 2 + 1 &&
      along > -1.5 &&
      along < flight.run + 1.5
    )
      return { upper, along, across };
  }
  return undefined;
}

const onKitFlight = (where: OnKitFlight) =>
  where.along >= 0 &&
  where.along <= where.upper.flight.run &&
  Math.abs(where.across) <= where.upper.flight.width / 2;

/** Whether someone `radius` m round can stand here on this upper floor: on its floor, clear of its walls and rails. */
function standsOnKitUpper(
  upper: KitUpper,
  at: { x: number; z: number },
  radius: number,
): boolean {
  const local = toBuilding(upper.building.placement, at);
  const inside = (b: Box) =>
    local.x >= b.minX &&
    local.x <= b.maxX &&
    local.z >= b.minZ &&
    local.z <= b.maxZ;
  if (!upper.floors.some(inside)) return false;
  return !upper.solids.some((b) => {
    const x = Math.max(b.minX, Math.min(b.maxX, local.x));
    const z = Math.max(b.minZ, Math.min(b.maxZ, local.z));
    return Math.hypot(local.x - x, local.z - z) < radius + UPSTAIRS_MARGIN;
  });
}

/** The kit upper floor someone here stands on (by its floors' plan), if any. */
const kitUpperAt = (at: { x: number; z: number }): KitUpper | undefined =>
  KIT_UPPERS.find((upper) => {
    const local = toBuilding(upper.building.placement, at);
    return upper.floors.some(
      (b) =>
        local.x >= b.minX &&
        local.x <= b.maxX &&
        local.z >= b.minZ &&
        local.z <= b.maxZ,
    );
  });

/**
 * A step on a kit building's stair or upper floor, as for the authored houses (house-placement.ts): a flight is
 * entered only at its foot (from the ground) or its top (from upstairs) and left only at its ends; upstairs one stays
 * on the floor. `decided` false where the kit has nothing to say (the ordinary rules apply).
 */
export function stepThroughKit(
  from: { x: number; z: number; level?: number },
  to: { x: number; z: number },
  radius: number,
): { level: number; decided: boolean } | 'blocked' {
  const level = from.level ?? 0;
  const before = kitFlightOf(from);
  const after = kitFlightOf(to);
  const wasOn = before !== undefined && onKitFlight(before);
  const isOn = after !== undefined && onKitFlight(after);
  if (isOn && after) {
    const beyond =
      Math.abs(after.across) -
      (after.upper.flight.width / 2 - CLIMBER_HALF_WIDTH);
    if (
      beyond > 0 &&
      !(wasOn && before && Math.abs(after.across) < Math.abs(before.across))
    )
      return 'blocked';
    if (wasOn) return { level, decided: true };
    if (!before) return 'blocked';
    const fromFoot = level === 0 && before.along < 0;
    const fromTop = level > 0 && before.along > before.upper.flight.run;
    return fromFoot || fromTop ? { level, decided: true } : 'blocked';
  }
  if (wasOn && before) {
    if (!after || Math.abs(after.across) > after.upper.flight.width / 2)
      return 'blocked';
    if (after.along < 0) return { level: 0, decided: false };
    return standsOnKitUpper(before.upper, to, radius)
      ? { level: 1, decided: true }
      : 'blocked';
  }
  // On the ground, keep a body's width clear of a flight's sides and underside.
  if (
    level === 0 &&
    after &&
    after.along > 0 &&
    after.along <= after.upper.flight.run &&
    Math.abs(after.across) < after.upper.flight.width / 2 + radius
  )
    return 'blocked';
  if (level > 0) {
    const upper = kitUpperAt(from);
    if (!upper) return { level, decided: false };
    return standsOnKitUpper(upper, to, radius)
      ? { level, decided: true }
      : 'blocked';
  }
  return { level: 0, decided: false };
}

/** Height of a kit stair or upper floor under someone, above the land, if the kit decides it. */
export function kitLevelHeightAt(at: {
  x: number;
  z: number;
  level?: number;
}): number | undefined {
  const where = kitFlightOf(at);
  if (where && onKitFlight(where)) {
    const { flight } = where.upper;
    // A smooth climb, as on the houses' stairs, so the camera does not jolt tread by tread.
    return (
      flight.bottom + ((flight.top - flight.bottom) * where.along) / flight.run
    );
  }
  if ((at.level ?? 0) > 0) return kitUpperAt(at)?.floor;
  return undefined;
}

/** A school bell in the village: where a hand strikes it. */
export interface KitBell {
  id: string;
  x: number;
  z: number;
}
export const KIT_BELLS: readonly KitBell[] = KIT_BUILDINGS.flatMap((building) =>
  building.layout.sockets
    .filter((socket) => socket.kind === 'bell')
    .map((socket) => ({
      id: `${building.placement.id}:${socket.id}`,
      ...toVillage(building.placement, socket),
    })),
);
/** Ground distance within which a hand can strike a bell (m). */
export const BELL_REACH = 1.2;
export const bellNear = (spot: { x: number; z: number }): KitBell | undefined =>
  KIT_BELLS.find(
    (bell) => Math.hypot(spot.x - bell.x, spot.z - bell.z) < BELL_REACH,
  );

/** Seconds to lift one plank out and stand it inside, or put it back. */
export const PLANK_SECONDS = 0.9;

/** Ground distance from a shopfront's middle within which a person can work its planks (m). */
export const PLANK_REACH = 1.6;

/** The middle of a shopfront's planks and half its width (m). */
function shopfrontMiddle(shop: KitShopfront) {
  const xs = shop.slots.flatMap((s) => [s.minX, s.maxX]);
  const zs = shop.slots.flatMap((s) => [s.minZ, s.maxZ]);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    z: (Math.min(...zs) + Math.max(...zs)) / 2,
    half:
      Math.max(
        Math.max(...xs) - Math.min(...xs),
        Math.max(...zs) - Math.min(...zs),
      ) / 2,
  };
}

/** Ground distance from the shopfront's middle. */
export function shopfrontDistance(
  spot: { x: number; z: number },
  shop: KitShopfront,
): number {
  const m = shopfrontMiddle(shop);
  return Math.hypot(spot.x - m.x, spot.z - m.z);
}

/** The shopfront whose planks a hand here can work, if any: within its half-width and `PLANK_REACH` of its middle. */
export function shopfrontNear(spot: {
  x: number;
  z: number;
}): KitShopfront | undefined {
  return KIT_SHOPFRONTS.find(
    (shop) =>
      shopfrontDistance(spot, shop) < shopfrontMiddle(shop).half + PLANK_REACH,
  );
}

/** A shopfront by its id. */
export const shopfrontById = (id: string): KitShopfront | undefined =>
  KIT_SHOPFRONTS.find((shop) => shop.id === id);

/** The chayakada preset is not placed: the village has its authored chayakada. Exported for the stage only. */
export const KIT_UNPLACED_PRESETS = [CHAYAKADA] as const;
