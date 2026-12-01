import type { PlacedBuilding } from '../../buildings/index.js';
import { CULVERT } from '../../road/kinds.js';
import {
  pointOn,
  RoadError,
  type BuiltRoad,
  type RoadNetwork,
} from '../../road/network.js';
import { buildRoute, indexAt } from '../../road/route.js';
import { roadStructures } from '../../road/structures.js';
import type { Spot } from '../../village.js';
import { onWall } from '../parking.js';
import { alongOf } from '../power/compile.js';
import type { FurnitureClear } from './clearance.js';
import type {
  LetterBoxKind,
  PlaceName,
  RoadClass,
  RoadsideConfig,
} from './config.js';

/**
 * The roadside furniture where compile stood it (record art/records/m12-roadside-furniture.md, "Rules"). A stone,
 * board or post box stands on its side 0.5 m past the shoulder, sliding up to 15 m along the road to clear what it may
 * not stand on (clearance.ts); left where it was when nothing is clear, for `furniture-clearance` to report. Heights
 * come from the world's `heightAt` at each foot. Facings are unit plan directions.
 */

/** Furniture stands this far out past the shoulder's edge (m), and slides at most this far along its road (m). */
export const ROADSIDE_OUT = 0.5;
export const ROADSIDE_SLIDE = 15;
/** Stones every this far along a run (m); a km stone every fifth. */
export const STONE_STEP = 200;
/** The stones' and boards' sizes (m, EST: the record's parts table). */
export const KM_STONE = { height: 0.75, width: 0.45, thickness: 0.18 } as const;
export const SMALL_STONE = {
  height: 0.3,
  width: 0.25,
  thickness: 0.15,
} as const;
export const NAME_BOARD = {
  width: 1.8,
  height: 0.6,
  up: 2,
  post: 0.05,
} as const;
export const LETTER_BOX: Readonly<
  Record<LetterBoxKind, { radius: number; height: number }>
> = {
  wall: { radius: 0.2, height: 1.2 },
  post: { radius: 0.2, height: 1.1 },
  pillar: { radius: 0.3, height: 1.4 },
};
/** A kerb block's width (m) and height; kerbs edge each road this far out of a junction by default (m). */
export const KERB = { width: 0.2, height: 0.15, run: 20 } as const;
/** Parapet seats along a culvert's coping, this far apart (m). */
export const PARAPET_SEAT = 0.6;
/** A stop's name board on its shed's front beam, this high over the shed's floor (m, EST). */
export const STOP_BOARD_UP = 2.3;
/** A stop's name is matched to its bus-stop feature within this (m). */
const STOP_MATCH = 20;
/** Culvert years painted on their faces, by number (EST: built through the 60s and 70s). */
const CULVERT_YEARS = [1962, 1968, 1971, 1974, 1977, 1979] as const;

export type StoneKind = 'km' | 'hectometre';

export interface Milestone {
  run: string;
  /** Its place in the run: the number of 200 m steps from zero (− toward the run's start). */
  index: number;
  kind: StoneKind;
  class: RoadClass;
  road: string;
  /** Metres along its run and its road, after any slide. */
  along: number;
  s: number;
  x: number;
  z: number;
  /** Unit plan direction its lettered front faces: toward the road. */
  fx: number;
  fz: number;
  /** Its count: the km from zero on a km stone; 2, 4, 6 or 8 (hundreds of metres) on a small one. */
  count: number;
  /** A km stone's lettering: the zero's name and distance on its front; each end's toward that end's side. */
  front?: PlaceName & { km: number };
  sides?: readonly [PlaceName & { km: number }, PlaceName & { km: number }];
  /** How far it slid from its true place (m, + along the run). */
  slid: number;
}

export interface NameBoard extends PlaceName {
  id: string;
  place: string;
  x: number;
  z: number;
  /** The face's outward normal: toward the traffic that reads it. */
  fx: number;
  fz: number;
  /** Its two GI pipe posts' feet. */
  posts: readonly [Spot, Spot];
}

export interface LetterBox {
  id: string;
  place: string;
  kind: LetterBoxKind;
  x: number;
  z: number;
  /** The way its slot faces. */
  fx: number;
  fz: number;
  /** Its slot's height over the ground (m). */
  height: number;
  /** A wall box's plot. */
  plot?: string;
}

export interface Kerb {
  junction: string;
  road: string;
  side: 'left' | 'right';
  /** Its line of blocks, at most a metre apart; a kerb broken by a drive or door is two kerbs. */
  points: readonly Spot[];
}

export interface CulvertMark {
  road: string;
  s: number;
  x: number;
  z: number;
  /** Painted on its face, with the year built; its parapets lime-washed with black bands (the roads session draws them). */
  number: string;
  year: number;
  paint: 'black-white';
  /** Sitting places along both copings, facing the road. */
  seats: readonly (Spot & { fx: number; fz: number })[];
}

export interface StopBoard extends PlaceName {
  road: string;
  s: number;
  side: 'left' | 'right';
  /** The middle of its shed's front beam, and the way it faces (to the road). */
  x: number;
  z: number;
  fx: number;
  fz: number;
}

/** Something compile could not resolve, for checkWorld to report. */
export interface RoadsideFault {
  check: 'furniture-clearance' | 'milestone-sequence' | 'stop-spacing';
  place: string;
  item: string;
  x: number;
  z: number;
  message: string;
}

export interface Roadside {
  milestones: readonly Milestone[];
  boards: readonly NameBoard[];
  letterBoxes: readonly LetterBox[];
  kerbs: readonly Kerb[];
  culverts: readonly CulvertMark[];
  stopBoards: readonly StopBoard[];
  faults: readonly RoadsideFault[];
}

export interface RoadsideSite {
  network: RoadNetwork;
  building(id: string): PlacedBuilding | undefined;
  clear: FurnitureClear;
}

/** The first of 0, +1, −1, +2, … ±`ROADSIDE_SLIDE` m for which `fits` holds; 0 when none does. */
function slide(fits: (d: number) => boolean): number {
  for (let k = 0; k <= ROADSIDE_SLIDE; k += 1)
    for (const d of k === 0 ? [0] : [k, -k]) if (fits(d)) return d;
  return 0;
}

const outOf = (road: BuiltRoad, extra: number) =>
  road.section.width / 2 + road.section.shoulder.width + ROADSIDE_OUT + extra;

type Tagged<T> = T & { place: string };

export function compileRoadside(
  configs: readonly Tagged<{ roadside: RoadsideConfig }>[],
  site: RoadsideSite,
): Roadside {
  const { network, clear } = site;
  const faults: RoadsideFault[] = [];
  const fault = (
    check: RoadsideFault['check'],
    place: string,
    item: string,
    message: string,
    at: Spot = { x: 0, z: 0 },
  ) => faults.push({ check, place, item, x: at.x, z: at.z, message });
  const roadNamed = (id: string) => network.roads.find((r) => r.id === id);
  const list = <T>(pick: (r: RoadsideConfig) => readonly T[] | undefined) =>
    configs.flatMap(({ place, roadside }) =>
      (pick(roadside) ?? []).map((item) => ({ item, place })),
    );

  // Kilometre and 200 m stones along each run, counted both ways from its zero.
  const milestones: Milestone[] = [];
  for (const { item: run, place } of list((r) => r.milestones)) {
    let route;
    try {
      route = buildRoute(network, run.legs, false);
    } catch (error) {
      if (!(error instanceof RoadError)) throw error;
      fault('milestone-sequence', place, run.id, error.message);
      continue;
    }
    const nodeAlong = (id: string) => {
      const node = network.nodes.find((n) => n.id === id);
      if (!node) return undefined;
      let best = 0;
      let gap = Number.POSITIVE_INFINITY;
      for (let i = 0; i < route.x.length; i += 1) {
        const d = Math.hypot(
          (route.x[i] ?? 0) - node.x,
          (route.z[i] ?? 0) - node.z,
        );
        if (d < gap) {
          gap = d;
          best = route.along[i] ?? 0;
        }
      }
      return gap < 1 ? best : undefined;
    };
    const zero = nodeAlong(run.zero.node);
    const ends = run.ends.map((e) => nodeAlong(e.node));
    const [startEnd, endEnd] = ends;
    if (zero === undefined || startEnd === undefined || endEnd === undefined) {
      fault(
        'milestone-sequence',
        place,
        run.id,
        'its zero or an end is not a node on its roads',
      );
      continue;
    }
    const sign = run.side === 'right' ? 1 : -1;
    const at = (along: number) => {
      const i = indexAt(route, along);
      const road = network.roads[route.road[i] ?? 0];
      const dx = route.dx[i] ?? 1;
      const dz = route.dz[i] ?? 0;
      const out = road ? outOf(road, KM_STONE.thickness / 2) : 0;
      return {
        road,
        s: route.s[i] ?? 0,
        x: (route.x[i] ?? 0) - dz * sign * out,
        z: (route.z[i] ?? 0) + dx * sign * out,
        // Its front faces the road: from the stone back across to the middle.
        fx: dz * sign,
        fz: -dx * sign,
      };
    };
    const first = -Math.floor(zero / STONE_STEP);
    const last = Math.floor((route.length - zero) / STONE_STEP);
    for (let k = first; k <= last; k += 1) {
      if (k === 0) continue;
      const along = zero + k * STONE_STEP;
      const km = (k * STONE_STEP) / 1000;
      const isKm = k % 5 === 0;
      const radius = (isKm ? KM_STONE.width : SMALL_STONE.width) / 2;
      const d = slide((d) => {
        const p = at(along + d);
        return (
          along + d >= 0 &&
          along + d <= route.length &&
          clear(p.x, p.z, radius) === undefined
        );
      });
      const p = at(along + d);
      if (!p.road) continue;
      const toEnd = (e: number, name: PlaceName) => ({
        malayalam: name.malayalam,
        english: name.english,
        km: Math.round(Math.abs(e - along) / 1000),
      });
      const stone: Milestone = {
        run: run.id,
        index: k,
        kind: isKm ? 'km' : 'hectometre',
        class: run.class,
        road: p.road.id,
        along: along + d,
        s: p.s,
        x: p.x,
        z: p.z,
        fx: p.fx,
        fz: p.fz,
        count: isKm
          ? Math.abs(km)
          : Math.round(Math.abs(k * STONE_STEP) % 1000) / 100,
        slid: d,
      };
      if (isKm) {
        stone.front = {
          malayalam: run.zero.malayalam,
          english: run.zero.english,
          km: Math.abs(km),
        };
        stone.sides = [
          toEnd(startEnd, run.ends[0]),
          toEnd(endEnd, run.ends[1]),
        ];
      }
      milestones.push(stone);
    }
  }

  // Road-anchored pieces: a point `out` m past the shoulder on `side`, slid along to clear.
  const onRoadSide = (
    road: BuiltRoad,
    s0: number,
    side: 'left' | 'right',
    extra: number,
    fits: (p: ReturnType<typeof pointOn>, out: number) => boolean,
  ) => {
    const sign = side === 'right' ? 1 : -1;
    const out = outOf(road, extra);
    const d = slide(
      (d) =>
        s0 + d >= 0 &&
        s0 + d <= road.length &&
        fits(pointOn(road, s0 + d, sign * out), sign * out),
    );
    const p = pointOn(road, s0 + d, sign * out);
    return { p, sign };
  };

  const boards: NameBoard[] = [];
  for (const { item: b, place } of list((r) => r.boards)) {
    const road = roadNamed(b.road);
    if (!road) {
      fault('furniture-clearance', place, b.id, `no road ${b.road}`);
      continue;
    }
    const half = NAME_BOARD.width / 2;
    // The board stands square to the road, its inner post at the furniture line, its outer post beyond.
    const postsOf = (
      p: ReturnType<typeof pointOn>,
      sign: number,
    ): [Spot, Spot] => [
      { x: p.x + p.dz * sign * half, z: p.z - p.dx * sign * half },
      { x: p.x - p.dz * sign * half, z: p.z + p.dx * sign * half },
    ];
    const { p, sign } = onRoadSide(
      road,
      alongOf(road, b.at),
      b.side,
      half,
      (p) =>
        postsOf(p, b.side === 'right' ? 1 : -1).every(
          (q) => clear(q.x, q.z, NAME_BOARD.post) === undefined,
        ),
    );
    boards.push({
      id: b.id,
      place,
      malayalam: b.malayalam,
      english: b.english,
      x: p.x,
      z: p.z,
      fx: -p.dx * b.toward,
      fz: -p.dz * b.toward,
      posts: postsOf(p, sign),
    });
  }

  const letterBoxes: LetterBox[] = [];
  for (const { item: box, place } of list((r) => r.letterBoxes)) {
    const size = LETTER_BOX[box.kind];
    const { at } = box;
    if ('plot' in at) {
      const building = site.building(at.plot);
      if (!building) {
        fault('furniture-clearance', place, box.id, `no plot ${at.plot}`);
        continue;
      }
      const w = onWall(building, at.side, size.radius, at.along ?? 0);
      letterBoxes.push({
        id: box.id,
        place,
        kind: box.kind,
        x: w.at.x,
        z: w.at.z,
        fx: w.out.x,
        fz: w.out.z,
        height: size.height,
        plot: at.plot,
      });
      continue;
    }
    const road = roadNamed(at.road);
    if (!road) {
      fault('furniture-clearance', place, box.id, `no road ${at.road}`);
      continue;
    }
    const { p, sign } = onRoadSide(
      road,
      alongOf(road, at.at),
      at.side,
      size.radius,
      (p) => clear(p.x, p.z, size.radius) === undefined,
    );
    letterBoxes.push({
      id: box.id,
      place,
      kind: box.kind,
      x: p.x,
      z: p.z,
      fx: p.dz * sign,
      fz: -p.dx * sign,
      height: size.height,
    });
  }

  // Kerbs along each road's edges out of a junction, broken where a drive, a door's approach or parking meets them.
  const kerbs: Kerb[] = [];
  for (const { item: k, place } of list((r) => r.kerbs)) {
    const n = network.nodes.findIndex((node) => node.id === k.junction);
    const node = network.nodes[n];
    if (!node) {
      fault(
        'furniture-clearance',
        place,
        `kerbs@${k.junction}`,
        `no junction ${k.junction}`,
      );
      continue;
    }
    const run = k.run ?? KERB.run;
    for (const r of node.roads) {
      const road = network.roads[r];
      if (!road) continue;
      const fromStart = road.from === n;
      const a = fromStart ? node.radius + 0.5 : road.length - node.radius - run;
      const b = fromStart ? node.radius + run : road.length - node.radius - 0.5;
      for (const side of ['left', 'right'] as const) {
        const across =
          (side === 'right' ? 1 : -1) *
          (road.section.width / 2 +
            road.section.shoulder.width +
            KERB.width / 2);
        let points: Spot[] = [];
        const flush = () => {
          if (points.length >= 3)
            kerbs.push({ junction: k.junction, road: road.id, side, points });
          points = [];
        };
        for (let s = Math.max(0, a); s <= Math.min(road.length, b); s += 1) {
          const p = pointOn(road, s, across);
          if (clear(p.x, p.z, KERB.width / 2, { kerb: true }) === undefined)
            points.push({ x: p.x, z: p.z });
          else flush();
        }
        flush();
      }
    }
  }

  // Every culvert: its number and year, its parapets marked for paint, and seats along both copings.
  const culverts: CulvertMark[] = roadStructures(network).culverts.map(
    (c, i) => {
      const road = network.roads[c.road];
      const seats: (Spot & { fx: number; fz: number })[] = [];
      if (road)
        for (const sign of [-1, 1])
          for (
            let s = c.s - CULVERT.length * 0.3;
            s <= c.s + CULVERT.length * 0.3 + 1e-9;
            s += PARAPET_SEAT
          ) {
            const p = pointOn(road, s, sign * c.half);
            seats.push({ x: p.x, z: p.z, fx: p.dz * sign, fz: -p.dx * sign });
          }
      const mid = road ? pointOn(road, c.s) : { x: 0, z: 0 };
      return {
        road: road?.id ?? '?',
        s: c.s,
        x: mid.x,
        z: mid.z,
        number: `${i + 1}`,
        year: CULVERT_YEARS[i % CULVERT_YEARS.length] ?? 1970,
        paint: 'black-white' as const,
        seats,
      };
    },
  );

  // Each bus stop's name on its shed's front beam.
  const sheds = roadStructures(network).sheds;
  const names = list((r) => r.stops);
  const stopBoards: StopBoard[] = [];
  for (const shed of sheds) {
    const road = network.roads[shed.road];
    if (!road) continue;
    const feature = road.features.find(
      (f) => f.kind === 'bus-stop' && f.s === shed.s,
    );
    const side = feature?.kind === 'bus-stop' ? feature.side : 'left';
    const name = names.find(
      ({ item }) =>
        item.road === road.id &&
        item.side === side &&
        Math.abs(alongOf(road, item.at) - shed.s) <= STOP_MATCH,
    );
    if (!name) {
      fault(
        'stop-spacing',
        'links',
        `stop@${road.id}`,
        `the ${side} stop ${shed.s.toFixed(0)} m along has no name board`,
        shed,
      );
      continue;
    }
    stopBoards.push({
      road: road.id,
      s: shed.s,
      side,
      malayalam: name.item.malayalam,
      english: name.item.english,
      x: shed.x + (shed.fx * shed.depth) / 2,
      z: shed.z + (shed.fz * shed.depth) / 2,
      fx: shed.fx,
      fz: shed.fz,
    });
  }

  return {
    milestones,
    boards,
    letterBoxes,
    kerbs,
    culverts,
    stopBoards,
    faults,
  };
}
