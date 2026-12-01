import { roadStructures } from '../road/structures.js';
import type { Area, Spot } from '../village.js';
import { BULLOCK_CART } from './carts/config.js';
import type { CompiledWorld } from './compile.js';
import { buildCellIndex, near, type CellIndex } from './index-grid.js';
import { POLE_RADIUS, STAY } from './power/rules.js';
import { PUMP_FOOTPRINT, PUMP_WELL_RADIUS } from './pumps/rules.js';
import {
  KERB,
  KM_STONE,
  LETTER_BOX,
  NAME_BOARD,
  SMALL_STONE,
} from './roadside/compile.js';
import { VEHICLE_FOOTPRINT } from './vehicles.js';

/**
 * Every solid a walker or a vehicle meets in the new world outside today's village (which keeps its own,
 * village.ts `isVillageSolid`), in plan: each a circle or a rectangle turned any way. The live game asks
 * `isWorldSolidAt` there; the walk grid rasterises the same list.
 */

export type SolidKind =
  | 'building'
  | 'well'
  | 'pole'
  | 'dp-pole'
  | 'stay-block'
  | 'strut-foot'
  | 'substation-wall'
  | 'substation-gate'
  | 'pump-house'
  | 'diesel-cart'
  | 'milestone'
  | 'board-post'
  | 'letter-box'
  | 'kerb'
  | 'culvert-parapet'
  | 'parked'
  | 'bullock-cart';

/** A circle of `r` m, or a rectangle `hu` m either side of its middle along the unit axis (ux, uz) and `hv` m across it. */
export type SolidShape =
  | { round: true; x: number; z: number; r: number }
  | {
      round: false;
      x: number;
      z: number;
      ux: number;
      uz: number;
      hu: number;
      hv: number;
    };

export interface WorldSolid {
  kind: SolidKind;
  /** The item it belongs to (a plot, pole, stone, parking id…), and its place. */
  id: string;
  place: string;
  shape: SolidShape;
  /** Low enough to step over (≤ `STEP_OVER`): vehicles meet it, walkers do not (a kerb). */
  low?: true;
  /** A gate: shut to vehicles, opened by anyone on foot. */
  gate?: true;
  /** Something to sit on (a culvert's parapet). */
  seat?: true;
  /** How tall it stands over the land (m), where it is low enough that its height matters to a walker. */
  height?: number;
}

export type SolidWho = 'walker' | 'vehicle';

/** The tallest thing a walker steps over without noticing (m). */
export const STEP_OVER = 0.2;
/** What a person on a building's ground floor meets lies above its floor by more than FOOT and below HEAD (m). */
const HEAD = 1.7;
const FOOT = 0.05;
/** The substation's wall (the client's laterite course) and its gate's half width, between the gate posts (m). */
const YARD_WALL = 0.2;
const GATE_HALF = 2;
/** A pump house's walls and its door's clear width (m, EST: brick walls, a narrow plank door). */
const PUMP_WALL = 0.2;
const PUMP_DOOR = 0.8;
const CELL = 8;

const rect = (
  x: number,
  z: number,
  ux: number,
  uz: number,
  hu: number,
  hv: number,
): SolidShape => ({ round: false, x, z, ux, uz, hu, hv });
const round = (x: number, z: number, r: number): SolidShape => ({
  round: true,
  x,
  z,
  r,
});
/** A straight run from a to b, `thickness` m thick. */
function segment(a: Spot, b: Spot, thickness: number): SolidShape {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return rect(
    (a.x + b.x) / 2,
    (a.z + b.z) / 2,
    (b.x - a.x) / length,
    (b.z - a.z) / length,
    length / 2,
    thickness / 2,
  );
}
const box = (a: Area): SolidShape =>
  rect(
    (a.minX + a.maxX) / 2,
    (a.minZ + a.maxZ) / 2,
    1,
    0,
    (a.maxX - a.minX) / 2,
    (a.maxZ - a.minZ) / 2,
  );

/** The plan box holding a shape. */
export function boundsOf(shape: SolidShape): Area {
  if (shape.round)
    return {
      minX: shape.x - shape.r,
      maxX: shape.x + shape.r,
      minZ: shape.z - shape.r,
      maxZ: shape.z + shape.r,
    };
  const ex = Math.abs(shape.ux) * shape.hu + Math.abs(shape.uz) * shape.hv;
  const ez = Math.abs(shape.uz) * shape.hu + Math.abs(shape.ux) * shape.hv;
  return {
    minX: shape.x - ex,
    maxX: shape.x + ex,
    minZ: shape.z - ez,
    maxZ: shape.z + ez,
  };
}

/** Whether a circle of `radius` m at (x, z) overlaps a shape. */
export function touches(
  shape: SolidShape,
  x: number,
  z: number,
  radius: number,
): boolean {
  const dx = x - shape.x;
  const dz = z - shape.z;
  if (shape.round) return dx * dx + dz * dz < (shape.r + radius) ** 2;
  const u = Math.max(0, Math.abs(dx * shape.ux + dz * shape.uz) - shape.hu);
  const v = Math.max(0, Math.abs(dz * shape.ux - dx * shape.uz) - shape.hv);
  return u * u + v * v < radius * radius;
}

/** A plot's building: what a person on its ground floor meets (the rule of kit-village.ts `kitGroundSolids`). */
function buildingSolids(world: CompiledWorld): WorldSolid[] {
  return world.plots.flatMap(({ place, plot, placed }) => {
    const floor = placed.placement.y + placed.layout.config.plinth;
    return placed.solids
      .filter(
        (b) =>
          b.part !== 'plinth' &&
          b.part !== 'step' &&
          b.part !== 'sign' &&
          !(b.part === 'stair' && b.name.includes('-step')) &&
          b.minY < floor + HEAD &&
          b.maxY > floor + FOOT,
      )
      .map((b) => ({
        kind: 'building' as const,
        id: plot.id,
        place,
        shape: box(b),
      }));
  });
}

function gridSolids(world: CompiledWorld): WorldSolid[] {
  const { poles, stays, transformers, substations } = world.power;
  const out: WorldSolid[] = [
    ...poles.map((p) => ({
      kind: 'pole' as const,
      id: p.id,
      place: p.place,
      shape: round(p.x, p.z, POLE_RADIUS),
    })),
    ...transformers.flatMap((t) =>
      t.poles.map((p) => ({
        kind: 'dp-pole' as const,
        id: t.id,
        place: t.place,
        shape: round(p.x, p.z, POLE_RADIUS),
      })),
    ),
  ];
  for (const s of stays) {
    const pole = poles[s.pole];
    if (!pole) continue;
    const d = Math.hypot(s.foot.x - pole.x, s.foot.z - pole.z) || 1;
    out.push({
      kind: s.kind === 'stay' ? 'stay-block' : 'strut-foot',
      id: pole.id,
      place: pole.place,
      shape:
        s.kind === 'stay'
          ? rect(
              s.foot.x,
              s.foot.z,
              (s.foot.x - pole.x) / d,
              (s.foot.z - pole.z) / d,
              STAY.block / 2,
              STAY.block / 2,
            )
          : round(s.foot.x, s.foot.z, POLE_RADIUS),
    });
  }
  // The yard's wall round its corners, its front broken by the gate (corners: front-left first, going round).
  for (const s of substations) {
    const wall = (shape: SolidShape) =>
      out.push({ kind: 'substation-wall', id: s.id, place: s.place, shape });
    s.corners.forEach((a, i) => {
      const b = s.corners[(i + 1) % s.corners.length] ?? a;
      if (i > 0) {
        wall(segment(a, b, YARD_WALL));
        return;
      }
      const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const ux = (b.x - a.x) / length;
      const uz = (b.z - a.z) / length;
      const post = (side: number) => ({
        x: s.gate.x + ux * side * GATE_HALF,
        z: s.gate.z + uz * side * GATE_HALF,
      });
      wall(segment(a, post(-1), YARD_WALL));
      wall(segment(post(1), b, YARD_WALL));
      out.push({
        kind: 'substation-gate',
        id: s.id,
        place: s.place,
        shape: segment(post(-1), post(1), YARD_WALL),
        gate: true,
      });
    });
  }
  return out;
}

/** A pump house's four walls, its door wall (facing f) broken by the door; a diesel set's cart as one block. */
function pumpSolids(world: CompiledWorld): WorldSolid[] {
  return world.pumps.flatMap((p) => {
    const size = PUMP_FOOTPRINT[p.kind];
    // Across the facing: the right hand of (fx, fz).
    const rx = -p.fz;
    const rz = p.fx;
    const at = (along: number, across: number) => ({
      x: p.x + p.fx * along + rx * across,
      z: p.z + p.fz * along + rz * across,
    });
    const tag = (kind: SolidKind, shape: SolidShape): WorldSolid => ({
      kind,
      id: p.id,
      place: p.place,
      shape,
    });
    if (p.kind === 'diesel') {
      const c = at(0, 0);
      return [
        tag(
          'diesel-cart',
          rect(c.x, c.z, p.fx, p.fz, size.depth / 2, size.width / 2),
        ),
      ];
    }
    const a = size.depth / 2 - PUMP_WALL / 2;
    const w = size.width / 2 - PUMP_WALL / 2;
    const door = PUMP_DOOR / 2;
    return [
      segment(at(-a, -w), at(-a, w), PUMP_WALL),
      segment(at(-a, -w), at(a, -w), PUMP_WALL),
      segment(at(-a, w), at(a, w), PUMP_WALL),
      segment(at(a, -w), at(a, -door), PUMP_WALL),
      segment(at(a, door), at(a, w), PUMP_WALL),
    ].map((shape) => tag('pump-house', shape));
  });
}

function roadsideSolids(world: CompiledWorld): WorldSolid[] {
  const { milestones, boards, letterBoxes, kerbs } = world.roadside;
  const placeOf = new Map(world.roads.map((r) => [r.id, r.place]));
  const out: WorldSolid[] = [];
  for (const m of milestones) {
    const size = m.kind === 'km' ? KM_STONE : SMALL_STONE;
    out.push({
      kind: 'milestone',
      id: `${m.run}/${m.index}`,
      place: placeOf.get(m.road) ?? 'links',
      shape: rect(m.x, m.z, m.fx, m.fz, size.thickness / 2, size.width / 2),
      height: size.height,
    });
  }
  for (const b of boards)
    for (const post of b.posts)
      out.push({
        kind: 'board-post',
        id: b.id,
        place: b.place,
        shape: round(post.x, post.z, NAME_BOARD.post),
      });
  for (const l of letterBoxes)
    out.push({
      kind: 'letter-box',
      id: l.id,
      place: l.place,
      shape: round(l.x, l.z, LETTER_BOX[l.kind].radius),
    });
  for (const k of kerbs)
    for (let i = 1; i < k.points.length; i += 1) {
      const a = k.points[i - 1];
      const b = k.points[i];
      if (a && b)
        out.push({
          kind: 'kerb',
          id: `kerbs@${k.junction}/${k.road}/${k.side}`,
          place: placeOf.get(k.road) ?? 'links',
          shape: segment(a, b, KERB.width),
          height: KERB.height,
          ...(KERB.height <= STEP_OVER ? { low: true as const } : {}),
        });
    }
  // Culverts' parapet walls: the roads kit's own runs (road/structures.ts), so they match what is drawn.
  const structures = roadStructures(world.network);
  for (const w of structures.walls) {
    if (!w.culvert) continue;
    const r = structures.culverts[w.culvert.index]?.road ?? -1;
    out.push({
      kind: 'culvert-parapet',
      id: `culvert-${w.culvert.index + 1}`,
      place: placeOf.get(world.network.roads[r]?.id ?? '') ?? 'links',
      shape: segment({ x: w.x0, z: w.z0 }, { x: w.x1, z: w.z1 }, w.thickness),
      seat: true,
      height: w.top - w.bottom,
    });
  }
  return out;
}

/** Parked vehicles' bodies (a boat afloat too: in water no one walks or drives) and the carts resting at their stands. */
function standingSolids(world: CompiledWorld): WorldSolid[] {
  return [
    ...world.parking.map((p) => {
      const size = VEHICLE_FOOTPRINT[p.vehicle];
      return {
        kind: 'parked' as const,
        id: p.id,
        place: p.place,
        shape: rect(
          p.x,
          p.z,
          Math.sin(p.heading),
          Math.cos(p.heading),
          size.length / 2,
          size.width / 2,
        ),
      };
    }),
    ...world.carts.slots.map((s) => ({
      kind: 'bullock-cart' as const,
      id: `${s.stand}/${s.slot}`,
      place: s.place,
      // Unyoked: the bed and its pole resting on the ground ahead, the wheels' hubs its width.
      shape: rect(
        s.x,
        s.z,
        s.dx,
        s.dz,
        (BULLOCK_CART.bed.length + BULLOCK_CART.pole) / 2,
        BULLOCK_CART.width / 2,
      ),
    })),
  ];
}

export interface WorldSolids {
  solids: readonly WorldSolid[];
  index: CellIndex;
}

const built = new WeakMap<CompiledWorld, WorldSolids>();

/** The world's solids, gathered and filed by cell on first ask (this compiles the grid, roadside and plants). */
export function worldSolids(world: CompiledWorld): WorldSolids {
  let made = built.get(world);
  if (!made) {
    const solids = [
      ...buildingSolids(world),
      ...world.props
        .filter((p) => p.kind === 'well')
        .map((p) => ({
          kind: 'well' as const,
          id: p.id,
          place: p.place,
          shape: round(p.x, p.z, PUMP_WELL_RADIUS),
        })),
      ...gridSolids(world),
      ...pumpSolids(world),
      ...roadsideSolids(world),
      ...standingSolids(world),
    ];
    made = {
      solids,
      index: buildCellIndex(
        solids.map((s) => boundsOf(s.shape)),
        CELL,
      ),
    };
    built.set(world, made);
  }
  return made;
}

/** Whether `who` meets this solid: a walker steps over low ones and opens gates. */
export const meets = (solid: WorldSolid, who: SolidWho) =>
  who === 'vehicle' || (solid.low === undefined && solid.gate === undefined);

/** Calls `visit` with each solid filed in a cell the circle at (x, z) reaches (a solid may come more than once). */
export function forEachNear(
  world: CompiledWorld,
  x: number,
  z: number,
  radius: number,
  visit: (solid: WorldSolid) => boolean | void,
): void {
  const { solids, index } = worldSolids(world);
  const size = index.size;
  for (
    let c = Math.floor((x - radius) / size);
    c <= Math.floor((x + radius) / size);
    c += 1
  )
    for (
      let r = Math.floor((z - radius) / size);
      r <= Math.floor((z + radius) / size);
      r += 1
    )
      for (const i of near(index, (c + 0.5) * size, (r + 0.5) * size)) {
        const solid = solids[i];
        if (solid && visit(solid) === true) return;
      }
}

/**
 * Whether a body `radius` m round at (x, z) overlaps a solid of the new world that `who` meets. For positions outside
 * today's village: inside it, village.ts `isVillageSolid` decides.
 */
export function isWorldSolidAt(
  world: CompiledWorld,
  x: number,
  z: number,
  radius: number,
  who: SolidWho,
): boolean {
  let hit = false;
  forEachNear(world, x, z, radius, (solid) => {
    hit = meets(solid, who) && touches(solid.shape, x, z, radius);
    return hit;
  });
  return hit;
}
