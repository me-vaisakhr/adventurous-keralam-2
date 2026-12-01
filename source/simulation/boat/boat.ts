import { GRAVITY } from '../plants.js';
import {
  clipSection,
  HULL,
  hullSlices,
  hullVolumes,
  levelDraught,
  type HullSpec,
  type Slice,
} from './hull.js';
import { massProperties, type LoadItem, type MassProperties } from './load.js';
import {
  driveForce,
  newDrive,
  type DriveCommand,
  type DriveForce,
  type DriveState,
} from './propulsion.js';
import type { Water } from './water.js';

/**
 * A vanji on the water. Each step the hull's slices are clipped at the
 * waterline for the boat's heave, pitch and roll; their sunk areas give the
 * buoyancy and where it acts, so a full sand vanji sits low, a person stepping
 * onto one gunwale heels it and it rights itself, all from the load's weight
 * and place. Flat on the water it moves against the water, not the ground:
 * slight drag along it, strong drag across (the keel's grip), the current
 * carrying it, wind on what stands above the water, and the pole, paddle or
 * oar pushing. A keel on the bed or a bank takes the weight and drags. Water
 * comes in over a gunwale under the surface, as over a weir; a swamped hull
 * settles awash on its wood, and bailing takes it out again. Fixed 240 Hz
 * steps, frames split into them; no allocation in the step. Constants are
 * estimates. Pure, so it is unit-tested.
 */

export const BOAT = {
  step: 1 / 240,
  maxSeconds: 0.1,
  /** Shares of critical damping from the waves the hull makes. */
  heaveDamping: 0.2,
  pitchDamping: 0.2,
  rollDamping: 0.1,
  /** Along: skin friction on the wetted surface, form drag on the sunk front. */
  skin: 0.004,
  form: 0.3,
  /** Across: drag on each slice's sunk side (the keel's grip). */
  dragAcross: 1.1,
  /** Slow drift: linear drag (N per m/s, per metre of length) along and across. */
  linearAlong: 8,
  linearAcross: 30,
  airDrag: 1,
  airDensity: 1.2,
  /** Water moved with the hull, as shares of its mass (inertia). */
  addedAlong: 0.1,
  addedAcross: 0.8,
  addedYaw: 0.5,
  addedPitch: 0.3,
  addedRoll: 0.2,
  /** A keel on the bed: the whole hull's stiffness (N/m) and damping (N·s/m), spread over the slices. */
  bedStiffness: 2e5,
  bedDamping: 2e4,
  /** Wet wood on river mud and sand. */
  bedFriction: 0.35,
  /** Below this speed (m/s) friction eases off, so a grounded hull rests. */
  frictionSpeed: 0.1,
  /** A held end: spring (N/m) and damping (N·s/m) to its spot, at the hull's ends. */
  holdStiffness: 5000,
  holdDamping: 3000,
  /** Weir coefficient for water coming over a gunwale. */
  inflow: 0.6,
  /** One person bailing with a scoop (m³/s). */
  bail: 0.0006,
  /** Swamped when this full, and no longer once below `unswamp`. */
  swamp: 0.9,
  unswamp: 0.5,
  /** Where the poler stands: the stern platform's station, or the stern thwart's for a seated paddler. */
  polerStation: -0.42,
  paddlerStation: -0.35,
  /** The poler's centre over the floor, standing (m). */
  standing: 0.95,
} as const;

const RHO = HULL.waterDensity;

export interface BoatState {
  /** The hull origin's world spot and height (the keel's lowest point midships). */
  x: number;
  z: number;
  heave: number;
  /** The bow points along (cos yaw, sin yaw); bow up +; right side down +. */
  yaw: number;
  pitch: number;
  roll: number;
  vx: number;
  vz: number;
  /** The mass centre's rise rate (m/s). */
  vy: number;
  yawRate: number;
  pitchRate: number;
  rollRate: number;
  /** Shipped water and sand inside (m³). */
  water: number;
  sand: number;
  drive: DriveState;
  /** Where the poler or paddler is (hull frame). */
  poler: { x: number; y: number; z: number };
  /** How many are bailing. */
  bailers: number;
  swamped: boolean;
  aground: boolean;
  /** Held in place at each end (a bow rope to the post or the slab, a pole stuck in the bed): the end's world spot. */
  holds: { bow: Hold; stern: Hold };
}

export interface Hold {
  on: boolean;
  x: number;
  z: number;
}

export interface Boat {
  readonly spec: HullSpec;
  readonly slices: readonly Slice[];
  /** m³ */
  readonly inside: number;
  readonly state: BoatState;
  /** Scratch for the step. */
  readonly mass: MassProperties;
  readonly cut: { area: number; y: number; z: number };
  readonly push: DriveForce;
  readonly flow: { x: number; z: number };
}

export function newBoat(
  spec: HullSpec,
  at: { x: number; z: number; yaw: number },
  water: Water,
): Boat {
  const slices = hullSlices(spec);
  const draught = levelDraught(spec, slices, spec.mass);
  const floor = HULL.floor;
  const poler = spec.platform
    ? {
        x: BOAT.polerStation * spec.length,
        y: floor + BOAT.standing,
        z: 0,
      }
    : { x: BOAT.paddlerStation * spec.length, y: floor + 0.35, z: 0 };
  return {
    spec,
    slices,
    inside: hullVolumes(spec, slices).inside,
    state: {
      x: at.x,
      z: at.z,
      heave: water.surface - draught,
      yaw: at.yaw,
      pitch: 0,
      roll: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      yawRate: 0,
      pitchRate: 0,
      rollRate: 0,
      water: 0,
      sand: 0,
      drive: newDrive(spec.drive),
      poler,
      bailers: 0,
      swamped: false,
      aground: false,
      holds: {
        bow: { on: false, x: 0, z: 0 },
        stern: { on: false, x: 0, z: 0 },
      },
    },
    mass: {
      mass: 0,
      x: 0,
      y: 0,
      z: 0,
      pitchInertia: 0,
      rollInertia: 0,
      yawInertia: 0,
    },
    cut: { area: 0, y: 0, z: 0 },
    push: { x: 0, z: 0, moment: 0 },
    flow: { x: 0, z: 0 },
  };
}

/** A hull point's world height. */
function worldY(
  s: BoatState,
  sp: number,
  cp: number,
  sr: number,
  cr: number,
  x: number,
  y: number,
  z: number,
) {
  return s.heave + x * sp + cp * (y * cr - z * sr);
}

function subStep(
  boat: Boat,
  load: readonly LoadItem[],
  water: Water,
  command: DriveCommand,
  dt: number,
) {
  const { spec, slices, state: s, mass: mp, cut } = boat;
  massProperties(spec, slices, load, s.sand, s.water, s.roll, mp);
  const sp = Math.sin(s.pitch);
  const cp = Math.cos(s.pitch);
  const sr = Math.sin(s.roll);
  const cr = Math.cos(s.roll);
  const sy = Math.sin(s.yaw);
  const cy = Math.cos(s.yaw);
  const surface = water.surface;
  const g = GRAVITY;

  // Vertical: buoyancy, its moments about the mass centre, and the bed.
  let lift = 0;
  let pitchM = 0;
  let rollM = 0;
  let displaced = 0;
  let kHeave = 0;
  let kPitch = 0;
  let kRoll = 0;
  // Flat: body-frame forces (along the heading, to the right) and the yaw moment.
  let fu = 0;
  let fv = 0;
  let mz = 0;
  // The body-frame velocities, and relative to the water.
  const u = s.vx * cy + s.vz * sy;
  const v = -s.vx * sy + s.vz * cy;
  water.flow(s.x, s.z, boat.flow);
  const ur = u - (boat.flow.x * cy + boat.flow.z * sy);
  const vr = v - (-boat.flow.x * sy + boat.flow.z * cy);
  const contactK = BOAT.bedStiffness / slices.length;
  const contactC = BOAT.bedDamping / slices.length;
  let aground = false;
  let midDraught = 0;
  let wetted = 0;
  const a = cp * cr;
  const b = -cp * sr;

  for (const slice of slices) {
    const c = surface - s.heave - slice.x * sp;
    clipSection(slice, a, b, c, cut);
    const rx = slice.x - mp.x;
    // Sunk depth over the keel on the centreline, and the waterline's width there.
    const sunk = Math.max(0, Math.min(slice.gunwale, c / a) - slice.keel);
    const chineRise = Math.max(0.01, (slice.ys[1] ?? slice.keel) - slice.keel);
    const width = 2 * slice.halfBeam * Math.min(1, sunk / chineRise);
    if (cut.area > 0) {
      const f = RHO * g * cut.area * slice.dx;
      const ry = cut.y - mp.y;
      const rz = cut.z - mp.z;
      lift += f;
      pitchM += f * (rx * cp - ry * sp);
      rollM -= f * (ry * sr + rz * cr);
      displaced += cut.area * slice.dx;
      kHeave += width * slice.dx;
      kPitch += width * rx * rx * slice.dx;
      kRoll += ((width * width * width) / 12) * slice.dx;
    }
    // Across: each slice's sunk side resists going sideways (and turning).
    const across = vr + s.yawRate * rx;
    const side =
      -0.5 *
        RHO *
        BOAT.dragAcross *
        sunk *
        slice.dx *
        Math.abs(across) *
        across -
      BOAT.linearAcross * slice.dx * across;
    fv += side;
    mz += side * rx;
    wetted += slice.dx * (2 * sunk + 0.7 * width);
    midDraught = Math.max(midDraught, sunk);

    // The keel on the bed.
    const along = slice.x * cp - slice.keel * sp;
    const offRight = slice.keel * sr;
    const kx = s.x + along * cy - offRight * sy;
    const kz = s.z + along * sy + offRight * cy;
    const ky = worldY(s, sp, cp, sr, cr, slice.x, slice.keel, 0);
    const into = water.bed(kx, kz) - ky;
    if (into > 0) {
      aground = true;
      const rise = s.vy + s.pitchRate * rx * cp;
      const normal = Math.max(0, contactK * into - contactC * rise);
      lift += normal;
      pitchM += normal * rx * cp;
      // Friction against the keel point's slide, eased near rest.
      const pu = u;
      const pv = v + s.yawRate * rx;
      const speed = Math.hypot(pu, pv);
      const scale =
        (BOAT.bedFriction * normal) / Math.max(speed, BOAT.frictionSpeed);
      fu -= scale * pu;
      fv -= scale * pv;
      mz -= scale * pv * rx;
    }
  }

  // Along: skin friction and form drag, and a little linear drag for slow drift.
  fu -=
    0.5 *
      RHO *
      (BOAT.skin * wetted + BOAT.form * spec.beam * midDraught) *
      Math.abs(ur) *
      ur +
    BOAT.linearAlong * spec.length * ur;

  // Wind on what stands above the water (and the canopy).
  const freeboard = Math.max(0, spec.depth - midDraught);
  const canopy = spec.canopy
    ? (spec.canopy.to - spec.canopy.from) * spec.length * spec.canopy.height
    : 0;
  const au = water.wind.x * cy + water.wind.z * sy - u;
  const av = -water.wind.x * sy + water.wind.z * cy - v;
  const air = 0.5 * BOAT.airDensity * BOAT.airDrag;
  fu += air * spec.beam * freeboard * Math.abs(au) * au;
  fv += air * (spec.length * freeboard + canopy) * Math.abs(av) * av;

  // Held ends: springs from the bow and stern to their spots.
  for (let end = -1; end <= 1; end += 2) {
    const hold = end > 0 ? s.holds.bow : s.holds.stern;
    if (!hold.on) continue;
    const ex = (end * spec.length) / 2;
    const rx = ex - mp.x;
    const wx = s.x + ex * cy;
    const wz = s.z + ex * sy;
    // The end's world velocity: the boat's, plus turning (r × lever, to the right of the heading).
    const evx = s.vx - s.yawRate * rx * sy;
    const evz = s.vz + s.yawRate * rx * cy;
    const hx = BOAT.holdStiffness * (hold.x - wx) - BOAT.holdDamping * evx;
    const hz = BOAT.holdStiffness * (hold.z - wz) - BOAT.holdDamping * evz;
    const hu = hx * cy + hz * sy;
    const hv = -hx * sy + hz * cy;
    fu += hu;
    fv += hv;
    mz += hv * rx;
  }

  // The drive, at the poler.
  const p = s.poler;
  const lever = mp.x - p.x;
  const px = s.x + p.x * cy - p.z * sy;
  const pz = s.z + p.x * sy + p.z * cy;
  driveForce(
    s.drive,
    spec,
    command,
    { x: px, z: pz, yaw: s.yaw, lever },
    water,
    dt,
    boat.push,
  );
  fu += boat.push.x * cy + boat.push.z * sy;
  fv += -boat.push.x * sy + boat.push.z * cy;
  mz += boat.push.moment;

  // Vertical motion of the mass centre, and turning about it.
  const m = mp.mass;
  const heaveMass = m + RHO * displaced;
  const pitchI = mp.pitchInertia * (1 + BOAT.addedPitch);
  const rollI = mp.rollInertia * (1 + BOAT.addedRoll);
  const kg = RHO * g;
  const heaveC = 2 * BOAT.heaveDamping * Math.sqrt(kg * kHeave * heaveMass);
  const pitchC = 2 * BOAT.pitchDamping * Math.sqrt(kg * kPitch * pitchI);
  const rollC = 2 * BOAT.rollDamping * Math.sqrt(kg * kRoll * rollI);
  const centreY = worldY(s, sp, cp, sr, cr, mp.x, mp.y, mp.z);
  s.vy += ((lift - m * g - heaveC * s.vy) / heaveMass) * dt;
  s.pitchRate += ((pitchM - pitchC * s.pitchRate) / pitchI) * dt;
  s.rollRate += ((rollM - rollC * s.rollRate) / rollI) * dt;
  s.pitch += s.pitchRate * dt;
  s.roll += s.rollRate * dt;
  // The origin follows the centre, which turns about itself.
  const sp2 = Math.sin(s.pitch);
  const cp2 = Math.cos(s.pitch);
  const sr2 = Math.sin(s.roll);
  const cr2 = Math.cos(s.roll);
  s.heave =
    centreY + s.vy * dt - (mp.x * sp2 + cp2 * (mp.y * cr2 - mp.z * sr2));

  // Flat motion.
  const nu = u + (fu / (m * (1 + BOAT.addedAlong))) * dt;
  const nv = v + (fv / (m * (1 + BOAT.addedAcross))) * dt;
  s.yawRate += (mz / (mp.yawInertia * (1 + BOAT.addedYaw))) * dt;
  s.vx = nu * cy - nv * sy;
  s.vz = nu * sy + nv * cy;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.yaw += s.yawRate * dt;
  s.aground = aground;

  ship(boat, water, sp2, cp2, sr2, cr2, dt);
}

/** Water over a gunwale under the surface comes in; bailers take it out. */
function ship(
  boat: Boat,
  water: Water,
  sp: number,
  cp: number,
  sr: number,
  cr: number,
  dt: number,
) {
  const s = boat.state;
  let rate = 0;
  const weir = BOAT.inflow * Math.sqrt(2 * GRAVITY);
  for (const slice of boat.slices) {
    for (let side = -1; side <= 1; side += 2) {
      const y = worldY(
        s,
        sp,
        cp,
        sr,
        cr,
        slice.x,
        slice.gunwale,
        side * slice.halfBeam,
      );
      const over = water.surface - y;
      if (over > 0) rate += weir * slice.dx * over ** 1.5;
    }
  }
  const room = Math.max(0, boat.inside - s.sand);
  s.water = Math.min(room, s.water + rate * dt);
  s.water = Math.max(0, s.water - s.bailers * BOAT.bail * dt);
  if (s.water >= BOAT.swamp * room) s.swamped = true;
  else if (s.water < BOAT.unswamp * room) s.swamped = false;
}

/** Advance the boat by `seconds` with this load and command. */
export function stepBoat(
  boat: Boat,
  load: readonly LoadItem[],
  water: Water,
  command: DriveCommand,
  seconds: number,
): void {
  const span = Math.min(Math.max(0, seconds), BOAT.maxSeconds);
  const steps = Math.ceil(span / BOAT.step - 1e-9);
  if (steps <= 0) return;
  const dt = span / steps;
  for (let i = 0; i < steps; i += 1) subStep(boat, load, water, command, dt);
}

export interface BoatSummary {
  /** The midships keel's depth under the still surface (m). */
  draught: number;
  /** The lowest gunwale's height over the surface (m; negative under it). */
  freeboard: number;
  /** Roll and pitch (rad). */
  heel: number;
  trim: number;
  /** Over the ground (m/s). */
  speed: number;
  swamped: boolean;
  aground: boolean;
  /** The pole found no bottom last time it was put down. */
  noBottom: boolean;
}

export function boatSummary(boat: Boat, water: Water): BoatSummary {
  const s = boat.state;
  const sp = Math.sin(s.pitch);
  const cp = Math.cos(s.pitch);
  const sr = Math.sin(s.roll);
  const cr = Math.cos(s.roll);
  let lowest = Infinity;
  for (const slice of boat.slices)
    for (let side = -1; side <= 1; side += 2)
      lowest = Math.min(
        lowest,
        worldY(
          s,
          sp,
          cp,
          sr,
          cr,
          slice.x,
          slice.gunwale,
          side * slice.halfBeam,
        ),
      );
  return {
    draught: water.surface - s.heave,
    freeboard: lowest - water.surface,
    heel: s.roll,
    trim: s.pitch,
    speed: Math.hypot(s.vx, s.vz),
    swamped: s.swamped,
    aground: s.aground,
    noBottom: s.drive.noBottom,
  };
}

/**
 * Relabel bow and stern of a double-ended vanji, as a kadathu boatman does at
 * each kadavu instead of turning the boat round: the same hull now heads the
 * other way, and the boatman walks to the new stern (his place in the hull
 * frame stays). The pole is lifted. Whoever owns the load mirrors it
 * (x → −x, z → −z) in the same frame.
 */
export function turnEnds(boat: Boat): void {
  const s = boat.state;
  s.yaw += Math.PI;
  s.pitch = -s.pitch;
  s.roll = -s.roll;
  s.pitchRate = -s.pitchRate;
  s.rollRate = -s.rollRate;
  s.drive = newDrive(s.drive.kind);
  const { bow, stern } = s.holds;
  const was = { on: bow.on, x: bow.x, z: bow.z };
  Object.assign(bow, stern);
  Object.assign(stern, was);
}

/** Hold an end where it is now (a bow rope made fast, a pole stuck in the bed). */
export function holdEnd(boat: Boat, end: 'bow' | 'stern'): void {
  const s = boat.state;
  const at = ((end === 'bow' ? 1 : -1) * boat.spec.length) / 2;
  const hold = s.holds[end];
  hold.on = true;
  hold.x = s.x + at * Math.cos(s.yaw);
  hold.z = s.z + at * Math.sin(s.yaw);
}

/** Let both ends go. */
export function release(boat: Boat): void {
  boat.state.holds.bow.on = false;
  boat.state.holds.stern.on = false;
}
