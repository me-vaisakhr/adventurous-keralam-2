import { BUS_STOP, type CrossSection } from './kinds.js';
import { sampleGround, newSample } from './ground.js';
import type { RoadNetwork } from './network.js';
import {
  aheadOn,
  indexAt,
  nextBridge,
  narrowsMeet,
  nextNarrow,
  nextJunction,
  onRoute,
  projectOnRoute,
  routePoint,
  type Route,
  type RouteSpot,
} from './route.js';
import {
  STOP_GAP,
  bridgeHeldBy,
  cycleOffset,
  edgeOffset,
  followSpeed,
  inPath,
  keepLeftOffset,
  mustGiveWay,
  reachable,
  safeToPass,
  turnOf,
  type Approach,
  type BridgeUser,
  canMeet,
} from './rules.js';

/**
 * A road bot: a driver keeping the basic rules (rules.ts) along its route. `planBot` reads the road and everything
 * near and says where to steer for, how fast to go, whether to sound the horn and what it waits for; `stepKinematic`
 * moves a traffic bot by that plan. The jeep's autopilot takes the same plan into its real controls.
 */

export type BotKind =
  | 'bus'
  | 'car'
  | 'auto'
  | 'bicycle'
  | 'bullock-cart'
  | 'jeep'
  | 'motorbike'
  | 'lorry';

export interface BotSpec {
  length: number;
  width: number;
  /** Pulling away (m/s²), its hardest braking (m/s²). */
  accel: number;
  brake: number;
  /** A share of the road's pace it keeps, and its own top pace (km/h). */
  pace: number;
  most: number;
  /** Its tightest turn (m, radius). */
  turn: number;
  /** Slow enough to be passed. */
  slow: boolean;
}

export const BOT_KINDS: Readonly<Record<BotKind, BotSpec>> = {
  bus: {
    length: 10.5,
    width: 2.45,
    accel: 0.8,
    brake: 3,
    pace: 0.8,
    most: 45,
    turn: 10,
    slow: false,
  },
  car: {
    length: 4.3,
    width: 1.7,
    accel: 1.5,
    brake: 5,
    pace: 1,
    most: 60,
    turn: 5.4,
    slow: false,
  },
  auto: {
    length: 2.6,
    width: 1.3,
    accel: 1,
    brake: 3.5,
    pace: 0.75,
    most: 40,
    turn: 4,
    slow: false,
  },
  bicycle: {
    length: 1.8,
    width: 0.6,
    accel: 0.6,
    brake: 2.5,
    pace: 1,
    most: 13,
    turn: 2.5,
    slow: true,
  },
  // A pair of bullocks at a walk (art/records/m12-bullock-cart.md): passed by the others, never passing.
  'bullock-cart': {
    length: 6.6,
    width: 1.7,
    accel: 0.3,
    brake: 1.5,
    pace: 1,
    most: 3.6,
    turn: 4,
    slow: true,
  },
  // The jeep's own autopilot brakes gently (at most 0.7 of the pedal, only once 3 km/h over): plan with that.
  jeep: {
    length: 3.9,
    width: 1.6,
    accel: 1,
    brake: 2.5,
    pace: 1,
    most: 60,
    turn: 5.5,
    slow: false,
  },
  // A Bullet (2.15 × 0.8) or a Chetak: quick off the mark, at the road's pace like a car; 80 km/h on an open road.
  motorbike: {
    length: 2.1,
    width: 0.8,
    accel: 2,
    brake: 5,
    pace: 1,
    most: 80,
    turn: 2.5,
    slow: false,
  },
  // A loaded Tata lorry (7.5 × 2.4): slow to pull away and to stop, 50 km/h at most; never passed as slow.
  lorry: {
    length: 7.5,
    width: 2.4,
    accel: 0.6,
    brake: 3,
    pace: 0.9,
    most: 50,
    turn: 9,
    slow: false,
  },
};

/** Something on the road a bot must mind: another bot, the player's vehicle, a walker, the cow. */
export interface Mover {
  id: string;
  x: number;
  z: number;
  heading: number;
  speed: number;
  length: number;
  width: number;
  what: 'vehicle' | 'walker' | 'cow';
  slow: boolean;
  /** A bot's own route and place on it (its junction and bridge intentions); none for the player or a walker. */
  bot?: Bot;
  /**
   * Parked, off duty: minded only as something in the way (followed, stopped behind, passed as slow), never as
   * traffic at a junction, a bridge or a narrow stretch, nor as one coming.
   */
  parked?: boolean;
}

export interface BotPlan {
  aim: { x: number; z: number };
  /** The pace wanted (m/s). */
  speed: number;
  horn: boolean;
  /** What it waits for, in words; empty when it is not waiting. */
  waiting: string;
}

export interface Bot {
  id: string;
  kind: BotKind;
  route: Route;
  along: number;
  x: number;
  z: number;
  /** Radians from +x toward −z (the vehicles' convention). */
  heading: number;
  speed: number;
  /** Its line now (m right of the route's), eased toward where it wants to be. */
  lateral: number;
  /** The one it is passing. */
  passing: string;
  /** Left of its wait at a bus stop (s), and the stop last served (m along; −1 none). */
  dwell: number;
  served: number;
  /**
   * Who decides a bus's stops: the kit (every stop, `BUS_STOP.dwell` s; the default) or a bus service (`world/traffic/
   * runs.ts`), which sets `serveAt` (m along) where it is to stop and clears it when it is to go.
   */
  stopsBy?: 'kit' | 'service';
  serveAt?: number | undefined;
  /** How long it has stood waiting (s), been blocked (s); a knock holds it (s left). */
  waited: number;
  blocked: number;
  hold: number;
  /** The horn sounded already for this blockage. */
  honked: boolean;
  /**
   * Who it waits on (an id; empty when it does not), and how: stopped behind them, or giving way to them (at a junction,
   * or one coming at a one-lane bridge or a narrow stretch).
   */
  waitsOn: string;
  waitsHow: '' | 'blocked' | 'giving-way';
  plan: BotPlan;
  /**
   * Where it is to stop and park, if anywhere short of its route's end (m along, and its line there: on the verge, or
   * its lane by a home spot): it plans to stand there, easing onto the line over the last `PARK_EASE` m.
   */
  park?: { along: number; lateral: number };
}

const kmh = (v: number) => v / 3.6;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const headingOf = (dx: number, dz: number) => Math.atan2(-dz, dx);
/** How far ahead (m) it looks to steer, at least and per m/s. */
const LOOK = { least: 4, perSpeed: 0.6, turning: 3 };
/** How fast it moves across to a new line (m/s). */
const SIDESTEP = 1.2;
/** The routes' samples lie about this far apart (m). */
const SAMPLE_GAP = 0.5;
/** Others it minds within this far (m). */
const MIND = 80;
/** A junction it starts minding this far before (m); an approaching other within this long (s) is in conflict. */
const JUNCTION_LOOK = { reach: 30, soon: 4, tie: 4 } as const;
const BRIDGE_LOOK = 40;
/** A waiting other's assumed pace, for its time to a place (m/s). */
const CREEP = 3;
/** A pass is judged at no more than this (m/s) over its speed now: what it can pick up while passing. */
const PASS_GAIN = 3;
/** Who-waits-on-whom is followed this many links; a ring of blocked ones inside a junction breaks after this (s). */
const CHAIN = 8;
const RING_BREAK = 5;
/**
 * Someone standing in its way (2026-11-14: a bus stood over 30 s for the player standing in the road at a junction):
 * it stops `gap` m short of them (room to ease round), sounds the horn (at 3 s, as for any blockage), waits till it has
 * stood `wait` s, then, with room on the road and nobody coming, eases round on the far side at `pace` (m/s, a walk)
 * on a line `clear` m clear of them, going on once it is at least `least` m clear; with no room it waits for them.
 */
const PERSON = { gap: 10, wait: 5, pace: 2, clear: 1.2, least: 1 } as const;
/**
 * How far short of someone in its way it stops (m): `PERSON.gap`; one turning wide (a bus, a lorry: `HEAVY_TURN`) far
 * enough back to get out on a line clear of them as it creeps up at a walk (out by its width and `PERSON.clear` takes
 * it about 3√(turn × that) on its kinematic or simulated steering; measured 2026-11-15).
 */
const personGap = (spec: BotSpec): number =>
  spec.turn > HEAVY_TURN
    ? Math.max(
        PERSON.gap,
        3 * Math.sqrt(spec.turn * (spec.width + PERSON.clear)) + PERSON.clear,
      )
    : PERSON.gap;
/** A narrow stretch is minded this far before it (m), and others on their way to it this far off (m). */
const NARROW_LOOK = 40;
const NARROW_REACH = 400;
/**
 * Waiting for a narrow stretch, or meeting one it cannot meet on the road within `TIGHT` m, it pulls this far (m) onto
 * the verge past its meeting line.
 */
const PULL_OVER = 1.5;
const TIGHT = 40;
/** A bot parking eases onto its place's line from this far before it (m), on it by `PARK_SETTLE` m before it. */
export const PARK_EASE = 40;
const PARK_SETTLE = 12;

export function newBot(
  id: string,
  kind: BotKind,
  route: Route,
  along: number,
): Bot {
  const p = routePoint(route, along);
  return {
    id,
    kind,
    route,
    along: onRoute(route, along),
    x: p.x,
    z: p.z,
    heading: headingOf(p.dx, p.dz),
    speed: 0,
    lateral: 0,
    passing: '',
    dwell: 0,
    served: -1,
    waited: 0,
    blocked: 0,
    hold: 0,
    honked: false,
    waitsOn: '',
    waitsHow: '',
    plan: { aim: { x: p.x, z: p.z }, speed: 0, horn: false, waiting: '' },
  };
}

/** The mover a bot is to the others. */
export function botMover(bot: Bot, out?: Mover): Mover {
  const spec = BOT_KINDS[bot.kind];
  const mover = out ?? {
    id: bot.id,
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    length: spec.length,
    width: spec.width,
    what: 'vehicle' as const,
    slow: spec.slow,
  };
  mover.x = bot.x;
  mover.z = bot.z;
  mover.heading = bot.heading;
  mover.speed = bot.speed;
  mover.bot = bot;
  return mover;
}

const spot: RouteSpot = { along: 0, lateral: 0, gap: 0 };
/** Where the bot itself is across its route. */
const self: RouteSpot = { along: 0, lateral: 0, gap: 0 };
const sample = newSample();

/** The approach of a mover to junction `node`: from its route if a bot, from its place and heading if not. */
function approachOf(
  network: RoadNetwork,
  mover: Mover,
  node: number,
): { approach: Approach; eta: number; inside: boolean } | undefined {
  const n = network.nodes[node];
  if (!n) return undefined;
  const d = Math.hypot(mover.x - n.x, mover.z - n.z);
  const bot = mover.bot;
  if (bot) {
    const next = nextJunction(bot.route, bot.along, JUNCTION_LOOK.reach);
    if (!next || next.pass.node !== node) return undefined;
    const speed = Math.max(mover.speed, bot.plan.waiting ? 0.1 : CREEP);
    return {
      approach: {
        major: next.pass.major,
        heading: next.pass.inHeading,
        turn: turnOf(next.pass.inHeading, next.pass.outHeading),
      },
      eta: next.ahead / speed,
      inside: next.ahead === 0,
    };
  }
  if (mover.what !== 'vehicle' || d > n.radius + JUNCTION_LOOK.reach)
    return undefined;
  const inside = d <= n.radius;
  const toward =
    ((n.x - mover.x) * Math.cos(mover.heading) -
      (n.z - mover.z) * Math.sin(mover.heading)) /
    (d || 1);
  if (!inside && toward < 0.5) return undefined;
  sampleGround(network, mover.x, mover.z, sample);
  return {
    approach: {
      major: n.major.includes(sample.road),
      heading: mover.heading,
      turn: 'straight',
    },
    eta: Math.max(0, d - n.radius) / Math.max(mover.speed, 0.1),
    inside,
  };
}

/**
 * Whether `first`, stopped behind something, waits on `me` down a chain of who waits on whom (2026-11-14: vehicles
 * stood inside a junction each in the other's way while the queues at its edges gave way to them for good).
 */
function waitsOnMe(
  movers: readonly Mover[],
  first: Bot | undefined,
  me: string,
): boolean {
  if (!first || first.waitsHow !== 'blocked') return false;
  let at: Bot | undefined = first;
  for (let k = 0; k < CHAIN && at && at.waitsOn; k += 1) {
    if (at.waitsOn === me) return true;
    const next: string = at.waitsOn;
    at = movers.find((m) => m.id === next)?.bot;
  }
  return false;
}

/**
 * The bot's plan for this frame among `movers` (itself among them is skipped). Changes the bot's own memory: its
 * pass, its stop, how long it has waited or been blocked, its line.
 */
export function planBot(
  network: RoadNetwork,
  bot: Bot,
  movers: readonly Mover[],
  seconds: number,
): BotPlan {
  const spec = BOT_KINDS[bot.kind];
  const { route } = bot;
  const v = Math.max(0, bot.speed);
  const brake = spec.brake * 0.5;
  const most = kmh(spec.most);
  let waiting = '';
  let horn = false;

  // 1. The road ahead: the slowest pace it can still brake to in time.
  let pace = most;
  const horizon = Math.min(90, (v * v) / (2 * brake) + 20);
  const i0 = indexAt(route, bot.along);
  const n = route.along.length;
  for (let k = 0; k * 0.5 <= horizon; k += 1) {
    const i = route.loop ? (i0 + k) % n : Math.min(n - 1, i0 + k);
    const d = aheadOn(route, bot.along, route.along[i] ?? 0);
    pace = Math.min(
      pace,
      reachable((route.cap[i] ?? most) * spec.pace, Math.max(0, d), brake),
    );
    if (!route.loop && i === n - 1) {
      pace = Math.min(pace, reachable(0, d - spec.length / 2, brake));
      if (d < spec.length) waiting = 'the end of the road';
    }
  }
  // Its parking place: stopped there.
  const parkAhead =
    bot.park === undefined ? undefined : bot.park.along - bot.along;
  if (parkAhead !== undefined)
    pace = Math.min(pace, reachable(0, parkAhead, brake));

  // 2. Its line: keep left; further over for one coming on a one-lane road.
  const here = route.road[i0] ?? 0;
  const section = network.roads[here]?.section;
  let oncoming = false;
  // One coming that it cannot meet on this road (a bus and a lorry in a passing place): both pull onto the verge.
  let tight = false;
  let nearestOncoming = Number.POSITIVE_INFINITY;
  let oncomingSpeed = 0;
  type Ahead = { mover: Mover; ahead: number; lateral: number; along: number };
  let blocker: Ahead | undefined;
  let blockerPace = Number.POSITIVE_INFINITY;
  const things: Ahead[] = [];
  for (const mover of movers) {
    if (mover.bot === bot || mover.id === bot.id) continue;
    if (Math.abs(mover.x - bot.x) > MIND || Math.abs(mover.z - bot.z) > MIND)
      continue;
    projectOnRoute(
      route,
      mover.x,
      mover.z,
      bot.along + MIND / 2 - 5,
      MIND / 2 + 5,
      spot,
    );
    if (spot.gap > 6) continue;
    const ahead = aheadOn(route, bot.along, spot.along);
    if (ahead > MIND || (route.loop && ahead > route.length - 10)) continue;
    things.push({ mover, ahead, lateral: spot.lateral, along: spot.along });
    const i = indexAt(route, spot.along);
    const along =
      Math.cos(
        wrap(mover.heading - headingOf(route.dx[i] ?? 1, route.dz[i] ?? 0)),
      ) * mover.speed;
    // Facing it counts, moving or not: two stopped nose to nose never moved over for each other (2026-11-14). Moving
    // over, one turned against me at all counts: a bus stopped askew across a lane was never squeezed past.
    const against = Math.cos(
      wrap(mover.heading - headingOf(route.dx[i] ?? 1, route.dz[i] ?? 0)),
    );
    const facing = against < -0.7;
    if (
      mover.what === 'vehicle' &&
      !mover.parked &&
      ahead < 50 &&
      (along < -0.5 || against < 0)
    )
      oncoming = true;
    if (mover.what === 'vehicle' && !mover.parked && (along < -0.5 || facing)) {
      if (
        ahead < TIGHT &&
        section &&
        !canMeet(section, spec.width, mover.width)
      )
        tight = true;
      if (spot.lateral > -0.5 && ahead < nearestOncoming) {
        nearestOncoming = ahead;
        oncomingSpeed = -along;
      }
    }
  }
  // Into a junction and through it, the line is the way out's too (2026-11-14: changing lines half way round a turn,
  // the simulated cars could not follow it and ran wide over the kerbs); not with one coming, for whom it keeps to its
  // own side (a bus moved out for a narrower road ahead met a bus coming, and both stood).
  const through =
    spec.turn <= HEAVY_TURN
      ? nextJunction(route, bot.along, TURN_AHEAD)
      : undefined;
  const lane =
    through && !oncoming
      ? (network.roads[route.road[indexAt(route, through.pass.exit)] ?? here]
          ?.section ?? section)
      : section;
  const lineOn = (on: CrossSection | undefined) =>
    !on
      ? 0
      : bot.kind === 'bicycle'
        ? cycleOffset(on)
        : bot.kind === 'bullock-cart'
          ? edgeOffset(on, spec.width)
          : keepLeftOffset(on, spec.width, oncoming) - (tight ? PULL_OVER : 0);
  // The nearer the middle of the two: one road's line may lie past the other's edge.
  let want = Math.max(lineOn(section), lineOn(lane));
  // The bus pulls into its stop's bay.
  const stop = bot.kind === 'bus' ? nextStop(bot) : undefined;
  if (stop !== undefined && section && Math.abs(stop) < BUS_STOP.bay)
    want = -(
      section.width / 2 -
      spec.width / 2 +
      Math.min(section.shoulder.width, 1)
    );

  // Near its parking place, its line is the place's: what stands on that line on the way is in its way.
  const parking =
    bot.park !== undefined && parkAhead !== undefined && parkAhead < PARK_EASE;
  if (parking && bot.park) {
    // With one coming it keeps over for them as far as its meeting line (2026-11-14: a Chetak pulling in to park in its
    // lane met a bus on a village road, and the two stood nose to nose).
    want = oncoming ? Math.min(bot.park.lateral, want) : bot.park.lateral;
    // Nor does it pass anyone: it pulls in behind (2026-11-14: one passing a cyclist on the right stopped there).
    bot.passing = '';
  }

  // 3. What is in its way: follow it, or stop behind it; pass a slow one when it is safe.
  const passed = bot.passing
    ? things.find((t) => t.mover.id === bot.passing)
    : undefined;
  if (
    bot.passing &&
    (!passed || passed.ahead < -(spec.length / 2 + passed.mover.length / 2 + 4))
  )
    bot.passing = '';
  // The pace a pass is judged at: what it can reach soon, not what the road allows.
  const passPace = Math.min(pace, most, v + PASS_GAIN);
  const person = passed?.mover.what === 'walker';
  /** The one it is easing round and has come as near as it may without being out on its line. */
  let heldByPerson = '';
  if (passed && bot.passing) {
    // Not yet level with it and one now coming: drop back behind it.
    const level = passed.ahead < (spec.length + passed.mover.length) / 2;
    const still = safeToPass({
      speed: Math.max(passPace, passed.mover.speed + 1.5),
      length: spec.length,
      slowSpeed: Math.max(0, passed.mover.speed),
      slowLength: passed.mover.length,
      gap: Math.max(0, passed.ahead - (spec.length + passed.mover.length) / 2),
      oncoming: nearestOncoming,
      oncomingSpeed,
    });
    // Never further left than its own line: one passed that pulls off onto the verge to park is left there
    // (2026-11-14: a taxi followed a cyclist it was passing onto the verge, and stood behind an auto parked there).
    if (!level && !still) bot.passing = '';
    else
      want = Math.max(
        want,
        passed.lateral +
          (spec.width + passed.mover.width) / 2 +
          (person ? PERSON.clear : 0.8),
      );
    // Round someone at a walk, once out on its line: till then it creeps up no nearer than `PERSON.clear` behind.
    if (person && bot.passing) {
      projectOnRoute(route, bot.x, bot.z, bot.along, 5, self);
      const out = self.lateral >= want - (PERSON.clear - PERSON.least);
      pace = Math.min(
        pace,
        out
          ? PERSON.pace
          : Math.min(
              PERSON.pace,
              followSpeed(
                passed.ahead -
                  (spec.length + passed.mover.length) / 2 -
                  PERSON.clear,
                0,
                spec.brake * 0.8,
              ),
            ),
      );
      // Crept up as near as it may and still not out on its line (a bus turns too wide to get out in the room it
      // left): it waits on them (2026-11-15: a bus stood 46 s by a player, sent as driving).
      if (!out && pace < 0.5) {
        waiting = 'someone ahead';
        heldByPerson = passed.mover.id;
      }
    }
  }
  const inPatch = (route.junction[i0] ?? -1) >= 0;
  let ringBroken = false;
  for (const thing of things) {
    if (thing.mover.id === bot.passing) continue;
    if (thing.ahead < -(spec.length / 2)) continue;
    // Level with me or behind my middle and stopped waiting on me: I go on (2026-11-14: two side by side, each a
    // little ahead of the other's back, each blocked on the other for good).
    if (
      thing.ahead <= 0 &&
      thing.mover.bot?.waitsHow === 'blocked' &&
      thing.mover.bot.waitsOn === bot.id
    )
      continue;
    // A ring of vehicles stuck in a junction (one of the two inside it), each in the next one's way: the lowest id
    // goes on through.
    const other = thing.mover.bot;
    if (
      other &&
      (inPatch ||
        (other.route.junction[indexAt(other.route, other.along)] ?? -1) >= 0) &&
      bot.blocked > RING_BREAK &&
      bot.id < other.id &&
      waitsOnMe(movers, other, bot.id)
    ) {
      ringBroken = true;
      continue;
    }
    const i = indexAt(route, thing.along);
    const along =
      Math.cos(
        wrap(
          thing.mover.heading - headingOf(route.dx[i] ?? 1, route.dz[i] ?? 0),
        ),
      ) * thing.mover.speed;
    // One facing me with a line of its own: judged on the line it is moving to (its right is my left), so the two
    // edge past each other rather than each waiting for the other to move over first.
    const facingBot =
      thing.mover.bot &&
      Math.cos(
        wrap(
          thing.mover.heading - headingOf(route.dx[i] ?? 1, route.dz[i] ?? 0),
        ),
      ) < -0.7;
    const itsLateral =
      facingBot && thing.mover.bot ? -thing.mover.bot.lateral : thing.lateral;
    const inWay =
      inPath(want, spec.width, itsLateral, thing.mover.width) ||
      inPath(bot.lateral, spec.width, itsLateral, thing.mover.width);
    if (!inWay) continue;
    const free =
      thing.ahead -
      (spec.length + thing.mover.length) / 2 -
      (thing.mover.what === 'walker' ? personGap(spec) : STOP_GAP);
    const follow = followSpeed(free, along, spec.brake * 0.8);
    if (follow < blockerPace) {
      blockerPace = follow;
      blocker = thing;
    }
    // One coming at it in its lane: the horn.
    if (along < -1 && thing.ahead < 40 && !bot.honked) {
      horn = true;
      bot.honked = true;
    }
  }
  if (blocker) {
    const b = blocker.mover;
    const nextJ = nextJunction(route, bot.along, 60);
    const nextB = nextBridge(route, bot.along, 60);
    // Only a slow vehicle (a cyclist, a bullock cart) is passed, and never by another slow one: a walker or the cow
    // in the road is waited for.
    const canPass =
      !parking &&
      b.slow &&
      b.what === 'vehicle' &&
      !spec.slow &&
      b.speed < 0.6 * pace &&
      // One parked is passed even near a junction (2026-11-14: a bus stood for good behind a jeep parked on the verge
      // of a village road 30 m from one, and the queue behind it).
      (b.parked || !nextJ || nextJ.ahead > 40) &&
      (!nextB || nextB.ahead > 40) &&
      safeToPass({
        speed: passPace,
        length: spec.length,
        slowSpeed: Math.max(0, b.speed),
        slowLength: b.length,
        gap: Math.max(0, blocker.ahead - (spec.length + b.length) / 2),
        oncoming: nearestOncoming,
        oncomingSpeed,
      });
    // Someone standing in its way, waited for a while: round them, if the road has room for it a metre clear.
    const around = blocker.lateral + (spec.width + b.width) / 2 + PERSON.clear;
    const easeRound =
      !parking &&
      b.what === 'walker' &&
      b.speed < 0.5 &&
      bot.blocked > PERSON.wait &&
      section !== undefined &&
      around + spec.width / 2 <= section.width / 2 + section.shoulder.width &&
      safeToPass({
        speed: PERSON.pace,
        length: spec.length,
        slowSpeed: 0,
        slowLength: b.length,
        gap: Math.max(0, blocker.ahead - (spec.length + b.length) / 2),
        oncoming: nearestOncoming,
        oncomingSpeed,
      });
    if (easeRound && !bot.passing) {
      bot.passing = b.id;
      want = Math.max(want, around);
      pace = 0;
    } else if (canPass && !bot.passing) {
      bot.passing = b.id;
      horn = true;
      want = Math.max(want, blocker.lateral + (spec.width + b.width) / 2 + 0.8);
    } else {
      pace = Math.min(pace, blockerPace);
      if (blockerPace < 0.5)
        waiting = `${b.what === 'vehicle' ? 'traffic' : b.what === 'cow' ? 'the cow' : 'someone'} ahead`;
    }
  }

  // 4. A junction ahead: give way as the rules say, stopping at the patch's edge.
  let yieldTo = '';
  let boxedBy = '';
  /** The junction ahead: where it stops short of it, and where its patch ends (m ahead). */
  let edge: { stopAt: number; past: number } | undefined;
  /** The one coming it waits for at a one-lane bridge or a narrow stretch. */
  let heldBy = '';
  const junction = nextJunction(route, bot.along, JUNCTION_LOOK.reach);
  if (junction && junction.ahead > 0) {
    const stopAt = junction.ahead - spec.length / 2 - 1;
    if (stopAt > -0.5) {
      const mine: Approach = {
        major: junction.pass.major,
        heading: junction.pass.inHeading,
        turn: turnOf(junction.pass.inHeading, junction.pass.outHeading),
      };
      let conflict = false;
      let allStill = true;
      let first = true;
      let with_ = '';
      for (const mover of movers) {
        if (mover.bot === bot || mover.what !== 'vehicle' || mover.parked)
          continue;
        // One stuck waiting on me cannot go before I do.
        if (waitsOnMe(movers, mover.bot, bot.id)) continue;
        const theirs = approachOf(network, mover, junction.pass.node);
        if (!theirs) continue;
        if (
          Math.abs(wrap(theirs.approach.heading - mine.heading)) <
          Math.PI / 6
        )
          continue;
        if (
          theirs.inside ||
          (theirs.eta < JUNCTION_LOOK.soon &&
            mustGiveWay(mine, theirs.approach))
        ) {
          conflict = true;
          if (!with_) with_ = mover.id;
          if (theirs.inside || mover.speed > 0.3) allStill = false;
          if (mover.bot && mover.id < bot.id) first = false;
        }
      }
      // Everyone stopped, looking at each other: after a while the lowest id among them goes first.
      if (conflict && !(allStill && first && bot.waited > JUNCTION_LOOK.tie)) {
        pace = Math.min(pace, followSpeed(stopAt, 0, spec.brake * 0.8));
        waiting = `giving way at ${network.nodes[junction.pass.node]?.name ?? 'the junction'}`;
        yieldTo = with_;
      }
      // Keep the junction clear: one standing just past it on my way, with no room for me behind it, is waited for at
      // the near edge, not in the middle (2026-11-14: a lorry stood in the quarry gate behind a bus waiting for a
      // narrow stretch, and held up the crossing traffic the bus waited for).
      const past = junction.ahead + junction.pass.exit - junction.pass.entry;
      edge = { stopAt, past };
      for (const thing of things) {
        const other = thing.mover;
        // Standing, or about to (it waits for something).
        const stopping = other.speed <= 0.5 || Boolean(other.bot?.plan.waiting);
        if (other.parked || !stopping || other.id === bot.passing) continue;
        const back = thing.ahead - other.length / 2;
        if (back < past - 0.5 || back - past >= spec.length + STOP_GAP)
          continue;
        const i = indexAt(route, thing.along);
        const sameWay =
          Math.cos(
            wrap(other.heading - headingOf(route.dx[i] ?? 1, route.dz[i] ?? 0)),
          ) > 0;
        if (
          !sameWay ||
          !(
            inPath(want, spec.width, thing.lateral, other.width) ||
            inPath(bot.lateral, spec.width, thing.lateral, other.width)
          )
        )
          continue;
        pace = Math.min(pace, followSpeed(stopAt, 0, spec.brake * 0.8));
        if (!yieldTo) waiting = 'traffic past the junction';
        boxedBy ||= other.id;
      }
    }
  }

  // 5. A one-lane bridge ahead: one at a time.
  const bridge = nextBridge(route, bot.along, BRIDGE_LOOK);
  if (bridge && bridge.ahead > 0) {
    const stopAt = bridge.ahead - spec.length / 2 - 3;
    if (stopAt > -0.5) {
      const users: BridgeUser[] = [];
      for (const mover of movers) {
        if (mover.bot === bot || mover.what !== 'vehicle' || mover.parked)
          continue;
        const other = mover.bot;
        if (other) {
          const theirs = nextBridge(other.route, other.along, BRIDGE_LOOK);
          if (
            !theirs ||
            theirs.pass.key !== bridge.pass.key ||
            theirs.pass.dir === bridge.pass.dir
          )
            continue;
          users.push({
            onDeck: theirs.ahead === 0,
            eta: theirs.ahead / Math.max(mover.speed, CREEP),
            id: mover.id,
          });
          continue;
        }
        // The player: on the deck (or about to be) and not going my way.
        sampleGround(network, mover.x, mover.z, sample);
        const deck = sample.feature === 'bridge' && sample.zone >= 2;
        const i = indexAt(route, aheadOn(route, 0, bot.along + bridge.ahead));
        const myWay = headingOf(route.dx[i] ?? 1, route.dz[i] ?? 0);
        if (deck && Math.abs(wrap(mover.heading - myWay)) > Math.PI / 2)
          users.push({ onDeck: true, eta: 0, id: mover.id });
      }
      const by = bridgeHeldBy(bridge.ahead / Math.max(v, CREEP), bot.id, users);
      if (by) {
        pace = Math.min(pace, followSpeed(stopAt, 0, spec.brake * 0.8));
        waiting = 'one on the bridge';
        heldBy ||= by.id;
      }
    }
  }

  // 5b. A narrow road ahead: one at a time with those it cannot meet on it, as at the bridge (2026-11-14: a bus and a
  // lorry met nose to nose on the quarry road, two cars on a laterite lane, and stood for good).
  const narrow = nextNarrow(route, bot.along, NARROW_LOOK);
  if (narrow && narrow.ahead > 0) {
    // Waiting in the passing place before it, its nose short of the stretch, pulled over onto the verge.
    const stopAt = narrow.ahead - spec.length / 2 - 2;
    if (stopAt > -0.5) {
      const users: BridgeUser[] = [];
      for (const mover of movers) {
        const other = mover.bot;
        if (!other || other === bot) continue;
        // Those coming the other way: on it, or how soon they reach its far end (where they come on).
        const theirs = nextNarrow(other.route, other.along, NARROW_REACH);
        if (!theirs || !narrowsMeet(narrow.pass, theirs.pass)) continue;
        const where = network.roads[narrow.pass.road];
        if (
          !where ||
          canMeet(where.section, spec.width, BOT_KINDS[other.kind].width)
        )
          continue;
        users.push({
          onDeck: theirs.ahead === 0,
          eta: theirs.ahead / Math.max(mover.speed, CREEP),
          id: mover.id,
        });
      }
      const by = bridgeHeldBy(narrow.ahead / Math.max(v, CREEP), bot.id, users);
      if (by) {
        // Its place to wait just past a junction, too short for it: it waits short of the junction instead.
        const boxed =
          edge !== undefined &&
          edge.past < narrow.ahead &&
          stopAt - spec.length / 2 < edge.past;
        pace = Math.min(
          pace,
          followSpeed(
            boxed && edge ? edge.stopAt : stopAt,
            0,
            spec.brake * 0.8,
          ),
        );
        waiting = 'one coming on the narrow road';
        heldBy ||= by.id;
        if (section)
          want = keepLeftOffset(section, spec.width, true) - PULL_OVER;
      }
    }
  }

  // 6. The bus at its stop: in, ten seconds, out.
  if (bot.kind === 'bus' && bot.stopsBy === 'service') {
    // Its service says where to stop and when to go: it stands at the stop till then.
    if (stop !== undefined) {
      pace = Math.min(pace, followSpeed(stop, 0, brake));
      if (stop < 0.8 && v < 0.3) {
        pace = 0;
        waiting = 'at the bus stop';
      }
    }
  } else if (bot.kind === 'bus') {
    if (bot.dwell > 0) {
      bot.dwell = Math.max(0, bot.dwell - seconds);
      pace = 0;
      waiting = 'at the bus stop';
      if (bot.dwell === 0) bot.served = bot.along;
    } else if (stop !== undefined) {
      pace = Math.min(pace, followSpeed(stop, 0, brake));
      // Stopped at it or a little past it (a bus on its real simulation brakes softer than its plan): served there.
      if (stop < 0.8 && v < 0.3) {
        bot.dwell = BUS_STOP.dwell;
        pace = 0;
        waiting = 'at the bus stop';
      }
    }
  }

  // 7. A knock holds it where it is.
  if (bot.hold > 0) {
    bot.hold = Math.max(0, bot.hold - seconds);
    pace = 0;
    waiting = 'stopped after a knock';
  }

  // Waiting and the horn: once when blocked three seconds.
  const still = pace < 0.3 && v < 0.5;
  bot.waited = still ? bot.waited + seconds : 0;
  // Going on through a ring, the time stays counted: the break holds until it is clear.
  if (blocker && blockerPace < 0.5) bot.blocked += seconds;
  else if (!ringBroken) {
    bot.blocked = 0;
    if (!blocker) bot.honked = false;
  }
  if (blocker && blockerPace < 0.5) {
    bot.waitsOn = blocker.mover.id;
    bot.waitsHow = 'blocked';
  } else if (heldByPerson) {
    bot.waitsOn = heldByPerson;
    bot.waitsHow = 'blocked';
  } else if (boxedBy && pace < 0.5) {
    bot.waitsOn = boxedBy;
    bot.waitsHow = 'blocked';
  } else if (yieldTo || (heldBy && pace < 0.5)) {
    bot.waitsOn = yieldTo || heldBy;
    bot.waitsHow = 'giving-way';
  } else {
    bot.waitsOn = '';
    bot.waitsHow = '';
  }
  if (bot.blocked > 3 && !bot.honked) {
    horn = true;
    bot.honked = true;
  }

  // Round a turn through a junction, its line no tighter than it can turn (2026-11-14: on the keep-left line inside a
  // junction's sharp corner it could not turn as tight, swung wide and ran over the kerbs). Not with one coming: it
  // keeps to its side for them (a lorry out in the middle for its turn met an auto coming out of it, and both stood).
  if (through && section && !parking && !oncoming)
    want = turnableLine(route, bot.along, want, spec, section);

  // Ease across to the line it wants (its parking place's, near it); steer for a point ahead on it.
  let step = SIDESTEP * seconds;
  if (parking && bot.park && parkAhead !== undefined) {
    step = Math.max(
      step,
      (Math.abs(want - bot.lateral) * v * seconds) /
        Math.max(1, parkAhead - PARK_SETTLE),
    );
  }
  bot.lateral += Math.max(-step, Math.min(step, want - bot.lateral));
  const turning =
    spec.turn <= HEAVY_TURN &&
    nextJunction(route, bot.along, LOOK.least + LOOK.perSpeed * v);
  // Through a junction, or round someone in the road: a nearer aim, no corner cut.
  const look =
    turning || (person && bot.passing)
      ? LOOK.turning
      : LOOK.least + LOOK.perSpeed * v;
  // Parking, it steers for its place, not past it (where the road may bend away into a junction).
  const aimAt =
    parking && bot.park
      ? Math.min(bot.along + look, Math.max(bot.park.along, bot.along + 1))
      : bot.along + look;
  const aim = routePoint(route, aimAt, bot.lateral);
  bot.plan = {
    aim: { x: aim.x, z: aim.z },
    speed: Math.max(0, pace),
    horn,
    waiting,
  };
  return bot.plan;
}

/** The route's tightest turn is looked for this far ahead (m): what a sidestep at `SIDESTEP` gets ready for. */
const TURN_AHEAD = 10;
/**
 * A vehicle turning wider than this (m: a bus, a lorry) takes junctions as before, on its line along the roads'
 * corner: no line round the patch is drivable for it, and moved about for one it swung out and stood across the road
 * (2026-11-14, the soak's hill bazaar and bazaar ring).
 */
const HEAVY_TURN = 6;

/**
 * `want` moved, if need be, toward a line round the tightest turn within `TURN_AHEAD` m no tighter than the kind's
 * turn.
 */
function turnableLine(
  route: Route,
  along: number,
  want: number,
  spec: BotSpec,
  section: { width: number },
): number {
  const n = route.along.length;
  const i0 = indexAt(route, along);
  let tightest = 0;
  for (let k = 0; k * SAMPLE_GAP <= TURN_AHEAD; k += 1) {
    const i = route.loop ? (i0 + k) % n : Math.min(n - 1, i0 + k);
    const j = route.loop ? (i + 2) % n : Math.min(n - 1, i + 2);
    const m = route.loop ? (i + 1) % n : Math.min(n - 1, i + 1);
    const run =
      Math.hypot(
        (route.x[m] ?? 0) - (route.x[i] ?? 0),
        (route.z[m] ?? 0) - (route.z[i] ?? 0),
      ) +
      Math.hypot(
        (route.x[j] ?? 0) - (route.x[m] ?? 0),
        (route.z[j] ?? 0) - (route.z[m] ?? 0),
      );
    if (run < 1e-6) continue;
    const bend =
      wrap(
        headingOf(route.dx[j] ?? 1, route.dz[j] ?? 0) -
          headingOf(route.dx[i] ?? 1, route.dz[i] ?? 0),
      ) / run;
    if (Math.abs(bend) > Math.abs(tightest)) tightest = bend;
  }
  if (Math.abs(tightest) < 1e-3) return want;
  const radius = 1 / Math.abs(tightest);
  const most = Math.max(0, section.width / 2 - spec.width / 2);
  // Headings turn + to the left: a left turn's line is no further left than its radius less the kind's turn, as far
  // out as the road's middle. A right turn tighter than it turns is taken on the line at its tightest: wider (as far
  // as the road's left edge) or in toward the middle (the 1989 rules, rule 3), its outer front corner swinging out
  // past its line.
  if (tightest > 0 && want < spec.turn - radius)
    return Math.min(0, spec.turn - radius);
  if (tightest < 0 && radius < spec.turn)
    return Math.max(-most, radius - spec.turn);
  return want;
}

/** How far ahead (m) the bus's next stop is: none past or served; a little negative just past it. */
function nextStop(bot: Bot): number | undefined {
  if (bot.stopsBy === 'service') return serviceStop(bot);
  let best: number | undefined;
  for (const stop of bot.route.stops) {
    if (bot.served >= 0 && Math.abs(aheadOn(bot.route, bot.served, stop)) < 1)
      continue;
    if (bot.served >= 0 && aheadOn(bot.route, stop, bot.served) < 30) continue;
    let ahead = aheadOn(bot.route, bot.along, stop);
    if (bot.route.loop && ahead > bot.route.length - 3)
      ahead -= bot.route.length;
    if (ahead < -2) continue;
    if (best === undefined || ahead < best) best = ahead;
  }
  return best;
}

/** How far ahead (m) the stop its service wants is (a little negative just past it); none when it is to go. */
function serviceStop(bot: Bot): number | undefined {
  if (bot.serveAt === undefined) return undefined;
  let ahead = aheadOn(bot.route, bot.along, bot.serveAt);
  if (bot.route.loop && ahead > bot.route.length - 3) ahead -= bot.route.length;
  return ahead < -2 ? undefined : ahead;
}

/**
 * A traffic bot moved by its plan for `seconds`: its speed toward the plan's within its pull and brakes, steered for
 * the aim (pure pursuit) no tighter than its turn, its place on the route found again.
 */
export function stepKinematic(bot: Bot, seconds: number): void {
  const spec = BOT_KINDS[bot.kind];
  const dv = bot.plan.speed - bot.speed;
  bot.speed = Math.max(
    0,
    bot.speed +
      Math.max(-spec.brake * seconds, Math.min(spec.accel * seconds, dv)),
  );
  const dx = bot.plan.aim.x - bot.x;
  const dz = bot.plan.aim.z - bot.z;
  const distance = Math.hypot(dx, dz);
  if (distance > 1e-6 && bot.speed > 0) {
    const alpha = wrap(Math.atan2(-dz, dx) - bot.heading);
    // The aim behind it (round a hairpin through a junction): full lock toward it. Pure pursuit's own turn fades to
    // nothing there, and a bot drove off straight for good (2026-11-14).
    const curvature =
      Math.abs(alpha) > Math.PI / 2
        ? Math.sign(alpha) / spec.turn
        : Math.max(
            -1 / spec.turn,
            Math.min(1 / spec.turn, (2 * Math.sin(alpha)) / distance),
          );
    bot.heading = wrap(bot.heading + bot.speed * curvature * seconds);
  }
  bot.x += Math.cos(bot.heading) * bot.speed * seconds;
  bot.z -= Math.sin(bot.heading) * bot.speed * seconds;
  locate(bot);
}

/** A bot facing against its route where it is looks for the nearest place it faces along within this (m). */
const RELOCATE = 25;

/**
 * Finds the bot's place on its route again from where it is: the nearest, unless it faces against the route there and
 * a place it faces along lies near. Round a hairpin through a junction the way in and the way out lie a metre apart,
 * and a loop out and back along one road passes each place twice, once each way: a lorry swinging wide was put back on
 * the way it had come, facing back down it, turned round for it, and went round and round (2026-11-14).
 */
export function locate(bot: Bot): void {
  const { route } = bot;
  projectOnRoute(route, bot.x, bot.z, bot.along, 10, spot, true);
  const fx = Math.cos(bot.heading);
  const fz = -Math.sin(bot.heading);
  const facing = (i: number) =>
    (route.dx[i] ?? 1) * fx + (route.dz[i] ?? 0) * fz;
  if (facing(indexAt(route, spot.along)) >= 0) {
    bot.along = spot.along;
    return;
  }
  let best = spot.along;
  let nearest: number = RELOCATE;
  for (let i = 0; i < route.along.length; i += 2) {
    if (facing(i) < 0.5) continue;
    const gap = Math.hypot(
      (route.x[i] ?? 0) - bot.x,
      (route.z[i] ?? 0) - bot.z,
    );
    if (gap < nearest) {
      nearest = gap;
      best = route.along[i] ?? best;
    }
  }
  bot.along = best;
}
