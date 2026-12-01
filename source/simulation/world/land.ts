import { landHeightAt, mix, smoothstep } from '../land.js';
import { village, type Area, type Spot } from '../village.js';
import { WATER } from '../water-bodies.js';
import { bundArea, bundsOf, onBund, OUTER_BUND, type Bund } from './bunds.js';
import { buildCellIndex, near, type CellIndex } from './index-grid.js';
import type {
  Cliff,
  Hill,
  LandConfig,
  PaddyField,
  Pond,
  WaterKind,
  WaterLine,
} from './types.js';

export interface LandInput {
  land: LandConfig;
  hills?: readonly Hill[];
  cliffs?: readonly Cliff[];
  /** Plots levelled as flats. */
  flats?: readonly Area[];
  paddy?: readonly PaddyField[];
  water?: readonly WaterLine[];
  ponds?: readonly Pond[];
  /**
   * Today's village: inside it the ground is today's (`landHeightAt`). Its edge is the seam where today's greybox
   * ground ends; the new land meets it there at today's height and blends to its own over LEGACY_FADE beyond.
   */
  legacy?: Area;
}

/** A water line's surface along its length, sampled every PROFILE_STEP m (and at its end). */
export interface WaterProfile {
  id: string;
  /** Each sample's place: metres along the line, and where it is. */
  s: Float64Array;
  x: Float64Array;
  z: Float64Array;
  /** The water's surface there (m). */
  surface: Float64Array;
  /** The lower of its two banks there: the land at the water's edge, before the channel is cut (m). */
  bank: Float64Array;
}

export interface Land {
  /** The ground without roads (m). Roads lay their own surface over it (roads kit `heightAt`). */
  heightAt(x: number, z: number): number;
  /** The water's depth over the ground here (m); 0 on dry ground. */
  waterAt(x: number, z: number): number;
  /** The natural ground: plain, rise, roll and hills, before plots are levelled or water carved (m). */
  rawAt(x: number, z: number): number;
  /** Each water line's surface and banks along it, in the order given. */
  lines: readonly WaterProfile[];
  /** The paddy fields' bunds (`bunds.ts`), on the ground in `heightAt`. */
  bunds: readonly Bund[];
  /** How far the bunds raise the ground here over the ground under them (m); 0 off them. */
  bundAt(x: number, z: number): number;
}

const CELL = 64;
const FLAT_BLEND = 2;
/** The steepest a flat's blend into the land may average (rise over run); smoothstep peaks at 1.5 × this. */
const BANK_GRADE = 0.2;
const BANK = 3;
const POND_BANK = 1.5;
/** A pond's (and by default a water line's) surface lies this far under its bank (m). */
const FREEBOARD = 0.4;
/** A water line's surface is sampled this often along it (m). */
export const PROFILE_STEP = 1;
/** Left to itself, water falls at least this much per metre along its line… */
const LEAST_FALL = 0.0005;
/** …and drops to the water it runs into no steeper than this (rise over run): a hill stream may cascade. */
const MOUTH_FALL: Readonly<Record<WaterKind, number>> = {
  river: 0.08,
  canal: 0.08,
  stream: 0.3,
};
/** A channel's earth banks rise this steeply from the water's edge to the land (rise over run; today's canal's 1:1). */
const BANK_SLOPE = 1;
/** The bank is read this far outside the water's edge (m); the land above it this far out, for how far to cut it. */
const BANK_READ = 0.25;
const BANK_PROBES = [3, 8] as const;
/** A water line's end this close to today's village's edge (m) meets today's thodu there, if the thodu runs there. */
const SEAM_TOUCH = 0.5;
/** A channel cuts its banks back at most this far past its edge (m). */
const MOST_BANK = 40;
/** Beyond today's village the land blends from today's ground at the seam to the new land over this distance (m). */
export const LEGACY_FADE = 20;
const LEVEL_STEP = 0.05;
/** A cliff's face falls over this much (m) at its lip; its floor rises back to the land over `CLIFF_BLEND` at its far end and sides. */
const CLIFF_LIP = 0.3;
const CLIFF_BLEND = 1.5;
const ROLL_WAVES = [
  { x: 1 / 23, z: 1 / 31, share: 0.6 },
  { x: -1 / 41, z: 1 / 17, share: 0.4 },
] as const;

interface Segment {
  line: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Metres along its line at `a`, and its own length. */
  s: number;
  length: number;
}

const grow = (a: Area, by: number): Area => ({
  minX: a.minX - by,
  maxX: a.maxX + by,
  minZ: a.minZ - by,
  maxZ: a.maxZ + by,
});
/** Distance from a point to an area (0 inside). */
const outside = (a: Area, x: number, z: number) =>
  Math.hypot(
    Math.max(a.minX - x, 0, x - a.maxX),
    Math.max(a.minZ - z, 0, z - a.maxZ),
  );
const centre = (a: Area): Spot => ({
  x: (a.minX + a.maxX) / 2,
  z: (a.minZ + a.maxZ) / 2,
});
const level = (h: number) => Math.round(h / LEVEL_STEP) * LEVEL_STEP;
/** Strictly inside an area: its edge is not. */
const within = (a: Area, x: number, z: number) =>
  x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ;
const clamp = (v: number, low: number, high: number) =>
  Math.min(high, Math.max(low, v));

/** Today's canal at (x, z), if it runs there: its rim (the land along its middle), as the greybox grades it. */
function todayCanalRim(x: number, z: number): number | undefined {
  const { area } = village.canal;
  if (x < area.minX || x > area.maxX || z < area.minZ || z > area.maxZ)
    return undefined;
  return landHeightAt({ x, z: (area.minZ + area.maxZ) / 2 });
}

/**
 * Today's village's ground as its greybox draws it (village-greybox.ts): the land, and in the canal its 1:1 earth
 * banks down to its bed. Where the canal crosses the seam, this is what the new land meets.
 */
function todayGroundAt(x: number, z: number): number {
  const rim = todayCanalRim(x, z);
  if (rim === undefined) return landHeightAt({ x, z });
  const { area, waterDepth } = village.canal;
  const bank = Math.min(z - area.minZ, area.maxZ - z);
  return rim - waterDepth * Math.min(1, bank / waterDepth);
}

/** A water line laid out: its segments' starts along it, its length, half its width. */
interface Line {
  config: WaterLine;
  half: number;
  /** Metres along the line at each point. */
  along: number[];
  length: number;
}

function lineOf(config: WaterLine): Line {
  const along = [0];
  for (let i = 1; i < config.points.length; i += 1) {
    const a = config.points[i - 1];
    const b = config.points[i];
    along.push(
      (along[i - 1] ?? 0) + (a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0),
    );
  }
  return {
    config,
    half: config.width / 2,
    along,
    length: along[along.length - 1] ?? 0,
  };
}

/** The point `s` m along a line, and its unit direction there. */
function pointAlong(line: Line, s: number): Spot & { dx: number; dz: number } {
  const { points } = line.config;
  let i = 1;
  while (i < points.length - 1 && (line.along[i] ?? 0) < s) i += 1;
  const a = points[i - 1] ?? points[0] ?? { x: 0, z: 0 };
  const b = points[i] ?? a;
  const from = line.along[i - 1] ?? 0;
  const span = (line.along[i] ?? from) - from;
  const t = span > 0 ? clamp((s - from) / span, 0, 1) : 0;
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    dx: (b.x - a.x) / len,
    dz: (b.z - a.z) / len,
  };
}

/** A profile's value `s` m along its line (straight between samples). */
function sampleAt(s: Float64Array, values: Float64Array, at: number): number {
  const n = s.length;
  const i = clamp(Math.floor(at / PROFILE_STEP), 0, Math.max(0, n - 2));
  const s0 = s[i] ?? 0;
  const s1 = s[i + 1] ?? s0;
  const t = s1 > s0 ? clamp((at - s0) / (s1 - s0), 0, 1) : 0;
  const v0 = values[i] ?? 0;
  return v0 + ((values[i + 1] ?? v0) - v0) * t;
}

/** How far (x, z) is from a segment, and how far along it (0…1) its nearest point lies. */
function nearestOnSegment(
  s: Segment,
  x: number,
  z: number,
): { d: number; t: number } {
  const vx = s.bx - s.ax;
  const vz = s.bz - s.az;
  const t = Math.max(
    0,
    Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / (vx * vx + vz * vz || 1)),
  );
  return { d: Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t)), t };
}

export function buildLand(input: LandInput): Land {
  const { land } = input;
  const hills = input.hills ?? [];
  const hillIndex = buildCellIndex(
    hills.map((h) =>
      grow({ minX: h.x, maxX: h.x, minZ: h.z, maxZ: h.z }, h.radius),
    ),
    CELL,
  );

  const raw = (x: number, z: number): number => {
    let h =
      land.plain +
      land.rise.height * smoothstep(land.rise.from, land.rise.to, x);
    for (const w of ROLL_WAVES)
      h += land.roll * w.share * Math.sin(x * w.x) * Math.cos(z * w.z);
    for (const i of near(hillIndex, x, z)) {
      const hill = hills[i];
      if (!hill) continue;
      const d = Math.hypot(x - hill.x, z - hill.z) / hill.radius;
      if (d < 1) h += hill.height * (1 - smoothstep(0, 1, d));
    }
    return h;
  };

  const legacy = input.legacy;
  /** The point of today's village's edge nearest (x, z). */
  const seam = (a: Area, x: number, z: number): Spot => ({
    x: clamp(x, a.minX, a.maxX),
    z: clamp(z, a.minZ, a.maxZ),
  });
  /**
   * The natural ground, blended from today's ground at the seam to the new land over LEGACY_FADE. `canal: false`
   * leaves today's canal out of today's ground (its banks' land): what a water line's banks are read from.
   */
  const base = (x: number, z: number, canal = true): number => {
    if (!legacy) return raw(x, z);
    const d = outside(legacy, x, z);
    if (d >= LEGACY_FADE) return raw(x, z);
    const at = seam(legacy, x, z);
    return mix(
      canal ? todayGroundAt(at.x, at.z) : landHeightAt(at),
      raw(x, z),
      smoothstep(0, LEGACY_FADE, d),
    );
  };

  // Each flat blends into the land round it no steeper than BANK_GRADE, so a terrace's bank can be walked.
  const flats = (input.flats ?? []).map((area) => {
    const c = centre(area);
    const at = level(base(c.x, c.z));
    const relief = Math.max(
      ...[
        [area.minX, area.minZ],
        [area.maxX, area.minZ],
        [area.minX, area.maxZ],
        [area.maxX, area.maxZ],
        [c.x, area.minZ],
        [c.x, area.maxZ],
        [area.minX, c.z],
        [area.maxX, c.z],
      ].map(([x = 0, z = 0]) => Math.abs(base(x, z) - at)),
    );
    return {
      area,
      level: at,
      blend: Math.max(FLAT_BLEND, relief / BANK_GRADE),
    };
  });
  const flatIndex = buildCellIndex(
    flats.map((f) => grow(f.area, f.blend)),
    CELL,
  );
  // Each field is level, `sink` under the land at its middle; past its outer bund the ground blends back to the land
  // no steeper than BANK_GRADE (as a flat's), so no field is a box cut in the land.
  const fields = (input.paddy ?? []).map((field) => {
    const c = centre(field.area);
    const at = level(base(c.x, c.z) - field.sink);
    const { area } = field;
    const relief = Math.max(
      ...[
        [area.minX, area.minZ],
        [area.maxX, area.minZ],
        [area.minX, area.maxZ],
        [area.maxX, area.maxZ],
      ].map(([x = 0, z = 0]) => Math.abs(base(x, z) - at)),
    );
    return {
      area,
      level: at,
      blend: Math.max(FLAT_BLEND, relief / BANK_GRADE),
    };
  });
  const fieldIndex = buildCellIndex(
    fields.map((f) => grow(f.area, OUTER_BUND + f.blend)),
    CELL,
  );
  const bunds = bundsOf(fields);
  const bundIndex = buildCellIndex(bunds.map(bundArea), CELL);
  /**
   * The fields' ground over `h`: a field's floor inside it; between fields (under their bund) and out to a block's
   * outer bund, the near floors, weighted by nearness; past that, back to `h` over the fields' blend.
   */
  const fieldGround = (x: number, z: number, h: number): number => {
    let total = 0;
    let levels = 0;
    let blends = 0;
    let nearest = Infinity;
    for (const i of near(fieldIndex, x, z)) {
      const f = fields[i];
      if (!f) continue;
      const d = outside(f.area, x, z);
      if (d === 0) return f.level;
      const w = 1 / (d + 0.05) ** 2;
      total += w;
      levels += w * f.level;
      blends += w * f.blend;
      nearest = Math.min(nearest, d);
    }
    if (total === 0) return h;
    return mix(
      levels / total,
      h,
      smoothstep(OUTER_BUND, OUTER_BUND + blends / total, nearest),
    );
  };
  /** The bunds' top over the ground `h` under them. */
  const bundGround = (x: number, z: number, h: number): number => {
    let top = h;
    for (const i of near(bundIndex, x, z)) {
      const b = bunds[i];
      if (b) top = Math.max(top, onBund(b, x, z, h));
    }
    return top;
  };
  const ponds = input.ponds ?? [];
  const pondIndex = buildCellIndex(
    ponds.map((p) => grow(p.area, POND_BANK)),
    CELL,
  );
  const pondAt = (x: number, z: number) => {
    for (const i of near(pondIndex, x, z)) {
      const pond = ponds[i];
      if (!pond) continue;
      const d = outside(pond.area, x, z);
      if (d === 0) return { carve: pond.depth, wet: true };
      if (d < POND_BANK)
        return { carve: pond.depth * (1 - d / POND_BANK), wet: false };
    }
    return { carve: 0, wet: false };
  };

  const cliffs = input.cliffs ?? [];
  /** How far the cliffs drop the land here (m). */
  const cliffDrop = (x: number, z: number): number => {
    let most = 0;
    for (const c of cliffs) {
      const along = (x - c.x) * c.facing.x + (z - c.z) * c.facing.z;
      const across = Math.abs((x - c.x) * c.facing.z - (z - c.z) * c.facing.x);
      if (along <= -CLIFF_LIP || along >= c.depth || across >= c.width / 2)
        continue;
      const drop =
        c.drop *
        smoothstep(-CLIFF_LIP, 0, along) *
        (1 - smoothstep(c.depth - CLIFF_BLEND, c.depth, along)) *
        (1 - smoothstep(c.width / 2 - CLIFF_BLEND, c.width / 2, across));
      most = Math.max(most, drop);
    }
    return most;
  };

  /** The ground before water is carved, under the bunds. */
  const underBunds = (x: number, z: number, canal = true): number => {
    let h = base(x, z, canal) - cliffDrop(x, z);
    for (const i of near(flatIndex, x, z)) {
      const f = flats[i];
      if (!f) continue;
      const d = outside(f.area, x, z);
      if (d < f.blend) h = mix(f.level, h, smoothstep(0, f.blend, d));
    }
    return fieldGround(x, z, h);
  };
  const dryAt = (x: number, z: number, canal = true): number => {
    const h = underBunds(x, z, canal);
    return bundGround(x, z, h);
  };

  // Water lines: each one's surface along it (its profile), then its channel cut under that.
  const lines = (input.water ?? []).map(lineOf);
  const segments: Segment[] = lines.flatMap((line, k) =>
    line.config.points.slice(1).map((b, i) => {
      const a = line.config.points[i] ?? b;
      const from = line.along[i] ?? 0;
      return {
        line: k,
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        s: from,
        length: (line.along[i + 1] ?? from) - from,
      };
    }),
  );
  /** Today's thodu's surface where a line meets it on the seam, if it does. */
  const todayLevel = (p: Spot | undefined): number | undefined => {
    if (!legacy || !p || outside(legacy, p.x, p.z) > SEAM_TOUCH)
      return undefined;
    const at = seam(legacy, p.x, p.z);
    const rim = todayCanalRim(at.x, at.z);
    return rim === undefined ? undefined : rim - WATER.canal.below;
  };
  /** `s` m along a line: where, its lower bank (the land at the water's edge), and the highest land near its banks. */
  const banksAt = (line: Line, s: number) => {
    const p = pointAlong(line, s);
    const side = (off: number) => [
      dryAt(p.x - p.dz * off, p.z + p.dx * off, false),
      dryAt(p.x + p.dz * off, p.z - p.dx * off, false),
    ];
    const low = Math.min(...side(line.half + BANK_READ));
    const high = Math.max(
      low,
      ...BANK_PROBES.flatMap((off) => side(line.half + off)),
    );
    return { p, low, high };
  };
  const profiles: WaterProfile[] = [];
  const reaches: number[] = [];
  const building = new Set<number>();
  /** The surface of another water line (not one still being worked out) at `p`, when `p` lies in its water. */
  const receiving = (self: number, p: Spot | undefined): number | undefined => {
    if (!p) return undefined;
    for (const seg of segments) {
      const line = lines[seg.line];
      if (seg.line === self || building.has(seg.line) || !line) continue;
      const { d, t } = nearestOnSegment(seg, p.x, p.z);
      if (d >= line.half) continue;
      const profile = profileOf(seg.line, line);
      return sampleAt(profile.s, profile.surface, seg.s + t * seg.length);
    }
    return undefined;
  };
  function profileOf(k: number, line: Line): WaterProfile {
    const made = profiles[k];
    if (made) return made;
    building.add(k);
    const { config, length } = line;
    const n = Math.max(2, Math.ceil(length / PROFILE_STEP) + 1);
    const s = new Float64Array(n);
    const x = new Float64Array(n);
    const z = new Float64Array(n);
    const bank = new Float64Array(n);
    const high = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
      s[i] = Math.min(i * PROFILE_STEP, length);
      const b = banksAt(line, s[i] ?? 0);
      x[i] = b.p.x;
      z[i] = b.p.z;
      bank[i] = b.low;
      high[i] = b.high;
    }
    const last = config.points.length - 1;
    const given = new Map((config.surface ?? []).map((l) => [l.at, l.level]));
    const start =
      given.get(0) ??
      todayLevel(config.points[0]) ??
      (bank[0] ?? 0) - FREEBOARD;
    const end =
      given.get(last) ??
      todayLevel(config.points[last]) ??
      receiving(k, config.points[last]) ??
      (bank[n - 1] ?? 0) - FREEBOARD;
    const surface = new Float64Array(n);
    if (config.surface && config.surface.length > 0) {
      // Given: straight by length between the given levels and the ends.
      const anchors = [
        { s: 0, level: start },
        ...config.surface
          .filter((l) => l.at > 0 && l.at < last)
          .map((l) => ({ s: line.along[l.at] ?? 0, level: l.level })),
        { s: length, level: end },
      ].sort((a, b) => a.s - b.s);
      for (let i = 0; i < n; i += 1) {
        const at = s[i] ?? 0;
        let j = 1;
        while (j < anchors.length - 1 && (anchors[j]?.s ?? 0) < at) j += 1;
        const a = anchors[j - 1] ?? { s: 0, level: start };
        const b = anchors[j] ?? a;
        surface[i] =
          b.s > a.s
            ? a.level + ((b.level - a.level) * (at - a.s)) / (b.s - a.s)
            : a.level;
      }
    } else {
      // Following the land: falling at least LEAST_FALL, never over its banks, dropping to its end level at the mouth.
      let r = start;
      for (let i = 0; i < n; i += 1) {
        const at = s[i] ?? 0;
        if (i > 0)
          r = Math.min(
            r - LEAST_FALL * (at - (s[i - 1] ?? 0)),
            (bank[i] ?? 0) - FREEBOARD,
          );
        surface[i] = Math.min(r, end + (length - at) * MOUTH_FALL[config.kind]);
      }
    }
    let relief = 0;
    for (let i = 0; i < n; i += 1)
      relief = Math.max(relief, (high[i] ?? 0) - (surface[i] ?? 0));
    reaches[k] = clamp(relief / BANK_SLOPE + 1, BANK, MOST_BANK);
    building.delete(k);
    const profile = { id: config.id, s, x, z, surface, bank };
    profiles[k] = profile;
    return profile;
  }
  const water = lines.map((line, k) => profileOf(k, line));
  const segmentIndex: CellIndex = buildCellIndex(
    segments.map((seg) =>
      grow(
        {
          minX: Math.min(seg.ax, seg.bx),
          maxX: Math.max(seg.ax, seg.bx),
          minZ: Math.min(seg.az, seg.bz),
          maxZ: Math.max(seg.az, seg.bz),
        },
        (lines[seg.line]?.half ?? 0) + (reaches[seg.line] ?? BANK),
      ),
    ),
    CELL,
  );
  /**
   * The channels here: the ground they cut (its bed curving up from `depth` under the surface in the middle to the
   * surface at the edge, then earth banks at BANK_SLOPE up to the land) and the lowest water surface over this point;
   * both infinite where no channel reaches.
   */
  const channel = (x: number, z: number) => {
    let ground = Number.POSITIVE_INFINITY;
    let surface = Number.POSITIVE_INFINITY;
    for (const i of near(segmentIndex, x, z)) {
      const seg = segments[i];
      const line = seg ? lines[seg.line] : undefined;
      const profile = seg ? water[seg.line] : undefined;
      if (!seg || !line || !profile) continue;
      const { d, t } = nearestOnSegment(seg, x, z);
      if (d >= line.half + (reaches[seg.line] ?? BANK)) continue;
      const level = sampleAt(
        profile.s,
        profile.surface,
        seg.s + t * seg.length,
      );
      const wet = d < line.half;
      ground = Math.min(
        ground,
        wet
          ? level - line.config.depth * (1 - (d / line.half) ** 2)
          : level + (d - line.half) * BANK_SLOPE,
      );
      if (wet) surface = Math.min(surface, level);
    }
    return { ground, surface };
  };

  /**
   * Where today's canal crosses the seam, `base` already holds its bed (todayGroundAt), so a new channel carved there
   * would cut the bed again. The carved ground fades in from today's bed instead, and the two beds meet.
   */
  const canalSeam = (x: number, z: number, ground: number): number => {
    if (!legacy) return ground;
    const d = outside(legacy, x, z);
    if (d >= LEGACY_FADE) return ground;
    const at = seam(legacy, x, z);
    if (todayCanalRim(at.x, at.z) === undefined) return ground;
    return Math.max(
      ground,
      mix(todayGroundAt(at.x, at.z), ground, smoothstep(0, LEGACY_FADE, d)),
    );
  };

  const heightAt = (x: number, z: number): number =>
    legacy && within(legacy, x, z)
      ? landHeightAt({ x, z })
      : canalSeam(
          x,
          z,
          Math.min(dryAt(x, z) - pondAt(x, z).carve, channel(x, z).ground),
        );

  const waterAt = (x: number, z: number): number => {
    // Inside today's village its own water is drawn by the legacy block.
    if (legacy && within(legacy, x, z)) return 0;
    const ground = heightAt(x, z);
    const c = channel(x, z);
    const pond = pondAt(x, z).wet ? dryAt(x, z) - FREEBOARD - ground : 0;
    const own = Number.isFinite(c.surface) ? c.surface - ground : 0;
    return Math.max(0, pond, own);
  };

  const bundAt = (x: number, z: number): number => {
    if (legacy && within(legacy, x, z)) return 0;
    const h = underBunds(x, z);
    return bundGround(x, z, h) - h;
  };

  return { heightAt, waterAt, rawAt: raw, lines: water, bunds, bundAt };
}
