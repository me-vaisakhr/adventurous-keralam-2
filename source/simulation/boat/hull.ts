/**
 * A vanji's hull as numbers: one description makes the ferry vanji, the
 * sand vanji, the one-man vallam or any size between. The hull is cut into
 * slices along its length; each slice's cross-section is a small polygon
 * (keel, chine, gunwale on each side), so the water it pushes aside at any
 * heave, trim and heel is found by clipping that polygon at the waterline
 * rather than from a draught table. Hull frame: origin at the keel's lowest
 * point midships, x forward (bow +), y up, z to the right. Pure, so it is
 * unit-tested. Sizes are estimates (art/records/m11-vanji.md): no measured
 * 1980s figures were found.
 */

export type DriveKind = 'pole' | 'paddle' | 'oar';

export interface HullSpec {
  /** m */
  length: number;
  beam: number;
  /** Midships, keel to gunwale (m). */
  depth: number;
  /** How much higher the gunwale is at the ends than midships (m). */
  sheer: number;
  /** How much higher the keel is at the ends than midships (m). */
  rocker: number;
  /** 0 a flat bottom … 1 a V. */
  deadrise: number;
  /** Hull, thwarts and boards (kg). */
  mass: number;
  /** Of the planking (kg/m³): the hull's own volume is mass / woodDensity. */
  woodDensity: number;
  /** Stations of the thwarts (−0.5 stern … 0.5 bow). */
  thwarts: readonly number[];
  /** Stations of an open sand hold. */
  hold?: { from: number; to: number };
  /** A stern platform for the poler to stand on. */
  platform: boolean;
  /** A woven-mat canopy over these stations, this high over the gunwale (m). */
  canopy?: { from: number; to: number; height: number };
  drive: DriveKind;
  /** m */
  poleLength: number;
}

const FERRY: HullSpec = {
  length: 9,
  beam: 1.6,
  depth: 0.6,
  sheer: 0.35,
  rocker: 0.12,
  deadrise: 0.3,
  mass: 450,
  woodDensity: 650,
  thwarts: [-0.3, -0.15, 0, 0.15, 0.3],
  platform: true,
  drive: 'pole',
  poleLength: 5.5,
};

const SAND: HullSpec = {
  length: 12,
  beam: 2,
  depth: 0.7,
  sheer: 0.3,
  rocker: 0.1,
  deadrise: 0.2,
  mass: 900,
  woodDensity: 650,
  thwarts: [-0.3, 0.3],
  hold: { from: -0.25, to: 0.25 },
  platform: true,
  drive: 'pole',
  poleLength: 6,
};

const VALLAM: HullSpec = {
  length: 5,
  beam: 0.9,
  depth: 0.45,
  sheer: 0.25,
  rocker: 0.08,
  deadrise: 0.4,
  mass: 120,
  woodDensity: 650,
  thwarts: [-0.3, 0.2],
  platform: false,
  drive: 'paddle',
  poleLength: 4,
};

/** The three presets (estimates). */
export const HULLS = { ferry: FERRY, sand: SAND, vallam: VALLAM } as const;

export const HULL = {
  slices: 12,
  /** The floor boards' height over the keel (m). */
  floor: 0.08,
  /** The narrowest half-beam at the ends (m), so no section is empty. */
  endHalfBeam: 0.03,
  /** The chine's place across the bottom, as a share of the half-beam. */
  chine: 0.72,
  waterDensity: 1000,
} as const;

export interface Slice {
  /** Station centre and length (m). */
  x: number;
  dx: number;
  /** Hull frame (m). */
  halfBeam: number;
  keel: number;
  gunwale: number;
  floor: number;
  /** The closed section, counter-clockwise in (z, y): keel, right chine, right gunwale, left gunwale, left chine. */
  ys: Float64Array;
  zs: Float64Array;
}

/** The section's half-beam, keel and gunwale at station s (−0.5 … 0.5). */
export function station(spec: HullSpec, s: number) {
  const e = Math.min(1, Math.abs(2 * s));
  return {
    halfBeam: Math.max(
      HULL.endHalfBeam,
      (spec.beam / 2) * Math.sqrt(1 - e ** 2.4),
    ),
    keel: spec.rocker * e * e,
    gunwale: spec.depth + spec.sheer * e * e,
  };
}

export function hullSlices(spec: HullSpec): Slice[] {
  const n = HULL.slices;
  const dx = spec.length / n;
  const slices: Slice[] = [];
  for (let i = 0; i < n; i += 1) {
    const s = (i + 0.5) / n - 0.5;
    const { halfBeam, keel, gunwale } = station(spec, s);
    const bc = HULL.chine * halfBeam;
    const chineY = keel + spec.deadrise * 0.5 * bc;
    slices.push({
      x: s * spec.length,
      dx,
      halfBeam,
      keel,
      gunwale,
      floor: keel + HULL.floor,
      ys: Float64Array.of(keel, chineY, gunwale, gunwale, chineY),
      zs: Float64Array.of(0, bc, halfBeam, -halfBeam, -bc),
    });
  }
  return slices;
}

// Clipping a convex five-sided section by one line adds at most one corner.
const CLIP_Y = new Float64Array(8);
const CLIP_Z = new Float64Array(8);

/**
 * The part of a section under the line a·y + b·z = c (where a·y + b·z < c):
 * its area (m²) and centroid, written into `out` (all zero when dry).
 */
export function clipSection(
  slice: Slice,
  a: number,
  b: number,
  c: number,
  out: { area: number; y: number; z: number },
): void {
  const { ys, zs } = slice;
  const count = ys.length;
  let kept = 0;
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    const py = ys[i] ?? 0;
    const pz = zs[i] ?? 0;
    const qy = ys[j] ?? 0;
    const qz = zs[j] ?? 0;
    const dp = c - (a * py + b * pz);
    const dq = c - (a * qy + b * qz);
    if (dp > 0) {
      CLIP_Y[kept] = py;
      CLIP_Z[kept] = pz;
      kept += 1;
    }
    if (dp > 0 !== dq > 0) {
      const t = dp / (dp - dq);
      CLIP_Y[kept] = py + t * (qy - py);
      CLIP_Z[kept] = pz + t * (qz - pz);
      kept += 1;
    }
  }
  let twice = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < kept; i += 1) {
    const j = (i + 1) % kept;
    const z0 = CLIP_Z[i] ?? 0;
    const y0 = CLIP_Y[i] ?? 0;
    const z1 = CLIP_Z[j] ?? 0;
    const y1 = CLIP_Y[j] ?? 0;
    const cross = z0 * y1 - z1 * y0;
    twice += cross;
    cy += (y0 + y1) * cross;
    cz += (z0 + z1) * cross;
  }
  if (twice <= 1e-12) {
    out.area = 0;
    out.y = 0;
    out.z = 0;
    return;
  }
  out.area = twice / 2;
  out.y = cy / (3 * twice);
  out.z = cz / (3 * twice);
}

const SCRATCH = { area: 0, y: 0, z: 0 };

/** The volume (m³) of the hull under the level plane y = t. */
function sunkVolume(slices: readonly Slice[], t: number): number {
  let volume = 0;
  for (const slice of slices) {
    clipSection(slice, 1, 0, t, SCRATCH);
    volume += SCRATCH.area * slice.dx;
  }
  return volume;
}

/**
 * The hull's volumes (m³): the whole shell up to the gunwale, its wood, and
 * the water it can hold inside before it spills out over the lowest gunwale
 * (the ends' sheer stands higher but cannot hold water above it).
 */
export function hullVolumes(
  spec: HullSpec,
  slices: readonly Slice[],
): { outer: number; wood: number; inside: number } {
  let outer = 0;
  let lowest = Infinity;
  for (const slice of slices) {
    clipSection(slice, 1, 0, slice.gunwale + 1, SCRATCH);
    outer += SCRATCH.area * slice.dx;
    lowest = Math.min(lowest, slice.gunwale);
  }
  const wood = spec.mass / spec.woodDensity;
  const below = sunkVolume(slices, lowest);
  return { outer, wood, inside: Math.max(0, below * (1 - wood / outer)) };
}

/**
 * How high (m) the still surface stands over the keel when the hull floats
 * level carrying this total mass (kg); NaN if the shell cannot hold it up.
 * Water over the lowest gunwale would come in: `levelFreeboard` says how
 * close that is.
 */
export function levelDraught(
  _spec: HullSpec,
  slices: readonly Slice[],
  mass: number,
): number {
  let top = 0;
  for (const slice of slices) top = Math.max(top, slice.gunwale);
  if (sunkVolume(slices, top) * HULL.waterDensity < mass) return NaN;
  let low = 0;
  let high = top;
  for (let step = 0; step < 50; step += 1) {
    const middle = (low + high) / 2;
    if (sunkVolume(slices, middle) * HULL.waterDensity < mass) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** The lowest gunwale's height (m) over the water when floating level with this total mass; negative when it would be under. */
export function levelFreeboard(
  spec: HullSpec,
  slices: readonly Slice[],
  mass: number,
): number {
  const draught = levelDraught(spec, slices, mass);
  if (Number.isNaN(draught)) return -Infinity;
  let lowest = Infinity;
  for (const slice of slices) lowest = Math.min(lowest, slice.gunwale);
  return lowest - draught;
}
