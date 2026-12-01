import type { GreeneryKind, GreeneryZone } from './types.js';

export interface Plant {
  zone: string;
  kind: GreeneryKind;
  x: number;
  z: number;
  /** Radians about +y. */
  turn: number;
  /** 0.8–1.2 of the kind's size. */
  scale: number;
}

/** A small seeded generator (mulberry32): the same seed gives the same plants on server and client. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(
  kinds: GreeneryZone['kinds'],
  roll: number,
): GreeneryKind | undefined {
  const total = kinds.reduce((sum, k) => sum + k.share, 0);
  let left = roll * total;
  for (const k of kinds) {
    left -= k.share;
    if (left <= 0) return k.kind;
  }
  return kinds[kinds.length - 1]?.kind;
}

/** Cells are keyed as column × KEY + row, offset so negative columns and rows stay distinct. */
const KEY = 1 << 20;
const keyOf = (column: number, row: number) =>
  (column + KEY / 2) * KEY + (row + KEY / 2);

/** Plants over each zone, none where `excluded` says so, none closer than the zone's spacing. */
export function scatterGreenery(
  zones: readonly GreeneryZone[],
  excluded: (
    x: number,
    z: number,
    kind: GreeneryKind,
    scale: number,
  ) => boolean,
): Plant[] {
  const plants: Plant[] = [];
  for (const zone of zones) {
    const random = seeded(zone.seed);
    const step = zone.spacing;
    const kept: Plant[] = [];
    // Kept plants filed by cells twice the spacing: one nearer than `step` lies in this cell or the eight round it.
    const cell = step * 2;
    const filed = new Map<number, Plant[]>();
    const tooNear = (px: number, pz: number): boolean => {
      const column = Math.floor(px / cell);
      const row = Math.floor(pz / cell);
      for (let c = column - 1; c <= column + 1; c += 1)
        for (let r = row - 1; r <= row + 1; r += 1)
          if (
            filed
              .get(keyOf(c, r))
              ?.some((p) => Math.hypot(p.x - px, p.z - pz) < step)
          )
            return true;
      return false;
    };
    for (let x = zone.area.minX; x < zone.area.maxX; x += step)
      for (let z = zone.area.minZ; z < zone.area.maxZ; z += step) {
        const px = x + random() * step;
        const pz = z + random() * step;
        const kind = pick(zone.kinds, random());
        const turn = random() * Math.PI * 2;
        const scale = 0.8 + random() * 0.4;
        if (
          !kind ||
          px > zone.area.maxX ||
          pz > zone.area.maxZ ||
          tooNear(px, pz) ||
          excluded(px, pz, kind, scale)
        )
          continue;
        const plant = { zone: zone.id, kind, x: px, z: pz, turn, scale };
        kept.push(plant);
        const key = keyOf(Math.floor(px / cell), Math.floor(pz / cell));
        const list = filed.get(key);
        if (list) list.push(plant);
        else filed.set(key, [plant]);
      }
    plants.push(...kept);
  }
  return plants;
}
