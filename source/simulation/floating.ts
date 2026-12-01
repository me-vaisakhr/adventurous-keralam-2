import { GRAVITY } from './plants.js';

/**
 * A ball in a pond, moved only by its weight, buoyancy, drag and the wind:
 * dropped in, it plunges, bobs back up and settles at the depth where the
 * water it pushes aside weighs as much as it does; afloat, the surface drift
 * carries it and the wind pushes the part above the water. A ripe coconut
 * in its husk floats high this way. Pure, so it is unit-tested.
 */

export const FLOAT = {
  /** Fresh water and air (kg/m³). */
  waterDensity: 1000,
  airDensity: 1.2,
  /** Drag coefficient of a ball, in water and in air. */
  drag: 0.47,
  /** Bobbing loses energy to the waves it makes: this share of critical damping. */
  bobDamping: 0.12,
  /** Integration step (s); longer frames are split into steps this long. */
  step: 1 / 240,
  /** At most this much time (s) is simulated per call, so a stalled tab does not jump. */
  maxSeconds: 0.1,
  /** A bank takes this share of the speed into it. */
  bank: 0.8,
} as const;

export interface Ball {
  /** kg */
  mass: number;
  /** m */
  radius: number;
}

/** Still water in a rectangular hollow: its surface and floor heights (m). */
export interface Basin {
  surface: number;
  floor: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The surface drift (m/s) the water carries things with, and the wind (m/s). */
export interface Currents {
  drift: { x: number; z: number };
  wind: { x: number; z: number };
}

export interface FloatState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

const clampTo = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** The volume (m³) of a ball under water when the surface is `depth` above its bottom. */
export function capVolume(radius: number, depth: number): number {
  const d = clampTo(depth, 0, 2 * radius);
  return (Math.PI * d * d * (3 * radius - d)) / 3;
}

/** The area (m²) of a ball's side view under water when the surface is `depth` above its bottom. */
export function segmentArea(radius: number, depth: number): number {
  const d = clampTo(depth, 0, 2 * radius);
  const angle = 2 * Math.acos((radius - d) / radius);
  return (radius * radius * (angle - Math.sin(angle))) / 2;
}

/** The area (m²) of water a ball cuts at the surface (its waterline circle). */
export function waterline(radius: number, depth: number): number {
  const d = clampTo(depth, 0, 2 * radius);
  return Math.PI * d * (2 * radius - d);
}

/** How deep (m) a ball floats at rest, from its bottom; its diameter if it sinks. */
export function draught(ball: Ball): number {
  const full = 2 * ball.radius;
  if (capVolume(ball.radius, full) * FLOAT.waterDensity <= ball.mass)
    return full;
  let low = 0;
  let high = full;
  for (let step = 0; step < 50; step += 1) {
    const middle = (low + high) / 2;
    if (capVolume(ball.radius, middle) * FLOAT.waterDensity < ball.mass)
      low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export interface FloatStep {
  state: FloatState;
  /** The speed (m/s) it entered the water at, if it did in this step. */
  entered?: number;
}

/** Advance a ball over or in the basin by `seconds`. */
export function stepFloat(
  start: FloatState,
  ball: Ball,
  basin: Basin,
  currents: Currents,
  seconds: number,
): FloatStep {
  const span = clampTo(seconds, 0, FLOAT.maxSeconds);
  const steps = Math.ceil(span / FLOAT.step);
  const dt = steps > 0 ? span / steps : 0;
  const { radius: r, mass } = ball;
  const rho = FLOAT.waterDensity;
  const across = Math.PI * r * r;
  const state = { ...start };
  let entered: number | undefined;
  for (let step = 0; step < steps; step += 1) {
    const depth = basin.surface - (state.y - r);
    const under = capVolume(r, depth);
    // Water moved with the ball adds to its inertia.
    const inertia = mass + 0.5 * rho * under;
    let fy = (rho * under - mass) * GRAVITY;
    // Vertically, the water resists over the ball's widest wetted circle.
    const flat = depth >= r ? across : waterline(r, depth);
    fy -= 0.5 * rho * FLOAT.drag * flat * Math.abs(state.vy) * state.vy;
    if (depth > 0 && depth < 2 * r) {
      const stiffness = rho * GRAVITY * waterline(r, depth);
      fy -= 2 * FLOAT.bobDamping * Math.sqrt(stiffness * inertia) * state.vy;
    }
    // Sideways: water drag on the part below, wind on the part above.
    const wet = segmentArea(r, depth);
    const dry = across - wet;
    const waterX = state.vx - currents.drift.x;
    const waterZ = state.vz - currents.drift.z;
    const water = Math.hypot(waterX, waterZ);
    const airX = currents.wind.x - state.vx;
    const airZ = currents.wind.z - state.vz;
    const air = Math.hypot(airX, airZ);
    const fx =
      -0.5 * rho * FLOAT.drag * wet * water * waterX +
      0.5 * FLOAT.airDensity * FLOAT.drag * dry * air * airX;
    const fz =
      -0.5 * rho * FLOAT.drag * wet * water * waterZ +
      0.5 * FLOAT.airDensity * FLOAT.drag * dry * air * airZ;
    const before = depth;
    state.vy += (fy / inertia) * dt;
    state.vx += (fx / inertia) * dt;
    state.vz += (fz / inertia) * dt;
    state.x += state.vx * dt;
    state.y += state.vy * dt;
    state.z += state.vz * dt;
    if (
      before <= 0 &&
      basin.surface - (state.y - r) > 0 &&
      entered === undefined
    )
      entered = -state.vy;
    if (state.y - r < basin.floor) {
      state.y = basin.floor + r;
      state.vy = Math.max(0, state.vy);
    }
    // Banks: it stops against them rather than leaving the water.
    const keep = (value: number, low: number, high: number, speed: number) =>
      value < low
        ? { at: low, speed: speed < 0 ? -speed * (1 - FLOAT.bank) : speed }
        : value > high
          ? { at: high, speed: speed > 0 ? -speed * (1 - FLOAT.bank) : speed }
          : { at: value, speed };
    const x = keep(state.x, basin.minX + r, basin.maxX - r, state.vx);
    const z = keep(state.z, basin.minZ + r, basin.maxZ - r, state.vz);
    state.x = x.at;
    state.vx = x.speed;
    state.z = z.at;
    state.vz = z.speed;
  }
  return entered === undefined ? { state } : { state, entered };
}
