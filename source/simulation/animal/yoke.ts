/**
 * A pair of oxen under one yoke (the nukam), worked as one team (art/records/m13-ox.md): the yoke's middle goes where
 * the driver sends it, each ox under its end in front of its hump (the near ox on the left, the off ox on the right),
 * both facing the way the yoke faces. They answer a call after a beat; walk at the pace their load allows (a pair
 * ploughs at about 1 m/s); match their stride (their footfalls only loosely in step); lean into the yoke and lower
 * their heads under a heavy pull, digging in to start it; and a lazy ox lags until it gets the goad or its tail
 * twisted. At the end of a furrow the inner ox nearly pivots on the spot while the outer walks round. Pure.
 */
import { RUMINANT, type Ruminant } from './ruminant.js';

export type Implement = 'none' | 'plough' | 'plank' | 'cart';
export type TeamCommand = 'stop' | 'walk' | 'faster' | 'slow' | 'back';
/** What the driver says or does: the stage voices them. */
export type TeamCall = 'walk-on' | 'whoa' | 'turn' | 'goad' | 'tail';

export interface Team {
  id: string;
  near: string;
  off: string;
  implement: Implement;
  /** The oxen's size (1 = a Vechur cow): the yoke's width and their pace scale with it. */
  size: number;
  /** The yoke's middle, which way it faces (rad, from +x toward −z) and how fast it goes along that (m/s). */
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** The last call, and the one the oxen are answering (after `heardAt`). */
  command: TeamCommand;
  heard: TeamCommand;
  heardAt: number;
  /** Waypoints for the yoke's middle, and the one it is going to. */
  path: { x: number; z: number }[];
  pathIndex: number;
  /** Turning on the spot about the inner ox's end of the yoke, to face `to`. */
  pivot?:
    | { side: 'near' | 'off'; x: number; z: number; to: number }
    | undefined;
  /** The stride (Hz) and each ox's step phase (0–1); their phases drift toward `sync` apart. */
  stride: { rate: number; near: number; off: number; sync: number };
  /** Leaning into the yoke (0 – 1). */
  lean: number;
  /** Each ox's share of the pull (1 pulling its weight). */
  share: { near: number; off: number };
  lazy?: 'near' | 'off' | undefined;
  goadAt: number;
  goads: number;
  calls: TeamCall[];
  seed: number;
}

export const TEAM = {
  /** The yoke's two neck seats this far apart (m) for a pair of size 1.2 (Kasaragod). EST. */
  gap: 0.95,
  /** The oxen answer a call this long after it (s). */
  answer: { min: 0.6, max: 1.2 },
  /** Walking pace by load (m/s at size 1.2; record: 1.05 measured ploughing in Kerala). */
  pace: { none: 1.1, plough: 0.95, plank: 0.8, cart: 1.1 } satisfies Record<
    Implement,
    number
  >,
  /** The pull as a share of a pair's weight (record: about 16 % ploughing); 0.2 leans them fully. */
  pull: { none: 0, plough: 0.16, plank: 0.22, cart: 0.08 } satisfies Record<
    Implement,
    number
  >,
  /** Their step phases may differ this much once settled (in-step footfalls are not sourced). */
  drift: 0.12,
  /** Turning on the spot at the yoke (rad/s), and the sharpest bend taken walking (rad) before it turns on the spot. */
  turn: 0.9,
  pivotFrom: 1.75,
  /** Speeding up and slowing (m/s²). */
  accel: 0.6,
  brake: 1.4,
  /** A lazy ox's share falls to nothing over this long (s) between goads; it is goaded below `goadAt`. */
  lag: 12,
  goadBelow: 0.4,
} as const;

function roll(team: Team): number {
  team.seed = (Math.imul(team.seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0) + 1;
  return (team.seed % 10000) / 10000;
}

const forward = (h: number) => ({ x: Math.cos(h), z: -Math.sin(h) });
const leftOf = (h: number) => ({ x: -Math.sin(h), z: -Math.cos(h) });
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const wrapPhase = (p: number) => ((p % 1) + 1) % 1;

export function newTeam(
  id: string,
  near: Ruminant,
  off: Ruminant,
  at: { x: number; z: number; heading: number },
  implement: Implement,
  seed: number,
): Team {
  const team: Team = {
    id,
    near: near.id,
    off: off.id,
    implement,
    size: (near.look.size + off.look.size) / 2,
    x: at.x,
    z: at.z,
    heading: at.heading,
    speed: 0,
    command: 'stop',
    heard: 'stop',
    heardAt: 0,
    path: [],
    pathIndex: 0,
    stride: { rate: 0, near: 0, off: 0.5, sync: 0 },
    lean: 0,
    share: { near: 1, off: 1 },
    goadAt: -Infinity,
    goads: 0,
    calls: [],
    seed: seed >>> 0 || 1,
  };
  team.stride.sync = roll(team) * TEAM.drift * 0.8;
  near.yoked = id;
  off.yoked = id;
  return team;
}

/** The yoke's half-width for this pair. */
const halfGap = (team: Team) => (TEAM.gap * team.size) / 1.2 / 2;

/** The driver calls: the oxen answer after a beat. */
export function command(team: Team, said: TeamCommand, clock: number): void {
  if (said === team.command) return;
  team.command = said;
  team.heardAt =
    clock + TEAM.answer.min + roll(team) * (TEAM.answer.max - TEAM.answer.min);
  team.calls.push(said === 'stop' ? 'whoa' : 'walk-on');
}

export function setPath(team: Team, points: { x: number; z: number }[]): void {
  team.path = points;
  team.pathIndex = 0;
}

/** Where an ox stands under the yoke: its neck at the yoke's end on its side, facing as the yoke faces. */
export function oxUnderYoke(
  team: Team,
  which: 'near' | 'off',
  ox: Ruminant,
): { x: number; z: number; heading: number } {
  const f = forward(team.heading);
  const l = leftOf(team.heading);
  const side = (which === 'near' ? 1 : -1) * halfGap(team);
  const neck = RUMINANT.cow.half * ox.look.size * 0.8;
  return {
    x: team.x + l.x * side - f.x * neck,
    z: team.z + l.z * side - f.z * neck,
    heading: team.heading,
  };
}

/** The pace the team settles to for what it was told and what it pulls. */
function paceFor(team: Team): number {
  const base = TEAM.pace[team.implement] * Math.sqrt(team.size / 1.2);
  switch (team.heard) {
    case 'walk':
      return base;
    case 'faster':
      return base * 1.25;
    case 'slow':
      return base * 0.6;
    case 'back':
      return -0.3;
    default:
      return 0;
  }
}

/** Steps a second at a walking speed (m/s) for an ox of this size, as the drawing's walk. */
function strideRate(speed: number, size: number): number {
  const v = Math.abs(speed) / Math.sqrt(size);
  return (
    ((0.5 + 0.45 * Math.max(0.4, v)) * Math.min(1, v / 0.4)) / Math.sqrt(size)
  );
}

/** Advance the team, and put its two oxen under the yoke. */
export function stepTeam(
  team: Team,
  oxen: { near: Ruminant; off: Ruminant },
  clock: number,
  seconds: number,
): void {
  team.calls.length = 0;
  if (clock >= team.heardAt) team.heard = team.command;
  // The lazy ox's share falls off as it goes; below the mark the driver goads it (or twists its tail) and it pulls again.
  const going = team.heard !== 'stop' && Math.abs(team.speed) > 0.1;
  if (team.lazy && going) {
    const s = Math.max(0, team.share[team.lazy] - seconds / TEAM.lag);
    team.share[team.lazy] = s;
    if (s < TEAM.goadBelow && clock - team.goadAt > 3) {
      team.calls.push(team.goads % 2 === 0 ? 'goad' : 'tail');
      team.goads += 1;
      team.goadAt = clock;
      team.share[team.lazy] = 1;
    }
  }
  const pulling = Math.min(
    1,
    0.5 + 0.5 * Math.min(team.share.near, team.share.off),
  );
  const want = paceFor(team) * pulling;
  // Speeding up gently, stopping quickly.
  const step = want > team.speed ? TEAM.accel : TEAM.brake;
  team.speed += Math.max(
    -step * seconds,
    Math.min(step * seconds, want - team.speed),
  );
  if (team.heard === 'stop' && Math.abs(team.speed) < 0.02) team.speed = 0;

  let outer = Math.abs(team.speed);
  if (team.pivot) {
    // Turning about the inner ox's end of the yoke: the outer ox walks the arc.
    const p = team.pivot;
    // Aimed at the waypoint from where the yoke's middle is now (it swings as the team turns).
    const target = team.path[team.pathIndex];
    if (target) p.to = Math.atan2(-(target.z - team.z), target.x - team.x);
    const left = wrapAngle(p.to - team.heading);
    const turn =
      Math.sign(left) * Math.min(Math.abs(left), TEAM.turn * seconds);
    const dx = team.x - p.x;
    const dz = team.z - p.z;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    team.x = p.x + dx * c + dz * s;
    team.z = p.z - dx * s + dz * c;
    team.heading = wrapAngle(team.heading + turn);
    outer = halfGap(team) * 2 * TEAM.turn;
    team.speed = Math.min(team.speed, 0.2);
    if (Math.abs(left) < 0.05) team.pivot = undefined;
  } else if (team.path.length > 0 && team.heard !== 'stop') {
    // Along the path: toward the next waypoint, a sharp bend taken by turning on the spot.
    const target = team.path[team.pathIndex];
    if (target) {
      const dx = target.x - team.x;
      const dz = target.z - team.z;
      if (Math.hypot(dx, dz) < 0.4) {
        team.pathIndex = Math.min(team.path.length, team.pathIndex + 1);
      } else {
        const way = Math.atan2(-dz, dx);
        const bend = wrapAngle(way - team.heading);
        if (Math.abs(bend) > TEAM.pivotFrom) {
          // The inner ox turns on the spot (about its own middle); the yoke and the outer ox swing round it.
          const side = bend > 0 ? 'near' : 'off';
          const ox = side === 'near' ? oxen.near : oxen.off;
          const at = oxUnderYoke(team, side, ox);
          team.pivot = { side, x: at.x, z: at.z, to: way };
          team.calls.push('turn');
        } else {
          const most = TEAM.turn * seconds;
          team.heading = wrapAngle(
            team.heading + Math.max(-most, Math.min(most, bend)),
          );
        }
      }
    }
  }
  if (!team.pivot) {
    const f = forward(team.heading);
    team.x += f.x * team.speed * seconds;
    team.z += f.z * team.speed * seconds;
  }

  settle(team, oxen, clock, seconds, outer, going, want);
}

/**
 * A team carried along by what it draws (a cart on the road, moved by its owner): at `speed` m/s, its yoke staying
 * where it is, its oxen stepping, leaning and placed under it. `load` (0 – 1 t) slows a hill start and leans them in.
 */
export function stepTeamAt(
  team: Team,
  oxen: { near: Ruminant; off: Ruminant },
  clock: number,
  seconds: number,
  speed: number,
): void {
  team.calls.length = 0;
  const was = team.speed;
  team.speed = speed;
  const going = speed > 0.1;
  // Starting off, they dig in: as if told to walk at the pace they are reaching.
  team.heard = going || speed > was ? 'walk' : 'stop';
  const want = going ? Math.max(speed, was) : speed > was ? speed * 2 : 0;
  settle(team, oxen, clock, seconds, Math.abs(speed), going, want);
}

/** The pair's strides, the lean, and each ox under its end of the yoke. */
function settle(
  team: Team,
  oxen: { near: Ruminant; off: Ruminant },
  clock: number,
  seconds: number,
  outer: number,
  going: boolean,
  want: number,
) {
  // Their strides: one rate for the pair; each ox's phase pulled toward its mate's, `sync` apart.
  team.stride.rate = strideRate(outer, team.size);
  const inner = team.pivot ? team.pivot.side : undefined;
  const advance = team.stride.rate * seconds;
  team.stride.near = wrapPhase(
    team.stride.near + (inner === 'near' ? advance * 0.3 : advance),
  );
  team.stride.off = wrapPhase(
    team.stride.off + (inner === 'off' ? advance * 0.3 : advance),
  );
  if (!inner) {
    let diff = wrapPhase(team.stride.near - team.stride.off - team.stride.sync);
    if (diff > 0.5) diff -= 1;
    team.stride.off = wrapPhase(
      team.stride.off + diff * Math.min(1, seconds * 0.8),
    );
  }

  // The lean: into a heavy pull, most when starting it (digging in), eased.
  const pull = TEAM.pull[team.implement] / 0.2;
  const starting =
    team.heard !== 'stop' && Math.abs(team.speed) < Math.abs(want) * 0.8;
  const leanTo = starting ? 1 : going ? Math.min(1, pull) : 0;
  team.lean += (leanTo - team.lean) * Math.min(1, seconds * 4);

  for (const which of ['near', 'off'] as const) {
    const ox = oxen[which];
    const at = oxUnderYoke(team, which, ox);
    ox.x = at.x;
    ox.z = at.z;
    ox.heading = at.heading;
    ox.speed =
      inner === which
        ? outer * 0.15
        : team.pivot
          ? outer
          : Math.abs(team.speed);
    ox.gait = 'walk';
    const moving = ox.speed > 0.05;
    if (ox.pose !== (moving ? 'walk' : 'stand')) {
      ox.pose = moving ? 'walk' : 'stand';
      ox.poseStart = clock;
      ox.poseUntil = clock;
    }
    ox.activity = moving ? 'walk' : 'rest';
  }
}
