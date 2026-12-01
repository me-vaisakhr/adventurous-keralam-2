import type { HullSpec, Slice } from './hull.js';
import { station } from './hull.js';
import type { LoadItem } from './load.js';

/**
 * Anything a vanji carries, given its mass and size: sacks, coconuts, a
 * plantain bunch, a goat, a bicycle, or any new thing without new code.
 * Most go on the floor boards between the thwarts, the first ones either
 * side to keep the boat level, nothing on the poler's platform; a bicycle is
 * laid across the gunwales, its wheels out over each side, as on the
 * kadathu boats, so it needs a hull nearly as wide as it is long. A full
 * floor refuses more. Masses, sizes and fares are estimates. Pure.
 */

export type CargoRest = 'floor' | 'gunwales';

export interface CargoItem {
  kind: string;
  /** kg */
  mass: number;
  /** Along the boat on the floor, across it on the gunwales (m). */
  length: number;
  width: number;
  height: number;
  /** Extra fare on the kadathu (paise). */
  fare: number;
  rests: CargoRest;
}

export const CARGO = {
  riceSack: {
    kind: 'rice-sack',
    mass: 50,
    length: 0.8,
    width: 0.45,
    height: 0.3,
    fare: 10,
    rests: 'floor',
  },
  coconutBunch: {
    kind: 'coconut-bunch',
    mass: 15,
    length: 0.6,
    width: 0.5,
    height: 0.4,
    fare: 5,
    rests: 'floor',
  },
  coconutHeap: {
    kind: 'coconut-heap',
    mass: 60,
    length: 0.9,
    width: 0.7,
    height: 0.3,
    fare: 10,
    rests: 'floor',
  },
  plantainBunch: {
    kind: 'plantain-bunch',
    mass: 20,
    length: 0.9,
    width: 0.4,
    height: 0.4,
    fare: 5,
    rests: 'floor',
  },
  goat: {
    kind: 'goat',
    mass: 30,
    length: 1,
    width: 0.35,
    height: 0.7,
    fare: 10,
    rests: 'floor',
  },
  bicycle: {
    kind: 'bicycle',
    mass: 17,
    length: 1.75,
    width: 0.6,
    height: 0.5,
    fare: 15,
    rests: 'gunwales',
  },
} as const satisfies Record<string, CargoItem>;

export interface Placed {
  item: CargoItem;
  /** Its centre, hull frame (m). */
  x: number;
  y: number;
  z: number;
}

export const STOW = {
  /** Kept clear of a thwart's line, either side (m). */
  thwartClear: 0.15,
  /** The poler's platform at the stern, and the narrow bow, kept clear (m). */
  platform: 1,
  bow: 0.6,
  /** The usable floor as a share of the half-beam. */
  floor: 0.8,
  /** How far a thing laid on the gunwales may stick out over each side (m). */
  overhang: 0.3,
  /** Search step (m). */
  step: 0.05,
} as const;

/** The narrowest half-beam over a stretch of the hull. */
function narrowest(spec: HullSpec, from: number, to: number) {
  let least = Infinity;
  for (let x = from; x <= to + 1e-9; x += STOW.step)
    least = Math.min(least, station(spec, x / spec.length).halfBeam);
  return least;
}

function overlaps(a: Placed, x: number, z: number, item: CargoItem) {
  if (a.item.rests !== item.rests) return false;
  const along =
    item.rests === 'floor'
      ? (a.item.length + item.length) / 2
      : (a.item.width + item.width) / 2;
  const across =
    item.rests === 'floor'
      ? (a.item.width + item.width) / 2
      : (a.item.length + item.length) / 2;
  return Math.abs(a.x - x) < along - 1e-9 && Math.abs(a.z - z) < across - 1e-9;
}

/** A free spot for `item`, nearest midships; undefined if there is none. */
export function placeCargo(
  spec: HullSpec,
  slices: readonly Slice[],
  placed: readonly Placed[],
  item: CargoItem,
): Placed | undefined {
  const half = spec.length / 2;
  const stern = -half + (spec.platform ? STOW.platform : STOW.bow);
  const bow = half - STOW.bow;
  const floorY = Math.min(...slices.map((s) => s.floor));
  const along = item.rests === 'floor' ? item.length : item.width;
  for (let k = 0; k * STOW.step <= half; k += 1) {
    for (const sign of k === 0 ? [1] : [1, -1]) {
      const x = sign * k * STOW.step;
      const from = x - along / 2;
      const to = x + along / 2;
      if (from < stern || to > bow) continue;
      const width = narrowest(spec, from, to);
      if (item.rests === 'gunwales') {
        // Resting on both gunwales, sticking out no more than the overhang.
        if (
          2 * width > item.length ||
          2 * width < item.length - 2 * STOW.overhang
        )
          continue;
        if (placed.some((p) => overlaps(p, x, 0, item))) continue;
        return { item, x, y: spec.depth + item.height / 2, z: 0 };
      }
      if (
        spec.thwarts.some(
          (t) => Math.abs(t * spec.length - x) < along / 2 + STOW.thwartClear,
        )
      )
        continue;
      const room = STOW.floor * width - item.width / 2;
      if (room < 0) continue;
      // Either side first, to keep the boat level, then nearest the middle.
      const zs = [-room, room];
      for (let z = 0; z <= room + 1e-9; z += STOW.step) zs.push(z, -z);
      for (const z of zs)
        if (!placed.some((p) => overlaps(p, x, z, item)))
          return { item, x, y: floorY + item.height / 2, z };
    }
  }
  return undefined;
}

/** The placed item as the boat weighs it: a goat as an animal, the rest as cargo. */
export function toLoad(p: Placed, id: string): LoadItem {
  return {
    id,
    kind: p.item.kind === 'goat' ? 'animal' : 'cargo',
    mass: p.item.mass,
    x: p.x,
    y: p.y,
    z: p.z,
  };
}
