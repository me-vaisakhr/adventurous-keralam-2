import { HULL, type HullSpec, type Slice } from './hull.js';

/**
 * What a boat carries and where, as the boat step needs it: the total mass,
 * its centre in the hull frame and the turning inertias about it. People,
 * cargo and animals are point masses where they are now (a person walking
 * aboard moves theirs along). Sand lies level over the hold; shipped water
 * lies over the floor and runs to the low side as the boat heels (the free
 * surface that makes a part-swamped boat roll further). Pure, no
 * allocation, so it runs every step.
 */

export type LoadKind = 'person' | 'cargo' | 'animal';

export interface LoadItem {
  id: string;
  kind: LoadKind;
  /** kg */
  mass: number;
  /** Its centre, hull frame (m). */
  x: number;
  y: number;
  z: number;
}

export interface MassProperties {
  /** kg */
  mass: number;
  /** The centre, hull frame (m). */
  x: number;
  y: number;
  z: number;
  /** About the centre (kg·m²). */
  pitchInertia: number;
  rollInertia: number;
  yawInertia: number;
}

export const LOAD = {
  /** Wet river sand (kg/m³). */
  sandDensity: 1900,
  waterDensity: 1000,
  /** The hull's own centre over the keel, as a share of its depth. */
  hullCentre: 0.4,
  /** The hull's mass spread along it, for its pitch and yaw inertia: m·(share·L)²/12. */
  hullSpread: 0.6,
  /** The floor's width as a share of the beam at a station. */
  floorWidth: 0.8,
} as const;

/** The floor over these stations: its area (m²), centre station and floor height (both area-weighted). */
function floorOver(
  slices: readonly Slice[],
  length: number,
  from: number,
  to: number,
) {
  let area = 0;
  let x = 0;
  let y = 0;
  let width = 0;
  for (const slice of slices) {
    const s = slice.x / length;
    if (s < from || s > to) continue;
    const across = 2 * slice.halfBeam * LOAD.floorWidth;
    const a = across * slice.dx;
    area += a;
    x += slice.x * a;
    y += slice.floor * a;
    width += across * a;
  }
  if (area <= 0) return { area: 0, x: 0, y: 0, width: 0, length: 0 };
  return {
    area,
    x: x / area,
    y: y / area,
    width: width / area,
    length: area / (width / area),
  };
}

/**
 * Hull, items, sand (m³) and shipped water (m³) together; written into
 * `out`. `roll` is the boat's heel now (right side down +), which moves the
 * shipped water.
 */
export function massProperties(
  spec: HullSpec,
  slices: readonly Slice[],
  items: readonly LoadItem[],
  sand: number,
  water: number,
  roll: number,
  out: MassProperties,
): void {
  // Sums of mass, first and second moments about the hull origin, and the parts' own inertias.
  let m = 0;
  let mx = 0;
  let my = 0;
  let mz = 0;
  let xx = 0;
  let yy = 0;
  let zz = 0;
  let ownPitch = 0;
  let ownRoll = 0;
  let ownYaw = 0;
  const add = (mass: number, x: number, y: number, z: number) => {
    m += mass;
    mx += mass * x;
    my += mass * y;
    mz += mass * z;
    xx += mass * x * x;
    yy += mass * y * y;
    zz += mass * z * z;
  };

  const hy = LOAD.hullCentre * spec.depth;
  add(spec.mass, 0, hy, 0);
  const spread = LOAD.hullSpread * spec.length;
  ownPitch += (spec.mass * spread * spread) / 12;
  ownYaw += (spec.mass * spread * spread) / 12;
  ownRoll += (spec.mass * (spec.beam ** 2 + spec.depth ** 2)) / 12;

  for (const item of items) add(item.mass, item.x, item.y, item.z);

  if (sand > 0) {
    const hold = spec.hold ?? { from: -0.5, to: 0.5 };
    const f = floorOver(slices, spec.length, hold.from, hold.to);
    if (f.area > 0) {
      const mass = sand * LOAD.sandDensity;
      const h = sand / f.area;
      add(mass, f.x, f.y + h / 2, 0);
      ownPitch += (mass * (f.length ** 2 + h * h)) / 12;
      ownYaw += (mass * (f.length ** 2 + f.width ** 2)) / 12;
      ownRoll += (mass * (f.width ** 2 + h * h)) / 12;
    }
  }

  if (water > 0) {
    const f = floorOver(slices, spec.length, -0.5, 0.5);
    if (f.area > 0) {
      const mass = water * LOAD.waterDensity;
      const h = water / f.area;
      // A tilted level surface: the water's centre slides B²·tanφ / 12h to the low side, no further than a quarter
      // beam, and less as the hull fills: full, there is no free surface left to move.
      const fill = Math.min(1, h / Math.max(0.01, spec.depth - HULL.floor));
      const slide =
        (1 - fill) *
        Math.min(
          f.width / 4,
          (f.width * f.width * Math.abs(Math.tan(roll))) / (12 * h),
        );
      add(mass, f.x, f.y + h / 2, Math.sign(roll) * slide);
      ownPitch += (mass * f.length ** 2) / 12;
      ownYaw += (mass * (f.length ** 2 + f.width ** 2)) / 12;
    }
  }

  const x = mx / m;
  const y = my / m;
  const z = mz / m;
  out.mass = m;
  out.x = x;
  out.y = y;
  out.z = z;
  const dxx = xx - m * x * x;
  const dyy = yy - m * y * y;
  const dzz = zz - m * z * z;
  out.pitchInertia = ownPitch + dxx + dyy;
  out.rollInertia = ownRoll + dyy + dzz;
  out.yawInertia = ownYaw + dxx + dzz;
}
