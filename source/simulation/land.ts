import { CHAYAKADA_GROUNDS, village, type Area, type Spot } from './village.js';
import { KIT_NEW_FLATS } from './kit-village.js';

/**
 * The village's land: a midland Kerala slope falling to the canal and the
 * paddy, rolling gently, with a few laterite mounds; a level kavala; level
 * compounds standing on terraces behind laterite faces. Every world height
 * is this land plus a local height (a house floor, a stair, the aalthara),
 * so anything standing on a level stretch keeps its own maths. The same on
 * server and client: pure, deterministic, built lazily (village.ts imports
 * this file, so nothing here may read `village` at load).
 * Brief: art/records/m8-midland-terrain-paddy.md.
 */

const DEGREES = Math.PI / 180;
/** The walkable packed-earth bank joining the main road to the east paddy. */
const EAST_PADDY_ACCESS = { edgeBlend: 4 } as const;

/** The land is defined over the whole drawn ground (the greybox's extent). */
export const LAND_EXTENT: Area = { minX: -90, maxX: 90, minZ: -185, maxZ: 90 };

export interface Mound extends Spot {
  /** Its foot is this far from its middle, and it stands this high (m). */
  radius: number;
  height: number;
  /** Cut away beyond `at` × radius from its middle, `towards` this way: a red laterite face. */
  cut: { towards: Spot; at: number };
}

export const LAND = {
  /** The kavala's middle (on a grid node): the land is shifted so it stands at exactly 0. */
  kavalaCentre: { x: -13, z: 10 },
  /** The valley: this low at the canal, paddy and pond, rising this much over this distance (m). */
  valley: { floor: -1.4, rise: 2.6, reach: 32 },
  /** Gentle roll over open ground: two crossed waves (radians per metre), this high at most (m). */
  roll: {
    amplitude: 0.3,
    waves: [
      { x: 1 / 23, z: 1 / 31, share: 0.6 },
      { x: -1 / 41, z: 1 / 17, share: 0.4 },
    ],
  },
  mounds: [
    // West of the kavala, its cut facing the houses to the south.
    {
      x: -42,
      z: -14,
      radius: 8,
      height: 2.2,
      cut: { towards: { x: 0, z: 1 }, at: 0.35 },
    },
    // East of the provision shop, its cut facing the kavala.
    {
      x: 46,
      z: 4,
      radius: 7,
      height: 1.8,
      cut: { towards: { x: -1, z: 0 }, at: 0.3 },
    },
  ] satisfies readonly Mound[],
  /** Level stretches blend into the land round them over these widths (m). */
  blend: {
    kavala: 6,
    group: 4,
    lowland: 3,
    way: 1.5,
    roadside: 6,
    canal: 3,
    kit: 1,
  },
  /** Levels are rounded to this step (m), so neighbouring flats line up. */
  levelStep: 0.05,
  /** A road or path is graded by averaging the base over ±window along it (m), sampled every `sample` m. */
  way: { window: 10, sample: 0.5 },
  /** Each compound's terrace stands this far above the highest land along its edge (m). */
  compoundRise: {
    'house-west': 0.8,
    'house-south-west': 1.0,
    'house-south-east': 0.7,
    'house-east': 1.2,
    'house-north': 0.6,
    'house-north-west': 0.8,
    school: 0.5,
    temple: 1.0,
    'police-station': 0.6,
    'health-centre': 0.5,
  },
  /** Laterite steps cut inward from each compound gate: tread depth, tallest rise, width (m). */
  steps: { tread: 0.3, rise: 0.18, width: 2 },
  /** Faces lower than this (m) are not drawn. */
  faceLeast: 0.05,
  /** Faces are drawn and sampled every this far along an edge (m). */
  faceSample: 0.5,
  /** The base is sampled on a grid this fine (m). */
  grid: 0.5,
  /** Steep packed-earth banks can be climbed slowly; cut faces remain impassable. */
  steepest: Math.tan(37 * DEGREES),
} as const;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
export const smoothstep = (from: number, to: number, value: number) => {
  const share = clamp((value - from) / (to - from), 0, 1);
  return share * share * (3 - 2 * share);
};
export const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;

/** How far a spot lies outside an area, on the ground (0 inside it). */
export function distanceToArea(spot: Spot, area: Area): number {
  return Math.hypot(
    Math.max(area.minX - spot.x, 0, spot.x - area.maxX),
    Math.max(area.minZ - spot.z, 0, spot.z - area.maxZ),
  );
}

/**
 * The low ground the valley falls to: the canal and the paddy. A temple
 * pond (kulam) is not low ground: it is a tank dug into level ground, its
 * rim at the land round it, steps leading down to its water.
 */
function lowlands(): Area[] {
  return [village.canal.area, ...village.paddy.fields];
}

function moundLift(mound: Mound, spot: Spot): number {
  const dx = spot.x - mound.x;
  const dz = spot.z - mound.z;
  const out = Math.hypot(dx, dz);
  if (out >= mound.radius) return 0;
  const along =
    (dx * mound.cut.towards.x + dz * mound.cut.towards.z) / mound.radius;
  if (along > mound.cut.at) return 0;
  return mound.height * (1 - smoothstep(0, mound.radius, out));
}

/** The base before it is shifted to put the kavala at 0. */
function rawBase(spot: Spot, low: readonly Area[]): number {
  const near = Math.min(...low.map((area) => distanceToArea(spot, area)));
  const { floor, rise, reach } = LAND.valley;
  const roll = LAND.roll.waves.reduce(
    (sum, wave) =>
      sum + wave.share * Math.sin(spot.x * wave.x + spot.z * wave.z),
    0,
  );
  return (
    floor +
    rise * smoothstep(0, reach, near) +
    LAND.roll.amplitude * roll +
    LAND.mounds.reduce((sum, mound) => sum + moundLift(mound, spot), 0)
  );
}

interface Grid {
  columns: number;
  rows: number;
  heights: Float32Array;
}
let grid: Grid | undefined;

function baseGrid(): Grid {
  if (grid) return grid;
  const { minX, maxX, minZ, maxZ } = LAND_EXTENT;
  const columns = Math.round((maxX - minX) / LAND.grid) + 1;
  const rows = Math.round((maxZ - minZ) / LAND.grid) + 1;
  const low = lowlands();
  const shift = -rawBase(LAND.kavalaCentre, low);
  const heights = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row += 1)
    for (let column = 0; column < columns; column += 1)
      heights[row * columns + column] =
        rawBase(
          { x: minX + column * LAND.grid, z: minZ + row * LAND.grid },
          low,
        ) + shift;
  grid = { columns, rows, heights };
  return grid;
}

/** The bare base here: valley, roll and mounds, read from the grid. */
export function baseHeightAt(spot: Spot): number {
  const { columns, rows, heights } = baseGrid();
  const fx = clamp((spot.x - LAND_EXTENT.minX) / LAND.grid, 0, columns - 1);
  const fz = clamp((spot.z - LAND_EXTENT.minZ) / LAND.grid, 0, rows - 1);
  const column = Math.min(Math.floor(fx), columns - 2);
  const row = Math.min(Math.floor(fz), rows - 2);
  const sx = fx - column;
  const sz = fz - row;
  const at = (c: number, r: number) => heights[r * columns + c] ?? 0;
  return mix(
    mix(at(column, row), at(column + 1, row), sx),
    mix(at(column, row + 1), at(column + 1, row + 1), sx),
    sz,
  );
}

type CompoundId = keyof typeof LAND.compoundRise;
const isCompoundId = (id: string): id is CompoundId => id in LAND.compoundRise;

const roundLevel = (height: number) =>
  Math.round(height / LAND.levelStep) * LAND.levelStep;
const within = (spot: Spot, area: Area) =>
  spot.x >= area.minX &&
  spot.x <= area.maxX &&
  spot.z >= area.minZ &&
  spot.z <= area.maxZ;
const centreOf = (areas: readonly Area[]): Spot => {
  const minX = Math.min(...areas.map((area) => area.minX));
  const maxX = Math.max(...areas.map((area) => area.maxX));
  const minZ = Math.min(...areas.map((area) => area.minZ));
  const maxZ = Math.max(...areas.map((area) => area.maxZ));
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
};
/** Points every `step` m round an area's edge. */
function edgePoints(area: Area, step: number): Spot[] {
  const points: Spot[] = [];
  for (let x = area.minX; x <= area.maxX; x += step)
    points.push({ x, z: area.minZ }, { x, z: area.maxZ });
  for (let z = area.minZ; z <= area.maxZ; z += step)
    points.push({ x: area.minX, z }, { x: area.maxX, z });
  return points;
}

// Graded ways: roads, lanes and the canal, levelled along their length.

interface Way {
  area: Area;
  /** Along x or along z: its longer side. */
  axis: 'x' | 'z';
  blend: number;
  /** Graded level every `LAND.way.sample` m from the way's start. */
  levels: Float32Array;
}
let ways: Way[] | undefined;

function makeWay(area: Area, blend: number): Way {
  const { window, sample } = LAND.way;
  const axis = area.maxX - area.minX >= area.maxZ - area.minZ ? 'x' : 'z';
  const from = axis === 'x' ? area.minX : area.minZ;
  const to = axis === 'x' ? area.maxX : area.maxZ;
  const across =
    axis === 'x' ? (area.minZ + area.maxZ) / 2 : (area.minX + area.maxX) / 2;
  const count = Math.floor((to - from) / sample) + 1;
  const levels = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    const at = from + index * sample;
    let sum = 0;
    let taken = 0;
    for (let offset = -window; offset <= window; offset += 1) {
      const along = clamp(at + offset, from, to);
      sum += baseHeightAt(
        axis === 'x' ? { x: along, z: across } : { x: across, z: along },
      );
      taken += 1;
    }
    levels[index] = sum / taken;
  }
  return { area, axis, blend, levels };
}

function allWays(): Way[] {
  if (ways) return ways;
  ways = [
    ...village.roads.map((road) => makeWay(road.area, LAND.blend.way)),
    ...village.paths.map((path) => makeWay(path.area, LAND.blend.way)),
    makeWay(village.canal.area, LAND.blend.canal),
  ];
  return ways;
}

function wayLevel(way: Way, spot: Spot): number {
  const from = way.axis === 'x' ? way.area.minX : way.area.minZ;
  const along = way.axis === 'x' ? spot.x : spot.z;
  const index = clamp(
    (along - from) / LAND.way.sample,
    0,
    way.levels.length - 1,
  );
  const low = Math.floor(index);
  const high = Math.min(low + 1, way.levels.length - 1);
  return mix(way.levels[low] ?? 0, way.levels[high] ?? 0, index - low);
}

/** The base with every way graded into it. */
function gradedAt(spot: Spot): number {
  let height = baseHeightAt(spot);
  for (const way of allWays()) {
    const out = distanceToArea(spot, way.area);
    if (out >= way.blend) continue;
    height = mix(wayLevel(way, spot), height, smoothstep(0, way.blend, out));
  }
  return height;
}

// Flats: groups of areas held at one level, blending into the land round them.

interface Flat {
  id: string;
  areas: readonly Area[];
  level: number;
  blend: number;
}
let flats: Flat[] | undefined;

const buildingAreas = (...ids: string[]) =>
  village.buildings
    .filter((building) => ids.includes(building.id))
    .map((building) => building.area);
const pathAreas = (...ids: string[]) =>
  village.paths
    .filter((path) => ids.includes(path.id))
    .map((path) => path.area);

function allFlats(): Flat[] {
  if (flats) return flats;
  const { post } = village.busStop;
  const group = (id: string, areas: Area[]): Flat => ({
    id,
    areas,
    level: roundLevel(gradedAt(centreOf(areas))),
    blend: LAND.blend.group,
  });
  const lowland = (id: string, area: Area): Flat => ({
    id,
    areas: [area],
    level: roundLevel(Math.min(...edgePoints(area, 1).map(gradedAt))),
    blend: LAND.blend.lowland,
  });
  flats = [
    {
      id: 'kavala',
      areas: [
        ...pathAreas('kavala', 'shop-front'),
        CHAYAKADA_GROUNDS,
        ...buildingAreas(
          'party-office',
          'party-office-veranda',
          'provision-shop',
          'provision-shop-veranda',
        ),
        {
          minX: post.x - 1,
          maxX: post.x + 1,
          minZ: post.z - 1,
          maxZ: post.z + 1,
        },
      ],
      level: 0,
      blend: LAND.blend.kavala,
    },
    group('bazaar', [
      ...pathAreas('bus-stand-yard', 'west-bazaar', 'east-bazaar'),
      ...buildingAreas(
        'bus-stand',
        'west-shops',
        'west-shops-veranda',
        'east-shops',
        'east-shops-veranda',
      ),
    ]),
    group('works', [
      ...pathAreas('godown-yard', 'factory-yard'),
      ...buildingAreas('godown', 'tile-factory', 'tile-factory-chimney'),
    ]),
    // An aalthara out on its own gets a level clearing (the kavala's is in the kavala).
    ...village.aaltharas
      .filter(
        (aalthara) =>
          !village.paths.some((path) => within(aalthara.centre, path.area)),
      )
      .map((aalthara) => {
        const half = aalthara.platformRadius + LAND.blend.group;
        return group(aalthara.id, [
          {
            minX: aalthara.centre.x - half,
            maxX: aalthara.centre.x + half,
            minZ: aalthara.centre.z - half,
            maxZ: aalthara.centre.z + half,
          },
        ]);
      }),
    ...village.paddy.fields.map((field, index) =>
      lowland(`paddy-${index}`, field),
    ),
    // A pond's rim is the level ground it is dug into.
    ...village.ponds.map((pond, index) => group(`pond-${index}`, [pond])),
    // The building kit's new plots on open land, each levelled (kit-village.ts).
  ];
  // The building kit's new plots (kit-village.ts): each levelled, at the level of the flat it joins or its own, with
  // a narrow blend so it does not tilt the paddy or the flats round it.
  const levelOf = (id: string) => flats?.find((flat) => flat.id === id)?.level;
  flats.push(
    ...KIT_NEW_FLATS.map(({ id, area, joins }) => ({
      id,
      areas: [area],
      level:
        (joins ? levelOf(joins === 'pond' ? 'pond-0' : joins) : undefined) ??
        roundLevel(gradedAt(centreOf([area]))),
      blend: LAND.blend.kit,
    })),
  );
  return flats;
}

/** A flat that meets a road fixes its longitudinal grade, not just one edge. */
function roadLevelAt(road: Way, spot: Spot): number {
  const grade = wayLevel(road, spot);
  let closest = Infinity;
  let meetingLevel = grade;
  for (const flat of allFlats())
    for (const area of flat.areas) {
      const acrossGap =
        road.axis === 'z'
          ? Math.max(area.minX - road.area.maxX, road.area.minX - area.maxX, 0)
          : Math.max(area.minZ - road.area.maxZ, road.area.minZ - area.maxZ, 0);
      if (acrossGap > 1e-6) continue;
      const alongGap =
        road.axis === 'z'
          ? Math.max(area.minZ - spot.z, spot.z - area.maxZ, 0)
          : Math.max(area.minX - spot.x, spot.x - area.maxX, 0);
      if (alongGap < closest) {
        closest = alongGap;
        meetingLevel = flat.level;
      }
    }
  return Number.isFinite(closest)
    ? mix(meetingLevel, grade, smoothstep(0, LAND.way.window * 1.2, closest))
    : grade;
}

/** The land before the compounds are raised: ways graded, flats levelled. */
function openLandAt(spot: Spot): number {
  let height = gradedAt(spot);
  for (const flat of allFlats()) {
    const out = Math.min(
      ...flat.areas.map((area) => distanceToArea(spot, area)),
    );
    if (out >= flat.blend) continue;
    height = mix(flat.level, height, smoothstep(0, flat.blend, out));
  }
  // A flat can hold one side of a road while a later path or lowland pulls
  // down the other. Restore one shared cross-section after all overlaps,
  // blending the roadside into the surrounding ground over a walkable apron.
  if (
    (distanceToArea(spot, village.canal.area) > 0 ||
      within(spot, village.bridge.deck)) &&
    !allFlats().some((flat) => flat.areas.some((area) => within(spot, area)))
  )
    for (const road of allWays().slice(0, village.roads.length)) {
      const out = distanceToArea(spot, road.area);
      if (out >= LAND.blend.roadside) continue;
      height = mix(
        roadLevelAt(road, spot),
        height,
        smoothstep(0, LAND.blend.roadside, out),
      );
    }
  // The road's level and the paddy's level must meet through one continuous
  // bank. The generic roadside blend otherwise ends abruptly at the field's
  // rectangular edge and leaves an invisible, impassable step beside the shop.
  const road = allWays().find((way) =>
    village.roads.some(
      (entry) => entry.id === 'main-road' && entry.area === way.area,
    ),
  );
  const field = village.paddy.fields[0];
  const fieldFlat = allFlats().find((flat) => flat.id === 'paddy-0');
  if (road && field && fieldFlat && spot.x >= road.area.maxX) {
    const { edgeBlend } = EAST_PADDY_ACCESS;
    if (spot.x <= field.maxX + edgeBlend) {
      const across = clamp(
        (spot.x - road.area.maxX) / (field.minX - road.area.maxX),
        0,
        1,
      );
      const along =
        smoothstep(field.minZ - edgeBlend, field.minZ, spot.z) *
        (1 - smoothstep(field.maxZ, field.maxZ + edgeBlend, spot.z));
      const farEdge =
        1 - smoothstep(field.maxX, field.maxX + edgeBlend, spot.x);
      const bank = mix(roadLevelAt(road, spot), fieldFlat.level, across);
      height = mix(height, bank, along * farEdge);
    }
  }
  return height;
}

// Compounds: level terraces cut into the slope, standing above their lane
// at the gate; a laterite face wherever the land outside is higher or lower;
// steps in from the gate.

export interface Terrace {
  id: CompoundId;
  area: Area;
  level: number;
  /** The open land just outside its gate: the lane it rises above (m). */
  lane: number;
}
export interface Steps {
  compound: CompoundId;
  /** The flight's footprint, inside the compound. */
  area: Area;
  /** Which way it climbs (unit, on the ground). */
  up: Spot;
  bottom: number;
  top: number;
  rise: number;
  count: number;
}
export interface Face {
  compound: CompoundId | 'mound';
  /** One stretch of face: from `from` to `to` on the ground, `bottom` up to `top` (m). */
  from: Spot;
  to: Spot;
  bottom: number;
  top: number;
}
let terraces: Terrace[] | undefined;
let flights: Steps[] | undefined;

/** The way each gate side climbs into its compound. */
const INWARD = {
  north: { x: 0, z: 1 },
  south: { x: 0, z: -1 },
  west: { x: 1, z: 0 },
  east: { x: -1, z: 0 },
} as const;

/** Where a compound's gate is on its edge, and which way is in. */
function gateOf(compound: (typeof village.compounds)[number]): {
  edge: Spot;
  up: Spot;
} {
  const { area, gate } = compound;
  const across = gate.side === 'north' || gate.side === 'south';
  const along =
    gate.at ??
    (across ? (area.minX + area.maxX) / 2 : (area.minZ + area.maxZ) / 2);
  const edge: Spot = {
    north: { x: along, z: area.minZ },
    south: { x: along, z: area.maxZ },
    west: { x: area.minX, z: along },
    east: { x: area.maxX, z: along },
  }[gate.side];
  return { edge, up: INWARD[gate.side] };
}

export function compoundTerraces(): readonly Terrace[] {
  if (terraces) return terraces;
  terraces = village.compounds.flatMap((compound) => {
    const { id } = compound;
    if (!isCompoundId(id)) return [];
    const { edge, up } = gateOf(compound);
    const lane = openLandAt({
      x: edge.x - up.x * LAND.faceSample,
      z: edge.z - up.z * LAND.faceSample,
    });
    return [
      {
        id,
        area: compound.area,
        level: roundLevel(lane + LAND.compoundRise[id]),
        lane,
      },
    ];
  });
  return terraces;
}

export function compoundSteps(): readonly Steps[] {
  if (flights) return flights;
  flights = compoundTerraces().flatMap((terrace) => {
    const compound = village.compounds.find((each) => each.id === terrace.id);
    if (!compound) return [];
    const half = LAND.steps.width / 2;
    const { edge, up } = gateOf(compound);
    const bottom = terrace.lane;
    const rise = terrace.level - bottom;
    const count = Math.max(1, Math.ceil(rise / LAND.steps.rise));
    const run = count * LAND.steps.tread;
    const end = { x: edge.x + up.x * run, z: edge.z + up.z * run };
    return [
      {
        compound: terrace.id,
        area: {
          minX: Math.min(edge.x, end.x) - (up.x === 0 ? half : 0),
          maxX: Math.max(edge.x, end.x) + (up.x === 0 ? half : 0),
          minZ: Math.min(edge.z, end.z) - (up.z === 0 ? half : 0),
          maxZ: Math.max(edge.z, end.z) + (up.z === 0 ? half : 0),
        },
        up,
        bottom,
        top: terrace.level,
        rise,
        count,
      },
    ];
  });
  return flights;
}

/** Whether a spot is on a compound's gate steps (they climb smoothly, like house stairs). */
export function isOnSteps(spot: Spot): boolean {
  return compoundSteps().some((flight) => within(spot, flight.area));
}

function stepsHeightAt(flight: Steps, spot: Spot): number {
  const run = flight.count * LAND.steps.tread;
  const { up, area } = flight;
  const along =
    up.x !== 0
      ? (spot.x - (up.x > 0 ? area.minX : area.maxX)) * up.x
      : (spot.z - (up.z > 0 ? area.minZ : area.maxZ)) * up.z;
  return mix(flight.bottom, flight.top, clamp(along / run, 0, 1));
}

/** The land here, in metres: what everything stands on before its own local height. */
export function landHeightAt(spot: Spot): number {
  const flight = compoundSteps().find((each) => within(spot, each.area));
  if (flight) return stepsHeightAt(flight, spot);
  const terrace = compoundTerraces().find((each) => within(spot, each.area));
  if (terrace) return terrace.level;
  return openLandAt(spot);
}

/**
 * The land as the ground mesh samples it: terraces are left out within
 * `inset` of their edge, so the mesh's ramp up to them lies under the
 * terrace cap and the face, never in front of the face.
 */
export function landForMeshAt(spot: Spot, inset: number): number {
  const terrace = compoundTerraces().find((each) =>
    within(spot, {
      minX: each.area.minX + inset,
      maxX: each.area.maxX - inset,
      minZ: each.area.minZ + inset,
      maxZ: each.area.maxZ - inset,
    }),
  );
  return terrace ? terrace.level : openLandAt(spot);
}

let faces: Face[] | undefined;

/** Every stretch of laterite face: compound edges (but the gate), up or down, and mound cuts. */
export function terraceFaces(): readonly Face[] {
  if (faces) return faces;
  const found: Face[] = [];
  for (const terrace of compoundTerraces()) {
    const flight = compoundSteps().find((each) => each.compound === terrace.id);
    const { area } = terrace;
    const sides: Array<[Spot, Spot, Spot]> = [
      [
        { x: area.minX, z: area.minZ },
        { x: area.maxX, z: area.minZ },
        { x: 0, z: -1 },
      ],
      [
        { x: area.maxX, z: area.maxZ },
        { x: area.minX, z: area.maxZ },
        { x: 0, z: 1 },
      ],
      [
        { x: area.minX, z: area.maxZ },
        { x: area.minX, z: area.minZ },
        { x: -1, z: 0 },
      ],
      [
        { x: area.maxX, z: area.minZ },
        { x: area.maxX, z: area.maxZ },
        { x: 1, z: 0 },
      ],
    ];
    for (const [start, end, out] of sides) {
      const length = Math.hypot(end.x - start.x, end.z - start.z);
      const count = Math.max(1, Math.round(length / LAND.faceSample));
      for (let index = 0; index < count; index += 1) {
        const from = {
          x: mix(start.x, end.x, index / count),
          z: mix(start.z, end.z, index / count),
        };
        const to = {
          x: mix(start.x, end.x, (index + 1) / count),
          z: mix(start.z, end.z, (index + 1) / count),
        };
        const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
        if (flight && distanceToArea(middle, flight.area) < LAND.faceSample / 2)
          continue;
        // Below the terrace on the downhill side, above it where the yard is
        // cut into the slope.
        const outside = openLandAt({
          x: middle.x + out.x * LAND.faceSample,
          z: middle.z + out.z * LAND.faceSample,
        });
        if (Math.abs(terrace.level - outside) < LAND.faceLeast) continue;
        const bottom = Math.min(outside, terrace.level);
        const top = Math.max(outside, terrace.level);
        found.push({ compound: terrace.id, from, to, bottom, top });
      }
    }
  }
  faces = [...found, ...stepsSides(), ...moundCuts()];
  return faces;
}

/**
 * The two walls of each gate's stair cut: the yard stands at the terrace on
 * either side of the flight, the steps lower, so laterite closes the cut.
 */
function stepsSides(): Face[] {
  return compoundSteps().flatMap((flight) => {
    const { area, up } = flight;
    const sides: Array<[Spot, Spot]> =
      up.x !== 0
        ? [
            [
              { x: area.minX, z: area.minZ },
              { x: area.maxX, z: area.minZ },
            ],
            [
              { x: area.minX, z: area.maxZ },
              { x: area.maxX, z: area.maxZ },
            ],
          ]
        : [
            [
              { x: area.minX, z: area.minZ },
              { x: area.minX, z: area.maxZ },
            ],
            [
              { x: area.maxX, z: area.minZ },
              { x: area.maxX, z: area.maxZ },
            ],
          ];
    return sides.map(([from, to]) => ({
      compound: flight.compound,
      from,
      to,
      bottom: flight.bottom,
      top: flight.top,
    }));
  });
}

/** The red cut face across each mound, where the dug-away side drops to the base. */
export function moundCuts(): Face[] {
  return LAND.mounds.flatMap((mound) => {
    const { towards, at } = mound.cut;
    const across = { x: -towards.z, z: towards.x };
    const reach = Math.sqrt(1 - at * at) * mound.radius;
    const count = Math.max(1, Math.round((2 * reach) / LAND.faceSample));
    const line = {
      x: mound.x + towards.x * at * mound.radius,
      z: mound.z + towards.z * at * mound.radius,
    };
    const cuts: Face[] = [];
    for (let index = 0; index < count; index += 1) {
      const a = -reach + (2 * reach * index) / count;
      const b = -reach + (2 * reach * (index + 1)) / count;
      const from = { x: line.x + across.x * a, z: line.z + across.z * a };
      const to = { x: line.x + across.x * b, z: line.z + across.z * b };
      const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
      const top = landHeightAt({
        x: middle.x - towards.x * LAND.faceSample,
        z: middle.z - towards.z * LAND.faceSample,
      });
      const bottom = landHeightAt({
        x: middle.x + towards.x * LAND.faceSample,
        z: middle.z + towards.z * LAND.faceSample,
      });
      if (top - bottom >= LAND.faceLeast)
        cuts.push({ compound: 'mound', from, to, bottom, top });
    }
    return cuts;
  });
}
