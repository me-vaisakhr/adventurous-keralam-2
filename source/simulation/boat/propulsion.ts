import type { DriveKind, HullSpec } from './hull.js';
import type { Water } from './water.js';

/**
 * How a vanji is driven: the pole (oonnukol), the paddle (thuzha) or an oar.
 * The pole pushes off the bed, so it works only where the water is shallower
 * than it reaches: planted behind the poler, pushed as the boat goes on past
 * it, let go after a stroke, walked back and planted again. In water too deep
 * it finds no bottom and the boatman must paddle. The paddle and oar work in
 * strokes: thrust in the power share of each, nothing on the return. Working
 * one side turns the bow away from it. Forces are estimates for one adult.
 * Pure, so it is unit-tested.
 */

export interface DriveCommand {
  /** −1 (back) … 1 (ahead). */
  push: number;
  /** −1 … 1: + works the right side, which turns the bow left. */
  side: number;
}

export const DRIVES = {
  pole: {
    /** Sustained push along the pole (N). */
    force: 300,
    /** How far the poler pushes past the plant before letting go (m). */
    stroke: 2.4,
    /** Lifting and walking the pole back (s). */
    recover: 1.3,
    /** The hands' height over the water: the pole reaches a bed this much less deep than its length (m). */
    reachAbove: 1.3,
    /** Planted this far behind the poler (m) and to the side worked. */
    plantBack: 0.4,
    plantSide: 0.5,
    /** The most the push is turned across the boat by working a side (rad): planted well out, the pole swings the stern. */
    steer: 0.6,
    /** Turning on the spot: how far round the push goes with no push ahead at all (rad, about 80°). */
    squareTurn: 1.4,
    /** A trailing pole's sideways drag, steering when not pushing (N). */
    drag: 40,
  },
  paddle: {
    force: 110,
    /** One stroke and its return (s). */
    period: 1.4,
    /** The share of a stroke that pushes. */
    power: 0.55,
    /** The steering stroke at the stern (N, sideways). */
    steer: 60,
  },
  oar: { force: 170, period: 2, power: 0.5, steer: 80 },
} as const;

/** Below this a command is taken as none. */
const DEAD = 0.05;
/** How much of the stroke's thrust turns the boat when worked on one side (as a share of the lever). */
const SIDE_TURN = 0.4;

export interface DriveState {
  kind: DriveKind;
  phase: 'free' | 'planted' | 'recover';
  /** Where the pole stands on the bed (world). */
  plantX: number;
  plantZ: number;
  /** The direction it was planted for: 1 ahead, −1 back. */
  plantFor: number;
  /** Seconds into a recovery or a stroke. */
  timer: number;
  /** The pole was put down and found no bottom (the boatman should paddle). */
  noBottom: boolean;
}

export function newDrive(kind: DriveKind): DriveState {
  return {
    kind,
    phase: 'free',
    plantX: 0,
    plantZ: 0,
    plantFor: 0,
    timer: 0,
    noBottom: false,
  };
}

/** Where the drive acts: the poler's or paddler's world spot, the boat's heading, and how far behind the centre they stand (m). */
export interface DriveAt {
  x: number;
  z: number;
  yaw: number;
  lever: number;
}

export interface DriveForce {
  /** World force (N). */
  x: number;
  z: number;
  /** About the vertical (N·m): + turns the bow towards the right. */
  moment: number;
}

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/** Thrust `force` along the heading turned by `turn` (+ to the right), acting `lever` m behind the centre. */
function thrust(
  out: DriveForce,
  yaw: number,
  force: number,
  turn: number,
  lever: number,
) {
  const along = force * Math.cos(turn);
  const across = force * Math.sin(turn);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // Heading (c, s), right (−s, c).
  out.x = along * c - across * s;
  out.z = along * s + across * c;
  out.moment = -lever * across;
}

function stopped(out: DriveForce) {
  out.x = 0;
  out.z = 0;
  out.moment = 0;
}

function poleForce(
  state: DriveState,
  spec: HullSpec,
  command: DriveCommand,
  at: DriveAt,
  water: Water,
  dt: number,
  out: DriveForce,
) {
  const p = DRIVES.pole;
  const push = clamp(command.push);
  const side = clamp(command.side);
  const c = Math.cos(at.yaw);
  const s = Math.sin(at.yaw);
  stopped(out);
  if (state.phase === 'recover') {
    state.timer += dt;
    if (state.timer >= p.recover) {
      state.phase = 'free';
      state.timer = 0;
    }
  }
  if (state.phase === 'free') {
    if (Math.abs(push) < DEAD) {
      // Trailing in the water, the pole steers a little.
      if (Math.abs(side) >= DEAD) out.moment = -side * p.drag * at.lever;
      return;
    }
    const dir = Math.sign(push);
    const sideways = (side >= 0 ? 1 : -1) * p.plantSide;
    const x = at.x - dir * p.plantBack * c - sideways * s;
    const z = at.z - dir * p.plantBack * s + sideways * c;
    if (water.surface - water.bed(x, z) > spec.poleLength - p.reachAbove) {
      state.noBottom = true;
      return;
    }
    state.noBottom = false;
    state.phase = 'planted';
    state.plantX = x;
    state.plantZ = z;
    state.plantFor = dir;
    state.timer = 0;
  }
  if (state.phase !== 'planted') return;
  state.timer += dt;
  // How far the poler has gone past the plant, along the heading.
  const past =
    state.plantFor * ((at.x - state.plantX) * c + (at.z - state.plantZ) * s);
  const lean = Math.atan2(
    Math.hypot(at.x - state.plantX, at.z - state.plantZ),
    0.8 * spec.poleLength,
  );
  if (Math.sign(push) !== state.plantFor || past > p.stroke || lean > 0.9) {
    state.phase = 'recover';
    state.timer = 0;
    return;
  }
  thrust(
    out,
    at.yaw,
    state.plantFor * p.force * Math.max(Math.abs(push), Math.abs(side)),
    // Working a side with little push ahead, the pole shoves the stern round nearly square across.
    side * (p.steer + (p.squareTurn - p.steer) * (1 - Math.abs(push))),
    at.lever,
  );
}

function strokeForce(
  state: DriveState,
  kind: 'paddle' | 'oar',
  command: DriveCommand,
  at: DriveAt,
  dt: number,
  out: DriveForce,
) {
  const d = DRIVES[kind];
  const push = clamp(command.push);
  const side = clamp(command.side);
  stopped(out);
  if (Math.abs(push) < DEAD) {
    state.timer = 0;
    // The blade held in the water at the stern, as a rudder.
    if (Math.abs(side) >= DEAD) out.moment = -side * d.steer * at.lever;
    return;
  }
  const inStroke = state.timer % d.period;
  state.timer += dt;
  if (inStroke >= d.power * d.period) return;
  thrust(out, at.yaw, d.force * push, 0, at.lever);
  out.moment =
    -side *
    (d.steer * at.lever + SIDE_TURN * d.force * Math.abs(push) * at.lever);
}

/** The force the drive puts on the boat this step (written into `out`), advancing its stroke. */
export function driveForce(
  state: DriveState,
  spec: HullSpec,
  command: DriveCommand,
  at: DriveAt,
  water: Water,
  dt: number,
  out: DriveForce,
): void {
  if (state.kind === 'pole')
    poleForce(state, spec, command, at, water, dt, out);
  else strokeForce(state, state.kind, command, at, dt, out);
}
