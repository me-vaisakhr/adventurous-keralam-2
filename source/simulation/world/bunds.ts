import { mix, smoothstep } from '../land.js';
import { BUND_RIDGE, KEEP, PADDY } from '../paddy.js';
import type { Area } from '../village.js';

/**
 * The big map's bunds (varambu): the reference paddy field's (terrain.paddy-field) narrow earth ridges, one round
 * every field. A bund between two fields stands PADDY.bund.height over the higher field's floor, with a notch cut
 * where it spills to the lower one at the water the crop keeps; a bund on a block's edge stands as high over its own
 * field. Each weaves a little along its length and its crest is uneven, as the reference's, so none is ruler-straight.
 * The land puts them on the ground (`land.ts`); the paddy layer draws them (apps/client/src/world/paddy-layer.ts).
 */

/** Fields closer than this (m) share the bund between them. */
export const SHARED_GAP = 1.5;
/** A bund on a block's edge has its centre line this far outside its field (m): half `fieldBlock`'s gap. */
export const OUTER_BUND = 0.4;
/** The centre line weaves by these (size m, rate per m) either side; the crest rises and falls this much (m). */
const WEAVE = [
  { size: 0.06, rate: 0.55 },
  { size: 0.03, rate: 1.7 },
] as const;
const LUMPS = 0.03;
/** The notch's sides slope over this (m). */
const NOTCH_SIDE = 0.12;
/** The notch's sill lies this far under the upper field's water, so a trickle shows in it (m). */
const NOTCH_SILL = 0.01;

export interface Bund {
  /** Runs along x, its centre line at z = `at`; else along z at x = `at`. */
  alongX: boolean;
  at: number;
  /** Its ends (m along). */
  from: number;
  to: number;
  /** Its crest (m), before the lumps. */
  crest: number;
  /** Its notch: where (m along), and its sill (m). */
  notch?: { s: number; sill: number };
  /** Its weave's and lumps' phase. */
  phase: number;
}

export interface LevelField {
  area: Area;
  /** Its floor (m). */
  level: number;
}

/** The space between two areas along each axis (negative where they overlap). */
const gaps = (a: Area, b: Area) => ({
  x: Math.max(a.minX - b.maxX, b.minX - a.maxX),
  z: Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ),
});

/** Every field's bunds: one on each side, shared with the field across a gap narrower than SHARED_GAP. */
export function bundsOf(fields: readonly LevelField[]): Bund[] {
  const bunds: Bund[] = [];
  const top = PADDY.bund.height;
  fields.forEach((field, i) => {
    const { area } = field;
    // Each side: along x (north −z, south +z) or along z (west −x, east +x).
    const sides = [
      { alongX: true, edge: area.minZ, out: -1 },
      { alongX: true, edge: area.maxZ, out: 1 },
      { alongX: false, edge: area.minX, out: -1 },
      { alongX: false, edge: area.maxX, out: 1 },
    ] as const;
    for (const side of sides) {
      let neighbour: { j: number; gap: number } | undefined;
      fields.forEach((other, j) => {
        if (j === i) return;
        const g = gaps(area, other.area);
        const [across, along] = side.alongX ? [g.z, g.x] : [g.x, g.z];
        const beyond = side.alongX
          ? side.out > 0
            ? other.area.minZ >= area.maxZ
            : other.area.maxZ <= area.minZ
          : side.out > 0
            ? other.area.minX >= area.maxX
            : other.area.maxX <= area.minX;
        if (beyond && across >= 0 && across < SHARED_GAP && along < 0)
          neighbour = { j, gap: across };
      });
      // A shared bund is made once, by the first of its two fields.
      if (neighbour && neighbour.j < i) continue;
      const half = neighbour ? neighbour.gap / 2 : OUTER_BUND;
      const [from, to] = side.alongX
        ? [area.minX, area.maxX]
        : [area.minZ, area.maxZ];
      const other = neighbour && fields[neighbour.j];
      const high = Math.max(field.level, other?.level ?? field.level);
      const low = Math.min(field.level, other?.level ?? field.level);
      bunds.push({
        alongX: side.alongX,
        at: side.edge + side.out * half,
        // Out to where it crosses the bunds at its ends, and a little past, inside their crests.
        from: from - half - 0.1,
        to: to + half + 0.1,
        crest: high + top,
        ...(other && high - low > 0.01
          ? {
              notch: {
                s: (from + to) / 2,
                sill: high + KEEP.growing - NOTCH_SILL,
              },
            }
          : {}),
        phase: (i * 4 + sides.indexOf(side)) * 1.37,
      });
    }
  });
  return bunds;
}

/** Its centre line (across, m) at `s` m along. */
export const bundCentre = (b: Bund, s: number): number =>
  WEAVE.reduce(
    (at, w, k) => at + w.size * Math.sin(w.rate * s + b.phase * (k + 1)),
    b.at,
  );

/** Its crest (m) at `s` m along: uneven, and cut down at its notch. */
export function bundCrest(b: Bund, s: number): number {
  const crest =
    b.crest + LUMPS * Math.sin(0.8 * s + b.phase) * Math.cos(0.33 * s);
  if (!b.notch) return crest;
  const d = Math.abs(s - b.notch.s);
  return mix(
    b.notch.sill,
    crest,
    smoothstep(PADDY.notch / 2, PADDY.notch / 2 + NOTCH_SIDE, d),
  );
}

/** How far a bank `d` m from a centre line has fallen from the crest toward the ground (0 crest – 1 ground). */
export const bundFall = (d: number): number =>
  smoothstep(BUND_RIDGE.top, BUND_RIDGE.foot, d);

/** The ground at (x, z) with this bund on it, over `ground` (m). */
export function onBund(b: Bund, x: number, z: number, ground: number): number {
  const [s, across] = b.alongX ? [x, z] : [z, x];
  if (s < b.from || s > b.to) return ground;
  const d = Math.abs(across - bundCentre(b, s));
  if (d >= BUND_RIDGE.foot) return ground;
  const crest = bundCrest(b, s);
  return Math.max(ground, crest - (crest - ground) * bundFall(d));
}

/** The ground a bund covers, for an index (m). */
export const bundArea = (b: Bund): Area => {
  const reach = BUND_RIDGE.foot + WEAVE.reduce((n, w) => n + w.size, 0);
  return b.alongX
    ? { minX: b.from, maxX: b.to, minZ: b.at - reach, maxZ: b.at + reach }
    : { minX: b.at - reach, maxX: b.at + reach, minZ: b.from, maxZ: b.to };
};
