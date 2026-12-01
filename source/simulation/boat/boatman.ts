import { holdEnd, type Boat } from './boat.js';
import { station } from './hull.js';
import { DRIVES, newDrive, type DriveCommand } from './propulsion.js';
import type { Water } from './water.js';

/**
 * A boatman bringing a vanji to a landing: the target is the spot on the
 * kadavu's landing slab where the boat should touch. He heads for it,
 * allowing for the current: in slack water straight across, nosing in so
 * people step off the bow; with the kadavu upstream in a strong current, he
 * crosses to its side first and works up along the slower water by the
 * bank, coming alongside bow upstream. Close in he eases the boat on and
 * brakes, and once it lies still against the spot he makes it fast (the
 * bow held, the pole stuck in the bed at the stern) until it is let go.
 * Where the pole finds no bottom he takes up the paddle, and goes back to
 * the pole once it would reach again. Gains are tuned by the tests. Pure.
 */

export interface Target {
  /** The spot on the landing the hull should touch (world). */
  x: number;
  z: number;
}

export const BOATMAN = {
  /** Expected speed made good (m/s), for the drift allowance. */
  speed: 1,
  /** Push eases off within this (m). */
  ease: 6,
  /** Turning: command per radian off course. */
  steer: 2,
  /** Within this gap (m) he eases the boat onto the spot. */
  settle: 2.5,
  /** Flow under this (m/s) is taken as still. */
  stillWater: 0.05,
  /** In a current faster than this (m/s), with the kadavu this far (m) upstream and across, he crosses first and
   * works up along the bank; in a gentler one he heads straight for it. */
  strongFlow: 0.6,
  workUp: 3,
  /** Off course by this much (rad) he only turns, barely pushing on. */
  offCourse: 0.7,
  /** The most he heads upstream of straight across to allow for the current (rad). */
  crab: 0.9,
  /** Made fast within this gap (m) and below this speed (m/s). */
  near: 0.6,
  slow: 0.3,
  /** Coming alongside: how far he turns the bow in towards the landing (rad) and how hard he pushes. */
  edgeIn: 0.4,
  edgePush: 0.3,
  /** Back to the pole once the water is this much shallower than it reaches (m). */
  poleMargin: 0.3,
} as const;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const FLOW = { x: 0, z: 0 };

/** A world spot in the hull's flat frame: along the heading and to the right (m). */
function local(boat: Boat, x: number, z: number) {
  const s = boat.state;
  const c = Math.cos(s.yaw);
  const sn = Math.sin(s.yaw);
  const dx = x - s.x;
  const dz = z - s.z;
  return { along: dx * c + dz * sn, right: -dx * sn + dz * c };
}

/** How far (m) a world spot is from the hull's outline at the waterline (0 touching or inside). */
export function gapTo(boat: Boat, x: number, z: number): number {
  const { along, right } = local(boat, x, z);
  const half = boat.spec.length / 2;
  const a = Math.max(-half, Math.min(half, along));
  const width = station(boat.spec, a / boat.spec.length).halfBeam;
  return Math.hypot(along - a, Math.max(0, Math.abs(right) - width));
}

export function boatmanCommand(
  boat: Boat,
  target: Target,
  water: Water,
  out: DriveCommand,
): { arrived: boolean } {
  const s = boat.state;
  out.push = 0;
  out.side = 0;
  // Made fast: the boat waits until someone lets it go (`release`).
  if (s.holds.bow.on && s.holds.stern.on) return { arrived: true };
  chooseDrive(boat, water);
  const gap = gapTo(boat, target.x, target.z);
  const speed = Math.hypot(s.vx, s.vz);
  const c = Math.cos(s.yaw);
  const sn = Math.sin(s.yaw);
  const way = s.vx * c + s.vz * sn;

  if (gap < BOATMAN.near && speed < BOATMAN.slow) {
    holdEnd(boat, 'bow');
    holdEnd(boat, 'stern');
    return { arrived: true };
  }
  if (gap < BOATMAN.settle) {
    const { along, right } = local(boat, target.x, target.z);
    const half = boat.spec.length / 2;
    if (Math.abs(along) > half) {
      // Off an end: on towards it, the bow (or stern) turned onto it, braking the way on.
      const beyond = along - Math.sign(along) * half;
      out.push = clamp(1.2 * beyond - 1.5 * way);
      out.side = clamp(
        -BOATMAN.steer * Math.atan2(right, Math.abs(along)) * Math.sign(along),
      );
    } else {
      // Beside it: stop abreast, then edge the near side in.
      const short = gap > BOATMAN.near;
      out.push = clamp(
        1.2 * along - 1.5 * way + (short ? BOATMAN.edgePush : 0),
      );
      out.side = short
        ? clamp(-BOATMAN.steer * Math.sign(right) * BOATMAN.edgeIn)
        : 0;
    }
    return { arrived: false };
  }

  const dx = target.x - s.x;
  const dz = target.z - s.z;
  const d = Math.hypot(dx, dz);
  water.flow(s.x, s.z, FLOW);
  const flow = Math.hypot(FLOW.x, FLOW.z);
  const straight = Math.atan2(dz, dx);
  let toAim = straight;
  if (flow > BOATMAN.stillWater) {
    const ux = FLOW.x / flow;
    const uz = FLOW.z / flow;
    const upstream = -(dx * ux + dz * uz);
    // The target's offset across the stream, + to the flow's right.
    const across = dx * -uz + dz * ux;
    const strong = flow > BOATMAN.strongFlow;
    if (
      strong &&
      upstream > BOATMAN.workUp &&
      Math.abs(across) > BOATMAN.workUp + boat.spec.beam
    ) {
      // Below the kadavu: across the stream towards its side first, 1 m upstream.
      toAim = Math.atan2(across * ux - uz, -across * uz - ux);
    } else if (strong && upstream > BOATMAN.workUp) {
      // Working up along the bank: upstream, keeping to the kadavu's line out of the faster water.
      toAim = Math.atan2(-uz * 4 + ux * across, -ux * 4 - uz * across);
    } else {
      // Aim upstream by the drift over the time left, never more than `crab` off the straight line.
      const time = d / BOATMAN.speed;
      const drifted = Math.atan2(dz - FLOW.z * time, dx - FLOW.x * time);
      const off = wrap(drifted - straight);
      toAim = straight + Math.max(-BOATMAN.crab, Math.min(BOATMAN.crab, off));
    }
  }
  const error = wrap(toAim - s.yaw);
  out.side = clamp(-BOATMAN.steer * error);
  const closing = (s.vx * dx + s.vz * dz) / d;
  out.push =
    closing > gap / 3 + 0.1
      ? -1
      : Math.min(1, gap / BOATMAN.ease + 0.25) *
        Math.max(0.15, 1 - Math.abs(error) / BOATMAN.offCourse);
  return { arrived: false };
}

/** Pole where it reaches the bed, paddle where it does not (for a poled hull). */
function chooseDrive(boat: Boat, water: Water) {
  const s = boat.state;
  if (boat.spec.drive !== 'pole') return;
  if (s.drive.kind === 'pole') {
    if (s.drive.noBottom) s.drive = newDrive('paddle');
    return;
  }
  const c = Math.cos(s.yaw);
  const sn = Math.sin(s.yaw);
  const px = s.x + s.poler.x * c - s.poler.z * sn;
  const pz = s.z + s.poler.x * sn + s.poler.z * c;
  const depth = water.surface - water.bed(px, pz);
  if (
    depth <
    boat.spec.poleLength - DRIVES.pole.reachAbove - BOATMAN.poleMargin
  )
    s.drive = newDrive('pole');
}
