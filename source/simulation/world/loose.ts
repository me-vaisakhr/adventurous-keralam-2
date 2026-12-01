import { LOOSE, type LooseKind } from '../obstacle/shape.js';
import { newHit, roadAt } from '../road/network.js';
import type { Spot } from '../village.js';
import type { CompiledWorld } from './compile.js';
import { doorwaysOf } from './doors.js';
import { seeded } from './greenery.js';
import { isWorldSolidAt, type SolidShape } from './solids.js';

/**
 * Loose things by the homes (kudams, buckets, stools, urals) and what hangs low over the ways (clotheslines, mango and
 * jackfruit boughs), for the obstacle brain (docs/superpowers/specs/2026-11-12-obstacle-brain-design.md, section 5).
 * Placed from each home's front door, the same for the same world.
 */

export interface LooseHome {
  id: string;
  kind: LooseKind;
  place: string;
  /** Its home spot, where it goes back at dawn, and which way it faces (radians about +y). */
  x: number;
  z: number;
  facing: number;
}

export type OverheadKind = 'clothesline' | 'branch';

export interface Overhead {
  id: string;
  kind: OverheadKind;
  place: string;
  /** Its plan, as the walker meets it (a clothesline's hanging clothes, a bough's leaves). */
  shape: SolidShape;
  /** The two ends (posts, or trunk and tip), for drawing. */
  a: Spot;
  b: Spot;
  /** World heights (m): its lowest point and its top. */
  bottom: number;
  top: number;
}

export interface LooseWorld {
  things: readonly LooseHome[];
  overheads: readonly Overhead[];
  /** Things that found no clear spot (in a wall, on a road, in water). */
  skipped: number;
}

/** A clothesline's line over the land, how low the clothes on it hang, and how wide they make it (m, EST). */
/** `slope`: the most the land under it may rise end to end (m). */
export const CLOTHESLINE = {
  line: 1.45,
  clothes: 1.1,
  width: 0.3,
  half: 4,
  slope: 0.25,
};
/** A low bough over a way (m, EST): its leaves' lowest point, its top, its reach from the trunk, its leaves' width. */
export const BOUGH = {
  bottom: 1.4,
  top: 1.75,
  reach: 2.6,
  from: 0.6,
  width: 0.8,
};
/** Boughs hang over ways within this far of a home spot (m). */
const BOUGH_NEAR = 25;
const BOUGH_TREES = new Set(['mango', 'jackfruit']);
/** Shares of homes with an ural, and with a clothesline. */
const URAL_SHARE = 0.6;
const LINE_SHARE = 0.7;
/** How far out of the door the yard is looked for, and the step (m). */
const YARD_MAX = 8;
const YARD_STEP = 0.25;
/** A veranda this deep or more (m) has the stool on it. */
const VERANDA_MIN = 0.8;

function rect(a: Spot, b: Spot, width: number): SolidShape {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return {
    round: false,
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    ux: (b.x - a.x) / length,
    uz: (b.z - a.z) / length,
    hu: length / 2,
    hv: width / 2,
  };
}

const hash = (id: string) =>
  [...id].reduce(
    (h, ch) => Math.imul(h ^ ch.charCodeAt(0), 0x01000193),
    0x811c9dc5,
  ) >>> 0;

/** Compiled on first read of `world.loose` (it reads the solids, which read the plants). */
export function compileLoose(world: CompiledWorld): LooseWorld {
  const hit = newHit();
  const onRoad = (s: Spot) => {
    if (!roadAt(world.network, s.x, s.z, hit)) return false;
    return (
      Math.abs(hit.across) <=
      (world.network.roads[hit.road]?.section.width ?? 0) / 2 + 0.5
    );
  };
  const clear = (s: Spot, radius: number) =>
    !onRoad(s) &&
    world.land.waterAt(s.x, s.z) <= 0 &&
    !isWorldSolidAt(world, s.x, s.z, radius, 'walker');

  const things: LooseHome[] = [];
  const overheads: Overhead[] = [];
  let skipped = 0;
  const homes: (Spot & { place: string })[] = [];

  for (const { place, plot, placed } of world.plots) {
    const door = doorwaysOf(placed)[0];
    if (!plot.residents || !door) continue;
    homes.push({ x: door.x, z: door.z, place });
    const random = seeded(hash(plot.id));
    // The door's frame: n out of the door, t along the wall.
    const at = (n: number, t: number): Spot => ({
      x: door.x + door.nx * n - door.nz * t,
      z: door.z + door.nz * n + door.nx * t,
    });
    const facing = Math.atan2(door.nx, door.nz);
    // The yard starts where the building (its plinth, steps and veranda) ends, out from the door.
    const inBuilding = (s: Spot) =>
      placed.solids.some(
        (b) =>
          s.x >= b.minX - 0.3 &&
          s.x <= b.maxX + 0.3 &&
          s.z >= b.minZ - 0.3 &&
          s.z <= b.maxZ + 0.3,
      );
    let yard = 0;
    while (yard < YARD_MAX && inBuilding(at(yard, 0))) yard += YARD_STEP;

    /** The first clear spot of those tried (n, t pairs), or none. */
    const put = (
      kind: LooseKind,
      tries: readonly (readonly [number, number])[],
    ) => {
      for (const [n, t] of tries) {
        const s = at(n, t);
        if (!clear(s, LOOSE[kind].radius + 0.05)) continue;
        things.push({ id: `${plot.id}/${kind}`, kind, place, ...s, facing });
        return;
      }
      skipped += 1;
    };
    put('kudam', [
      [yard + 1.2, -2.5],
      [yard + 1.2, -3.5],
      [yard + 2, -2.5],
    ]);
    put('bucket', [
      [yard + 1.4, -2],
      [yard + 1.4, -3],
      [yard + 2.2, -2],
    ]);
    // On the veranda when there is one (halfway out to its edge), beside the door; else out in the yard by it.
    const veranda = yard - 0.3;
    const sides = [1.6, -1.6, 2.4, -2.4] as const;
    put(
      'stool',
      veranda >= VERANDA_MIN
        ? sides.map((t) => [veranda / 2 + 0.2, t] as const)
        : sides.map((t) => [yard + 0.6, t] as const),
    );
    if (random() < URAL_SHARE)
      put('ural', [
        [yard + 1, 3],
        [yard + 1, 4],
        [yard + 2, 3],
      ]);
    if (random() < LINE_SHARE) {
      const a = at(yard + 3, -CLOTHESLINE.half);
      const b = at(yard + 3, CLOTHESLINE.half);
      // The land under it, end to end: on a slope the clothes would brush the ground at its high end.
      const lands = Array.from({ length: 9 }, (_, i) =>
        world.heightAt(
          a.x + ((b.x - a.x) * i) / 8,
          a.z + ((b.z - a.z) * i) / 8,
        ),
      );
      const land = Math.max(...lands);
      if (
        clear(a, 0.1) &&
        clear(b, 0.1) &&
        land - Math.min(...lands) <= CLOTHESLINE.slope
      ) {
        overheads.push({
          id: `${plot.id}/line`,
          kind: 'clothesline',
          place,
          shape: rect(a, b, CLOTHESLINE.width),
          a,
          b,
          bottom: land + CLOTHESLINE.clothes,
          top: land + CLOTHESLINE.line + 0.05,
        });
      } else skipped += 1;
    }
  }

  // A low bough: one mango or jackfruit by each home, its bough reaching towards the home.
  const used = new Set<number>();
  for (const plant of world.plants) {
    if (!BOUGH_TREES.has(plant.kind)) continue;
    let best = -1;
    let bestGap = BOUGH_NEAR;
    homes.forEach((h, i) => {
      const gap = Math.hypot(h.x - plant.x, h.z - plant.z);
      if (gap < bestGap && !used.has(i)) {
        best = i;
        bestGap = gap;
      }
    });
    const home = homes[best];
    if (!home || bestGap < BOUGH.reach + 1) continue;
    const ux = (home.x - plant.x) / bestGap;
    const uz = (home.z - plant.z) / bestGap;
    const a = { x: plant.x + ux * BOUGH.from, z: plant.z + uz * BOUGH.from };
    const b = { x: plant.x + ux * BOUGH.reach, z: plant.z + uz * BOUGH.reach };
    if (!clear(b, 0.3)) continue;
    used.add(best);
    const land = world.heightAt(b.x, b.z);
    overheads.push({
      id: `bough@${plant.zone}/${Math.round(plant.x)},${Math.round(plant.z)}`,
      kind: 'branch',
      place: home.place,
      shape: rect(a, b, BOUGH.width),
      a,
      b,
      bottom: land + BOUGH.bottom,
      top: land + BOUGH.top,
    });
  }
  return { things, overheads, skipped };
}
