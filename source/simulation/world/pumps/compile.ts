import type { Area, Spot } from '../../village.js';
import type { Land } from '../land.js';
import type { PaddyField, Prop, WaterLine } from '../types.js';
import type { PumpKind, PumpSetConfig } from './config.js';
import {
  PUMP_BANK_GAP,
  PUMP_CISTERN_OUT,
  PUMP_DRY_TABLE,
  PUMP_FOOTPRINT,
  PUMP_HOSE_IN,
  PUMP_INLET,
  PUMP_TABLE_FOLLOW,
  PUMP_WELL_GAP,
  PUMP_WELL_RADIUS,
} from './rules.js';

/** A pump set where compile stood it, in world metres (+x east, −z north). */
export interface PlacedPump {
  id: string;
  place: string;
  kind: PumpKind;
  field: string;
  /** The pump house's (or cart's) middle, and the ground there (m). */
  x: number;
  z: number;
  ground: number;
  /** Unit plan direction it faces: the pump house's door wall and delivery, the cart's delivery side (toward the field). */
  fx: number;
  fz: number;
  /** Across its facing (m) and along it. */
  width: number;
  depth: number;
  /** What it draws from, and where the suction pipe's foot valve or the hose's strainer lies. */
  source: { kind: 'well' | 'water'; id: string; x: number; z: number };
  /** The suction pipe or hose's plan length from the pump to its source (m). */
  suction: number;
  /** The water's surface at the source (m): a well's at the dry-season level, a channel's as drawn. */
  water: number;
  /** Suction lift: the pump's inlet over that water (m). */
  lift: number;
  /** The delivery: a cistern then an earth channel into the field (electric), or a flat hose over the bund (diesel). */
  delivery: 'channel' | 'hose';
  /** The delivery's way, from the cistern or the pump to the point in the field where the water falls in. */
  outlet: readonly Spot[];
  /** Its plan length (m). */
  reach: number;
  /** Total head against the pump: the lift plus the rise to the outlet's lip (m). */
  head: number;
  /** The field's area (m²), for its water. */
  fieldArea: number;
}

/** A set compile could not stand: its source or field named nothing there is. */
export interface UnplacedPump {
  id: string;
  place: string;
  check: 'pump-dry' | 'pump-outlet';
  message: string;
}

export interface PumpSite {
  land: Land;
  /** The world's plains height (m), from which a well's dry-season water stands. */
  plain: number;
  props: readonly Prop[];
  water: readonly WaterLine[];
  paddy: readonly PaddyField[];
}

const clampTo = (a: Area, p: Spot): Spot => ({
  x: Math.min(a.maxX, Math.max(a.minX, p.x)),
  z: Math.min(a.maxZ, Math.max(a.minZ, p.z)),
});

/** The point on a field's edge (its bund line) nearest p, and the unit inward normal there. */
function edgeOf(a: Area, p: Spot): Spot & { nx: number; nz: number } {
  const inside = p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ;
  if (!inside) {
    const q = clampTo(a, p);
    const d = Math.hypot(p.x - q.x, p.z - q.z) || 1;
    return { ...q, nx: (q.x - p.x) / d, nz: (q.z - p.z) / d };
  }
  const gaps = [
    { d: p.x - a.minX, x: a.minX, z: p.z, nx: 1, nz: 0 },
    { d: a.maxX - p.x, x: a.maxX, z: p.z, nx: -1, nz: 0 },
    { d: p.z - a.minZ, x: p.x, z: a.minZ, nx: 0, nz: 1 },
    { d: a.maxZ - p.z, x: p.x, z: a.maxZ, nx: 0, nz: -1 },
  ];
  const best = gaps.reduce((m, g) => (g.d < m.d ? g : m));
  return { x: best.x, z: best.z, nx: best.nx, nz: best.nz };
}

/** The nearest point on a polyline to p, and the line's unit direction there. */
function nearestOn(
  points: readonly Spot[],
  p: Spot,
): Spot & { dx: number; dz: number } {
  let best = { x: p.x, z: p.z, dx: 1, dz: 0, d: Number.POSITIVE_INFINITY };
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const len = Math.hypot(vx, vz) || 1;
    const t = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / (len * len)),
    );
    const x = a.x + vx * t;
    const z = a.z + vz * t;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < best.d) best = { x, z, dx: vx / len, dz: vz / len, d };
  }
  return best;
}

/** A water line's compiled surface at the sample nearest p (m). */
function surfaceNear(land: Land, id: string, p: Spot): number | undefined {
  const line = land.lines.find((l) => l.id === id);
  if (!line) return undefined;
  let best = 0;
  let gap = Number.POSITIVE_INFINITY;
  for (let i = 0; i < line.x.length; i += 1) {
    const d = Math.hypot((line.x[i] ?? 0) - p.x, (line.z[i] ?? 0) - p.z);
    if (d < gap) {
      gap = d;
      best = line.surface[i] ?? 0;
    }
  }
  return best;
}

/**
 * Each set stood by its anchors: a pump house a pace from its well on the side toward its field, door wall facing the
 * field; a set on a bank this far back from the water's edge, on the field's side, facing the field. Its delivery runs
 * from the cistern (or the pump) straight to the nearest point of its field's bund, and a hose on into the field.
 */
export function placePumps(
  configs: readonly (PumpSetConfig & { place: string })[],
  site: PumpSite,
): { pumps: PlacedPump[]; unplaced: UnplacedPump[] } {
  const pumps: PlacedPump[] = [];
  const unplaced: UnplacedPump[] = [];
  const { land } = site;
  for (const config of configs) {
    const fail = (check: UnplacedPump['check'], message: string) =>
      unplaced.push({ id: config.id, place: config.place, check, message });
    const field = site.paddy.find((f) => f.id === config.field);
    if (!field) {
      fail('pump-outlet', `no paddy field ${config.field}`);
      continue;
    }
    const size = PUMP_FOOTPRINT[config.kind];
    let x: number;
    let z: number;
    let fx: number;
    let fz: number;
    let source: PlacedPump['source'];
    let water: number;
    if ('well' in config.source) {
      const id = config.source.well;
      const well = site.props.find((p) => p.id === id && p.kind === 'well');
      if (!well) {
        fail('pump-dry', `no well ${id}`);
        continue;
      }
      const edge = edgeOf(field.area, well);
      const d = Math.hypot(edge.x - well.x, edge.z - well.z) || 1;
      fx = (edge.x - well.x) / d;
      fz = (edge.z - well.z) / d;
      const out = PUMP_WELL_RADIUS + PUMP_WELL_GAP + size.depth / 2;
      x = well.x + fx * out;
      z = well.z + fz * out;
      source = { kind: 'well', id, x: well.x, z: well.z };
      const ground = land.heightAt(well.x, well.z);
      water =
        site.plain - PUMP_DRY_TABLE + PUMP_TABLE_FOLLOW * (ground - site.plain);
    } else {
      const { water: id, near } = config.source;
      const line = site.water.find((w) => w.id === id);
      const surface = surfaceNear(land, id, near);
      if (!line || surface === undefined) {
        fail('pump-dry', `no water line ${id}`);
        continue;
      }
      const p = nearestOn(line.points, near);
      // The bank's normal on the field's side of the channel.
      let nx = -p.dz;
      let nz = p.dx;
      const mid = {
        x: (field.area.minX + field.area.maxX) / 2,
        z: (field.area.minZ + field.area.maxZ) / 2,
      };
      if ((mid.x - p.x) * nx + (mid.z - p.z) * nz < 0) {
        nx = -nx;
        nz = -nz;
      }
      const out = line.width / 2 + PUMP_BANK_GAP + size.depth / 2;
      x = p.x + nx * out;
      z = p.z + nz * out;
      fx = nx;
      fz = nz;
      // The strainer lies a metre into the channel from its edge.
      const into = Math.max(0, line.width / 2 - 1);
      source = { kind: 'water', id, x: p.x + nx * into, z: p.z + nz * into };
      water = surface;
    }
    const ground = land.heightAt(x, z);
    const back = { x: x - (fx * size.depth) / 2, z: z - (fz * size.depth) / 2 };
    const suction = Math.hypot(source.x - back.x, source.z - back.z);
    const start =
      config.kind === 'electric'
        ? {
            x: x + fx * (size.depth / 2 + PUMP_CISTERN_OUT),
            z: z + fz * (size.depth / 2 + PUMP_CISTERN_OUT),
          }
        : { x: x + (fx * size.depth) / 2, z: z + (fz * size.depth) / 2 };
    const edge = edgeOf(field.area, start);
    const outlet: Spot[] = [start, { x: edge.x, z: edge.z }];
    if (config.kind === 'diesel')
      outlet.push({
        x: edge.x + edge.nx * PUMP_HOSE_IN,
        z: edge.z + edge.nz * PUMP_HOSE_IN,
      });
    let reach = 0;
    for (let i = 1; i < outlet.length; i += 1) {
      const a = outlet[i - 1];
      const b = outlet[i];
      if (a && b) reach += Math.hypot(b.x - a.x, b.z - a.z);
    }
    const lift = ground + PUMP_INLET - water;
    pumps.push({
      id: config.id,
      place: config.place,
      kind: config.kind,
      field: field.id,
      x,
      z,
      ground,
      fx,
      fz,
      width: size.width,
      depth: size.depth,
      source,
      suction,
      water,
      lift,
      delivery: config.kind === 'electric' ? 'channel' : 'hose',
      outlet,
      reach,
      // The delivery lifts the water to the cistern's or hose's lip, about a metre over the pump's ground (EST).
      head: Math.max(0, lift) + 1,
      fieldArea:
        (field.area.maxX - field.area.minX) *
        (field.area.maxZ - field.area.minZ),
    });
  }
  return { pumps, unplaced };
}

/** A placed set's four footprint corners. */
export function pumpCorners(p: PlacedPump): Spot[] {
  const ax = -p.fz;
  const az = p.fx;
  const corners: Spot[] = [];
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const)
    corners.push({
      x: p.x + (ax * a * p.width) / 2 + (p.fx * b * p.depth) / 2,
      z: p.z + (az * a * p.width) / 2 + (p.fz * b * p.depth) / 2,
    });
  return corners;
}

/** Whether a point lies in a placed set's footprint grown by `by` m. */
export function inPump(p: PlacedPump, q: Spot, by = 0): boolean {
  const dx = q.x - p.x;
  const dz = q.z - p.z;
  return (
    Math.abs(dx * p.fx + dz * p.fz) <= p.depth / 2 + by &&
    Math.abs(-dx * p.fz + dz * p.fx) <= p.width / 2 + by
  );
}
