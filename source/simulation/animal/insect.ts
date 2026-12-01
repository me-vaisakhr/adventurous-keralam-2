/**
 * Butterflies and dragonflies over a Kerala yard: how each flies, where it settles, and how it gets away from a cat.
 * Pure data and arithmetic; the client draws them from position, heading, `wing` (the wings' phase) and `settled`.
 *
 * A butterfly flutters low (a few tens of centimetres to a couple of metres up) on an erratic, bobbing line at about
 * a metre a second, its wings beating slowly enough to see (about ten a second), and settles on flowers to feed for
 * a while, wings opening and closing. A dragonfly patrols near water: quick straight darts of several metres a second,
 * sharp turns, hovering, and back to its perch on a stick's tip, wings held flat out. Both fly by day and keep out of
 * the rain. Something leaping at them (a cat) sends a butterfly fluttering up and away, a dragonfly darting off.
 *
 * Sources: Dudley, The Biomechanics of Insect Flight (2000) — butterfly flight speeds and wingbeat frequencies (about
 * 5–15 Hz), dragonfly speeds and wingbeats (about 30 Hz), hovering; Corbet, Dragonflies: Behaviour and Ecology of
 * Odonata (1999) — perching and patrolling; Kunte, Butterflies of Peninsular India (2000) — the common species of
 * Kerala gardens. Speeds and timings are Unverified in the asset sheet.
 */

import { henRandom } from './hen.js';

/** The species: common in Kerala gardens and paddy edges. */
export type InsectKind =
  | 'plain-tiger'
  | 'grass-yellow'
  | 'common-crow'
  | 'common-mormon'
  | 'crimson-glider'
  | 'green-hawk';

export const BUTTERFLIES: readonly InsectKind[] = [
  'plain-tiger',
  'grass-yellow',
  'common-crow',
  'common-mormon',
];
export const DRAGONFLIES: readonly InsectKind[] = [
  'crimson-glider',
  'green-hawk',
];

export const isDragonfly = (kind: InsectKind) => DRAGONFLIES.includes(kind);

/** Its colours, as 0xRRGGBB: wings, their markings (border, spots or veins), and body. */
export interface InsectLook {
  kind: InsectKind;
  wing: number;
  mark: number;
  body: number;
  /** Wingspan (m). */
  span: number;
}

const LOOKS: Record<InsectKind, Omit<InsectLook, 'kind'>> = {
  // Orange with a black border and white spots at the tips.
  'plain-tiger': {
    wing: 0xd8862a,
    mark: 0x1a1412,
    body: 0x1a1412,
    span: 0.075,
  },
  // Small, lemon yellow with a thin dark edge.
  'grass-yellow': {
    wing: 0xf0d630,
    mark: 0x3a2e10,
    body: 0x5a4a1a,
    span: 0.04,
  },
  // Glossy dark brown with rows of white spots on the margins.
  'common-crow': {
    wing: 0x3a2a22,
    mark: 0xece6dc,
    body: 0x1e1814,
    span: 0.085,
  },
  // A black swallowtail with a band of white spots.
  'common-mormon': {
    wing: 0x16141a,
    mark: 0xe8e2d8,
    body: 0x16141a,
    span: 0.09,
  },
  // A red dragonfly: crimson body, clear wings with red at their bases.
  'crimson-glider': {
    wing: 0xd8dce0,
    mark: 0xb02030,
    body: 0xc81e2e,
    span: 0.07,
  },
  // A green dragonfly with a dark-banded body.
  'green-hawk': { wing: 0xd8dce0, mark: 0x2a3a1a, body: 0x4a9a3a, span: 0.075 },
};

export function insectLook(kind: InsectKind): InsectLook {
  return { kind, ...LOOKS[kind] };
}

export interface InsectSpot {
  x: number;
  z: number;
  /** How high it settles there (m): a flower's head, a stick's tip. */
  y: number;
}

/** Something it keeps away from: where it is, and whether it is leaping at it now. */
export interface InsectThreat {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Leaping or swatting at it. */
  striking: boolean;
}

export interface InsectWorld {
  clock: number;
  hour: number;
  rain: number;
  /** Flowers (for butterflies) and perches (for dragonflies). */
  flowers: readonly InsectSpot[];
  perches: readonly InsectSpot[];
  threats: readonly InsectThreat[];
  /** Where it may fly: the stage's bounds. */
  open(x: number, z: number): boolean;
}

export type InsectState = 'fly' | 'settled' | 'away';

export interface Insect {
  id: string;
  look: InsectLook;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  state: InsectState;
  until: number;
  target?: InsectSpot | undefined;
  /** Where it is settled, if it is. */
  spot?: InsectSpot | undefined;
  /** The wings' phase (rad): the client flaps them by it. */
  wing: number;
  /** How open the wings are when settled (0 closed up – 1 spread). */
  open: number;
  /** Startled until this time: flying hard away. */
  startled: number;
  /** Caught (by a cat): gone. */
  caught: boolean;
  seed: number;
}

export const INSECT = {
  /** A butterfly: cruising speed (m/s), how high it flies (m), wingbeats a second; settles on a flower for a while. */
  butterfly: {
    speed: 1.0,
    low: 0.25,
    high: 1.8,
    beat: 10,
    flyFor: { min: 6, max: 20 },
    settleFor: { min: 6, max: 25 },
    /** Its erratic line: how hard it jinks and bobs. */
    jink: 4,
    bob: 0.35,
  },
  /** A dragonfly: dart speed (m/s), hovering, patrol height, wingbeats a second. */
  dragonfly: {
    speed: 5,
    low: 0.4,
    high: 1.6,
    beat: 30,
    flyFor: { min: 4, max: 12 },
    settleFor: { min: 5, max: 30 },
    dart: { min: 0.4, max: 1.2 },
  },
  /** Something striking at it within this far (m), or anything within `near` m, sends it off. */
  strikeNear: 0.9,
  near: 0.35,
  startledFor: 1.5,
  /** Out by day (hours); in heavy rain it hides. */
  day: { from: 7.5, to: 17.5 },
  rainAway: 0.3,
} as const;

export function newInsect(
  id: string,
  seed: number,
  kind: InsectKind,
  at: { x: number; z: number },
): Insect {
  const [r, next] = henRandom(seed ^ 0x1b5e);
  return {
    id,
    look: insectLook(kind),
    x: at.x,
    y: 0.8,
    z: at.z,
    vx: 0,
    vy: 0,
    vz: 0,
    heading: r * Math.PI * 2,
    state: 'fly',
    until: 0,
    wing: r * 6,
    open: 0,
    startled: -Infinity,
    caught: false,
    seed: next,
  };
}

function roll(insect: Insect): number {
  const [value, next] = henRandom(insect.seed);
  insect.seed = next;
  return value;
}

const between = (insect: Insect, range: { min: number; max: number }) =>
  range.min + roll(insect) * (range.max - range.min);

/** Somewhere to make for: a flower or perch to settle on, or a point to wander toward. */
function nextTarget(insect: Insect, world: InsectWorld): InsectSpot {
  const dragon = isDragonfly(insect.look.kind);
  const p = dragon ? INSECT.dragonfly : INSECT.butterfly;
  for (let tries = 0; tries < 8; tries++) {
    const a = roll(insect) * Math.PI * 2;
    const r = dragon ? 2 + roll(insect) * 5 : 1 + roll(insect) * 4;
    const x = insect.x + Math.cos(a) * r;
    const z = insect.z + Math.sin(a) * r;
    if (world.open(x, z))
      return { x, z, y: p.low + roll(insect) * (p.high - p.low) };
  }
  return { x: insect.x, z: insect.z, y: insect.y };
}

/** Step it `seconds` on, changed in place. */
export function stepInsect(
  insect: Insect,
  world: InsectWorld,
  seconds: number,
): void {
  if (insect.caught) return;
  const { clock, hour } = world;
  const dragon = isDragonfly(insect.look.kind);
  const p = dragon ? INSECT.dragonfly : INSECT.butterfly;
  const out =
    hour >= INSECT.day.from &&
    hour < INSECT.day.to &&
    world.rain < INSECT.rainAway;

  // Night or rain: away into the leaves till it is over.
  if (!out) {
    insect.state = 'away';
    insect.spot = undefined;
    return;
  }
  if (insect.state === 'away') {
    insect.state = 'fly';
    insect.until = clock + between(insect, p.flyFor);
    insect.y = p.low;
  }

  // Something leaping at it, or right on it: up and away.
  for (const t of world.threats) {
    const d = Math.hypot(t.x - insect.x, t.y - insect.y, t.z - insect.z);
    if (
      (t.striking && d < INSECT.strikeNear) ||
      (d < INSECT.near && clock > insect.startled)
    ) {
      insect.startled = clock + INSECT.startledFor;
      insect.state = 'fly';
      insect.spot = undefined;
      const away = Math.atan2(insect.z - t.z, insect.x - t.x);
      const far = dragon ? 5 : 2.5;
      const x = insect.x + Math.cos(away) * far;
      const z = insect.z + Math.sin(away) * far;
      insect.target = {
        x: world.open(x, z) ? x : insect.x - Math.cos(away) * far,
        z: world.open(x, z) ? z : insect.z - Math.sin(away) * far,
        y: Math.min(p.high + 0.6, insect.y + (dragon ? 0.8 : 1.2)),
      };
      insect.until = clock + between(insect, p.flyFor);
      break;
    }
  }
  const startled = clock < insect.startled;

  if (insect.state === 'settled') {
    // On a flower (wings opening and closing as it feeds) or a perch (wings flat).
    insect.vx = insect.vy = insect.vz = 0;
    if (insect.spot) {
      insect.x = insect.spot.x;
      insect.y = insect.spot.y;
      insect.z = insect.spot.z;
    }
    insect.open = dragon ? 1 : 0.5 + 0.5 * Math.sin(clock * 1.3 + insect.seed);
    insect.wing += seconds * (dragon ? 0 : 1.3);
    if (clock >= insect.until) {
      insect.state = 'fly';
      insect.spot = undefined;
      insect.target = nextTarget(insect, world);
      insect.until = clock + between(insect, p.flyFor);
    }
    return;
  }

  // Flying.
  insect.wing += seconds * p.beat * Math.PI * 2 * (startled ? 1.4 : 1);
  if (!insect.target) insect.target = nextTarget(insect, world);
  // Time to settle: a flower (butterfly) or its perch (dragonfly) nearby.
  if (clock >= insect.until && !startled && !insect.spot) {
    const spots = dragon ? world.perches : world.flowers;
    let best: InsectSpot | undefined;
    let far = 8;
    for (const s of spots) {
      const d = Math.hypot(s.x - insect.x, s.z - insect.z);
      if (d < far) {
        far = d;
        best = s;
      }
    }
    if (best) {
      insect.spot = best;
      insect.target = best;
    } else insect.until = clock + between(insect, p.flyFor);
  }
  const t = insect.target;
  const dx = t.x - insect.x;
  const dy = t.y - insect.y;
  const dz = t.z - insect.z;
  const d = Math.hypot(dx, dz);
  if (dragon) {
    // Darts: a straight dash at full speed, a sharp stop and a hover, then the next.
    const speed = p.speed * (startled ? 1.5 : 1);
    if (d > 0.08 || Math.abs(dy) > 0.05) {
      const k = Math.min(
        1,
        (speed * seconds) / Math.max(1e-6, Math.hypot(d, dy)),
      );
      insect.vx = (dx * k) / seconds;
      insect.vy = (dy * k) / seconds;
      insect.vz = (dz * k) / seconds;
      insect.heading = Math.atan2(-dz, dx);
    } else {
      // Hovering: barely moving, then the next dart.
      insect.vx = insect.vy = insect.vz = 0;
      if (insect.spot) {
        insect.state = 'settled';
        insect.until = clock + between(insect, p.settleFor);
        return;
      }
      if (roll(insect) < seconds / INSECT.dragonfly.dart.min)
        insect.target = nextTarget(insect, world);
    }
  } else {
    // A butterfly's flutter: toward where it is going, but jinking side to side and bobbing up and down.
    const want = Math.atan2(-dz, dx);
    let turn = want - insect.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const jink =
      Math.sin(clock * 3.1 + insect.seed) * 0.8 + (roll(insect) - 0.5) * 1.5;
    insect.heading +=
      (turn * 2.5 + jink * INSECT.butterfly.jink * 0.3) * seconds;
    const speed = p.speed * (startled ? 2.2 : 1) * Math.min(1, 0.3 + d);
    insect.vx = Math.cos(insect.heading) * speed;
    insect.vz = -Math.sin(insect.heading) * speed;
    // Each wingbeat lifts it a little: the bobbing line.
    insect.vy =
      dy * 1.2 +
      Math.sin(insect.wing) * INSECT.butterfly.bob * 2 +
      (startled ? 0.6 : 0);
    if (d < 0.08 && Math.abs(dy) < 0.06) {
      if (insect.spot) {
        insect.state = 'settled';
        insect.until = clock + between(insect, p.settleFor);
        return;
      }
      insect.target = nextTarget(insect, world);
    }
  }
  insect.x += insect.vx * seconds;
  insect.y = Math.max(0.08, Math.min(3, insect.y + insect.vy * seconds));
  insect.z += insect.vz * seconds;
  if (!world.open(insect.x, insect.z)) {
    insect.x -= insect.vx * seconds * 2;
    insect.z -= insect.vz * seconds * 2;
    insect.target = nextTarget(insect, world);
  }
}
