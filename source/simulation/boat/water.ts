/**
 * The water a boat floats on: its still surface, the bed under it (river
 * bed, bank or kadavu step) and the surface flow, read by the boat step and
 * the pole. `riverWater` is a straight river along +x for the stage and the
 * tests; the village would supply its own. Pure.
 */

export interface Water {
  /** The still surface's height (m). */
  surface: number;
  /** The bed's (or bank's, or a step's) height at a world spot (m). */
  bed(x: number, z: number): number;
  /** The surface flow (m/s) at a world spot, written into `out`. */
  flow(x: number, z: number, out: { x: number; z: number }): void;
  /** Wind over the water (m/s). */
  wind: { x: number; z: number };
}

export interface RiverOptions {
  /** Across the water at this level (m). */
  width: number;
  /** Mid-stream (m). */
  depth: number;
  /** Mid-stream surface flow along +x (m/s). */
  speed: number;
  /** How steeply the banks rise above the water (rise over run). */
  bank: number;
  /** The bank top's height over the water (m). */
  bankTop: number;
  wind?: { x: number; z: number };
}

/** The flat middle of the bed, as a share of the width; it shelves up to the edges from there. */
const MIDDLE = 0.6;
/** The flow at the water's edge, as a share of mid-stream. */
const EDGE_FLOW = 0.25;

/** A straight river along +x, centred on z = 0, its surface at 0. */
export function riverWater(o: RiverOptions): Water {
  const half = o.width / 2;
  const flat = half * MIDDLE;
  return {
    surface: 0,
    bed(_x, z) {
      const off = Math.abs(z);
      if (off <= flat) return -o.depth;
      if (off <= half) return -o.depth * (1 - (off - flat) / (half - flat));
      return Math.min(o.bankTop, (off - half) * o.bank);
    },
    flow(_x, z, out) {
      const share = z / half;
      out.x =
        Math.abs(share) >= 1
          ? 0
          : o.speed * (EDGE_FLOW + (1 - EDGE_FLOW) * (1 - share * share));
      out.z = 0;
    },
    wind: o.wind ?? { x: 0, z: 0 },
  };
}
