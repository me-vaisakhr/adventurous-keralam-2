import type { Obstacle } from '../vehicle/obstacles.js';
import { BRIDGE, BUS_STOP, CULVERT } from './kinds.js';
import {
  middleAt,
  pointOn,
  type BuiltRoad,
  type RoadNetwork,
} from './network.js';

/**
 * Where a network's built things stand, so what is drawn and what a vehicle hits agree: the bridges' parapets, the
 * culverts' parapet walls, the bus stops' waiting sheds.
 */

/** A straight run of wall (m): its ends, its foot and top heights, its thickness. */
export interface Wall {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  bottom: number;
  top: number;
  thickness: number;
  /** A culvert's parapet: the culvert (index into `culverts`), the side of its road (−1 left, +1 right), and where
   * along the road this run starts and ends (m). None for a bridge's. */
  culvert?: { index: number; side: -1 | 1; from: number; to: number };
}

/** A bus stop's waiting shed: its middle, the way it faces (toward the road), its size (m), its floor's height. */
export interface Shed {
  road: number;
  s: number;
  x: number;
  z: number;
  /** The unit direction from the shed to the road. */
  fx: number;
  fz: number;
  length: number;
  depth: number;
  floor: number;
}

export interface Bridge {
  road: number;
  from: number;
  to: number;
  /** Half the deck between its kerbs (m). */
  half: number;
}

export interface Culvert {
  road: number;
  s: number;
  /** Half the width between its parapet walls (m). */
  half: number;
}

export interface RoadStructures {
  walls: readonly Wall[];
  sheds: readonly Shed[];
  bridges: readonly Bridge[];
  culverts: readonly Culvert[];
}

/** Walls along `road` from `from` to `to` at `across` m (each side's line), in runs of about 1 m. */
function wallAlong(
  network: RoadNetwork,
  road: BuiltRoad,
  from: number,
  to: number,
  across: number,
  rise: (s: number) => number,
  height: number,
  thickness: number,
): Wall[] {
  const walls: Wall[] = [];
  const runs = Math.max(1, Math.ceil(to - from));
  for (let k = 0; k < runs; k += 1) {
    const s0 = from + ((to - from) * k) / runs;
    const s1 = from + ((to - from) * (k + 1)) / runs;
    const a = pointOn(road, s0, across);
    const b = pointOn(road, s1, across);
    const bottom = Math.min(
      middleAt(network, road, s0) + rise(s0),
      middleAt(network, road, s1) + rise(s1),
    );
    walls.push({
      x0: a.x,
      z0: a.z,
      x1: b.x,
      z1: b.z,
      bottom,
      top: bottom + height,
      thickness,
    });
  }
  return walls;
}

/** The culvert's hump over the road at `s` (m above the middle's line). */
export function culvertRise(at: number, s: number): number {
  const u = (s - at) / CULVERT.length;
  if (Math.abs(u) >= 0.5) return 0;
  const c = Math.cos(Math.PI * u);
  return CULVERT.height * c * c;
}

export function roadStructures(network: RoadNetwork): RoadStructures {
  const walls: Wall[] = [];
  const sheds: Shed[] = [];
  const bridges: Bridge[] = [];
  const culverts: Culvert[] = [];
  network.roads.forEach((road, r) => {
    const half = road.section.width / 2;
    for (const feature of road.features) {
      if (feature.kind === 'bridge') {
        bridges.push({ road: r, from: feature.from, to: feature.to, half });
        const line = half + BRIDGE.kerb.width + BRIDGE.parapet.width / 2;
        for (const side of [-1, 1])
          walls.push(
            ...wallAlong(
              network,
              road,
              feature.from,
              feature.to,
              side * line,
              () => BRIDGE.kerb.height,
              BRIDGE.parapet.height,
              BRIDGE.parapet.width,
            ),
          );
      } else if (feature.kind === 'culvert') {
        const line = half + road.section.shoulder.width + CULVERT.wall / 2;
        culverts.push({ road: r, s: feature.s, half: line });
        const from = Math.max(0, feature.s - CULVERT.length * 0.3);
        const to = Math.min(road.length, feature.s + CULVERT.length * 0.3);
        const index = culverts.length - 1;
        for (const side of [-1, 1] as const) {
          const runs = wallAlong(
            network,
            road,
            from,
            to,
            side * line,
            (s) => culvertRise(feature.s, s) - road.section.shoulder.drop,
            CULVERT.parapet,
            CULVERT.wall,
          );
          runs.forEach((wall, k) => {
            const step = (to - from) / runs.length;
            wall.culvert = {
              index,
              side,
              from: from + k * step,
              to: from + (k + 1) * step,
            };
          });
          walls.push(...runs);
        }
      } else if (feature.kind === 'bus-stop') {
        const sign = feature.side === 'right' ? 1 : -1;
        const out =
          half +
          road.section.shoulder.width +
          BUS_STOP.shed.setBack +
          BUS_STOP.shed.depth / 2;
        const at = pointOn(road, feature.s, sign * out);
        sheds.push({
          road: r,
          s: feature.s,
          x: at.x,
          z: at.z,
          // The road's right hand is (−dz, dx): a shed on the right faces back across it, to the left.
          fx: sign * at.dz,
          fz: -sign * at.dx,
          length: BUS_STOP.shed.length,
          depth: BUS_STOP.shed.depth,
          floor: middleAt(network, road, feature.s),
        });
      }
    }
  });
  return { walls, sheds, bridges, culverts };
}

/** The shed's four corner posts (m): the corners of its length along the road and its depth back from it. */
export function shedPosts(shed: Shed): { x: number; z: number }[] {
  // Along the road: the facing direction turned a quarter.
  const ax = -shed.fz;
  const az = shed.fx;
  const posts: { x: number; z: number }[] = [];
  for (const along of [-1, 1])
    for (const back of [-1, 1])
      posts.push({
        x:
          shed.x +
          (ax * along * shed.length) / 2 -
          (shed.fx * back * shed.depth) / 2,
        z:
          shed.z +
          (az * along * shed.length) / 2 -
          (shed.fz * back * shed.depth) / 2,
      });
  return posts;
}

/** What a vehicle hits among them: each wall as a row of posts, each shed's corner posts. */
export function structureObstacles(structures: RoadStructures): Obstacle[] {
  const obstacles: Obstacle[] = [];
  for (const wall of structures.walls) {
    const len = Math.hypot(wall.x1 - wall.x0, wall.z1 - wall.z0);
    const radius = Math.max(0.1, wall.thickness / 2);
    const n = Math.max(1, Math.ceil(len / radius));
    for (let k = 0; k <= n; k += 1)
      obstacles.push({
        kind: 'wall',
        x: wall.x0 + ((wall.x1 - wall.x0) * k) / n,
        z: wall.z0 + ((wall.z1 - wall.z0) * k) / n,
        radius,
      });
  }
  for (const shed of structures.sheds)
    for (const post of shedPosts(shed))
      obstacles.push({ kind: 'post', x: post.x, z: post.z, radius: 0.15 });
  return obstacles;
}
