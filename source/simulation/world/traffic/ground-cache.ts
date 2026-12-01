import { newSample, sampleGround } from '../../road/ground.js';
import type { RoadNetwork } from '../../road/network.js';
import type { TyreGround } from '../../tyre.js';
import { GRADE_REACH, type BigMapGround } from './ground.js';

/**
 * The big map's ground as `bigMapGround` gives it, read from a grid of samples kept as they are first asked for: the
 * height eased between the four corners about the point, the tyre ground and the wet of the nearest. The ground never
 * changes, so the near vehicles' sims (each asking for every wheel every substep) share one grid: a full sample of the
 * roads and the land costs tens of microseconds on the big map, a grid read a fraction of one. Cells of `CELL` m keep
 * the camber, a speed breaker's hump and the shoulder's fall; a bridge kerb's step is eased over one cell. Kept in tiles;
 * past `MOST` tiles it starts again.
 */

/** The grid's spacing (m); a tile's side in corners (a power of two), the most tiles kept (about 9 bytes a corner). */
const CELL = 0.25;
const SIDE = 64;
const MOST = 600;
/** Tile indices are offset by this to key them as one small whole number (the map is far smaller). */
const OFFSET = 1024;
const GROUNDS: readonly TyreGround[] = ['tar', 'laterite', 'mud', 'grass'];

/** A tile of corners: sampled or not (NaN height), the height, the ground (an index into `GROUNDS`), the wet. */
interface Tile {
  height: Float32Array;
  ground: Uint8Array;
  wet: Float32Array;
}

export function cachedBigMapGround(network: RoadNetwork): BigMapGround {
  const tiles = new Map<number, Tile>();
  const sample = newSample();
  let lastKey = Number.NaN;
  let last: Tile | undefined;
  const tileOf = (ti: number, tj: number): Tile => {
    const key = (ti + OFFSET) * 2 * OFFSET + (tj + OFFSET);
    if (key === lastKey && last) return last;
    let tile = tiles.get(key);
    if (!tile) {
      if (tiles.size >= MOST) tiles.clear();
      tile = {
        height: new Float32Array(SIDE * SIDE).fill(Number.NaN),
        ground: new Uint8Array(SIDE * SIDE),
        wet: new Float32Array(SIDE * SIDE),
      };
      tiles.set(key, tile);
    }
    lastKey = key;
    last = tile;
    return tile;
  };
  /** The corner (i, j)'s tile with the corner sampled, and its index in it. */
  let at = 0;
  const corner = (i: number, j: number): Tile => {
    const tile = tileOf(Math.floor(i / SIDE), Math.floor(j / SIDE));
    at = (i & (SIDE - 1)) * SIDE + (j & (SIDE - 1));
    if (Number.isNaN(tile.height[at])) {
      sampleGround(network, i * CELL, j * CELL, sample);
      tile.height[at] = sample.height;
      tile.ground[at] = GROUNDS.indexOf(sample.ground);
      tile.wet[at] = sample.wet;
    }
    return tile;
  };
  const height = (i: number, j: number) => corner(i, j).height[at] ?? 0;
  /** The four corners about (x, z) eased between; read from one tile when they all lie in it (most points). */
  const heightAt = (x: number, z: number) => {
    const u = x / CELL;
    const v = z / CELL;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const s = u - i;
    const t = v - j;
    const li = i & (SIDE - 1);
    const lj = j & (SIDE - 1);
    if (li < SIDE - 1 && lj < SIDE - 1) {
      const tile = corner(i, j);
      const k = at;
      const h = tile.height;
      if (
        Number.isNaN(h[k + SIDE]) ||
        Number.isNaN(h[k + 1]) ||
        Number.isNaN(h[k + SIDE + 1])
      ) {
        corner(i + 1, j);
        corner(i, j + 1);
        corner(i + 1, j + 1);
      }
      const a = h[k] ?? 0;
      const b = h[k + SIDE] ?? 0;
      const c = h[k + 1] ?? 0;
      const d = h[k + SIDE + 1] ?? 0;
      return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
    }
    return (
      (height(i, j) * (1 - s) + height(i + 1, j) * s) * (1 - t) +
      (height(i, j + 1) * (1 - s) + height(i + 1, j + 1) * s) * t
    );
  };
  const nearest = (x: number, z: number) =>
    corner(Math.round(x / CELL), Math.round(z / CELL));
  return {
    heightAt,
    ground: (x, z) => GROUNDS[nearest(x, z).ground[at] ?? 0] ?? 'tar',
    wetAt: (x, z) => nearest(x, z).wet[at] ?? 0,
    gradeAhead(x, z, heading) {
      const ahead = heightAt(
        x + Math.cos(heading) * GRADE_REACH,
        z - Math.sin(heading) * GRADE_REACH,
      );
      return (ahead - heightAt(x, z)) / GRADE_REACH;
    },
  };
}
