/**
 * The ferry kadavu's layout from its variables: laterite (or granite) steps
 * down the bank, a knee-high rise at a time, to a wide landing slab that
 * stands ankle-deep at high water and just dry as the river falls, where a
 * vanji touches and people step in and out. As the river drops more steps
 * show; below a very low river the flight runs out above it and the slab
 * stands dry. A mooring post beside the slab; at the sand kadavu, flat
 * ground beside the flight for the heap. Local frame: origin at the top
 * step's front edge middle, +x down the flight towards the water, z across
 * it, heights over the still water. Sizes are estimates. Pure.
 */

export type KadavuStone = 'laterite' | 'granite';

export interface KadavuSpec {
  /** Across the flight (m). */
  width: number;
  /** Each step's height and depth (m). */
  rise: number;
  tread: number;
  /** How many steps were built, top to bottom. */
  steps: number;
  /** The landing slab's depth down the flight (m). */
  slab: number;
  stone: KadavuStone;
  walls: boolean;
  post: boolean;
  shelter: boolean;
  /** Flat ground beside the flight for a sand heap. */
  heapGround: boolean;
}

export const KADAVUS = {
  ferry: {
    width: 3,
    rise: 0.18,
    tread: 0.3,
    steps: 14,
    slab: 0.8,
    stone: 'laterite',
    walls: true,
    post: true,
    shelter: false,
    heapGround: false,
  },
  sand: {
    width: 4,
    rise: 0.18,
    tread: 0.3,
    steps: 14,
    slab: 0.8,
    stone: 'laterite',
    walls: false,
    post: true,
    shelter: false,
    heapGround: true,
  },
} as const satisfies Record<string, KadavuSpec>;

/** The slab is the first step at or under this over the water (m): ankle-deep at most at high water. */
const SLAB_TOP = 0.1;

export interface Tread {
  /** Its near edge down the flight, and its height (m). */
  x: number;
  y: number;
  depth: number;
}

export interface KadavuLayout {
  /** The steps above the slab, top first. */
  steps: readonly Tread[];
  slab: Tread;
  /** The slab stands above the water (the flight ends short of a very low river). */
  dry: boolean;
  /** Where a boat's hull touches: the slab's water edge, mid-flight (the boatman's target). */
  touch: { x: number; z: number };
  /** Where a passenger stands to step down into the boat. */
  board: { x: number; z: number };
  post?: { x: number; z: number };
  heap?: { x: number; z: number; radius: number };
  /** The top step's height over the water (m). */
  top: number;
}

/** The layout when the top step stands `top` m over the still water. */
export function kadavuLayout(spec: KadavuSpec, top: number): KadavuLayout {
  const steps: Tread[] = [];
  let slab: Tread = { x: 0, y: top, depth: spec.slab };
  for (let i = 1; i <= spec.steps; i += 1) {
    const tread = {
      x: (i - 1) * spec.tread,
      y: top - i * spec.rise,
      depth: spec.tread,
    };
    if (tread.y <= SLAB_TOP || i === spec.steps) {
      slab = { x: tread.x, y: tread.y, depth: spec.slab };
      break;
    }
    steps.push(tread);
  }
  const edge = slab.x + slab.depth;
  const layout: KadavuLayout = {
    steps,
    slab,
    dry: slab.y > SLAB_TOP,
    touch: { x: edge, z: 0 },
    board: { x: edge - 0.25, z: 0 },
    top,
  };
  if (spec.post)
    layout.post = { x: slab.x + slab.depth / 2, z: spec.width / 2 + 0.25 };
  if (spec.heapGround)
    layout.heap = { x: -3, z: spec.width / 2 + 3, radius: 2.5 };
  return layout;
}

/** The kadavu's surface height at a local spot: the top, a tread, the slab; `fallback` (the bank or bed) off it. */
export function kadavuBed(
  layout: KadavuLayout,
  spec: KadavuSpec,
  x: number,
  z: number,
  fallback: number,
): number {
  if (Math.abs(z) > spec.width / 2) return fallback;
  if (x < 0) return layout.top;
  for (const step of layout.steps) if (x < step.x + step.depth) return step.y;
  if (x < layout.slab.x + layout.slab.depth) return layout.slab.y;
  return fallback;
}
