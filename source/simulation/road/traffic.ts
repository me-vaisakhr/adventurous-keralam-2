import type { Obstacle } from '../vehicle/obstacles.js';
import {
  BOT_KINDS,
  botMover,
  locate,
  newBot,
  planBot,
  stepKinematic,
  type Bot,
  type BotKind,
  type Mover,
} from './bot.js';
import type { RoadNetwork } from './network.js';
import { buildRoute, type Leg } from './route.js';
import {
  COW,
  newCow,
  newWalker,
  stepCow,
  stepWalker,
  type Cow,
  type Walker,
  type WalkerPath,
} from './walkers.js';

/**
 * Everyone on a network's roads together: the traffic bots, the walkers, the cow, and a guest (the player's vehicle,
 * which the bots mind like any other, and whose autopilot plans with the same rules). One `stepTraffic` a frame. Also
 * the bots, walkers and cow as obstacles for the guest's physics, the same objects moved each frame.
 */

export interface BotSetup {
  id: string;
  kind: BotKind;
  legs: readonly Leg[];
  loop: boolean;
  /** Where on its route it starts (m along). */
  along: number;
}

export interface TrafficSetup {
  bots: readonly BotSetup[];
  walkers: readonly { id: string; path: WalkerPath }[];
  cows: readonly {
    id: string;
    verges: readonly [{ x: number; z: number }, { x: number; z: number }];
    road: { x: number; z: number };
    seed: number;
  }[];
  /** The guest's way round, for its autopilot. */
  guest?: Omit<BotSetup, 'id'>;
}

/** The guest as it is this frame (the player's vehicle). */
export interface GuestState {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

export interface Traffic {
  network: RoadNetwork;
  bots: Bot[];
  /** The guest's bot: its route and its plan for the autopilot; its place is the guest's. */
  guest: Bot | undefined;
  walkers: Walker[];
  cows: Cow[];
  movers: Mover[];
  /**
   * Others the bots mind, set and moved by the caller: vehicles parked beside the road (minded as they mind each
   * other), players on foot (as walkers).
   */
  standing: Mover[];
  /** What the guest's physics hits (moved in place each frame). */
  obstacles: Obstacle[];
  /** Bots that sounded the horn this frame, and any the guest knocked. */
  horns: string[];
  knocks: string[];
  time: number;
}

export const GUEST_ID = 'guest';
/** A bot knocked by the guest stands this long (s). */
const KNOCK_HOLD = 15;

/** Circles along a body's length (its middle line), radius half its width: at most four. */
const circlesFor = (length: number, width: number) =>
  Math.min(4, Math.max(1, Math.ceil(length / width)));

export function newTraffic(network: RoadNetwork, setup: TrafficSetup): Traffic {
  const bots = setup.bots.map((b) =>
    newBot(
      b.id,
      b.kind,
      buildRoute(network, b.legs, b.loop, { turn: BOT_KINDS[b.kind].turn }),
      b.along,
    ),
  );
  const guest = setup.guest
    ? newBot(
        GUEST_ID,
        setup.guest.kind,
        buildRoute(network, setup.guest.legs, setup.guest.loop, {
          turn: BOT_KINDS[setup.guest.kind].turn,
        }),
        setup.guest.along,
      )
    : undefined;
  const walkers = setup.walkers.map((w) => newWalker(w.id, w.path));
  const cows = setup.cows.map((c) => newCow(c.id, c.verges, c.road, c.seed));
  const obstacles: Obstacle[] = [];
  for (const bot of bots) {
    const spec = BOT_KINDS[bot.kind];
    for (let k = 0; k < circlesFor(spec.length, spec.width); k += 1)
      obstacles.push({
        kind: 'vehicle',
        x: bot.x,
        z: bot.z,
        radius: spec.width / 2,
      });
  }
  for (const walker of walkers)
    obstacles.push({ kind: 'person', x: walker.x, z: walker.z, radius: 0.3 });
  for (const cow of cows)
    for (let k = 0; k < 2; k += 1)
      obstacles.push({
        kind: 'person',
        x: cow.x,
        z: cow.z,
        radius: COW.width / 2,
      });
  const traffic: Traffic = {
    network,
    bots,
    guest,
    walkers,
    cows,
    movers: [],
    standing: [],
    obstacles,
    horns: [],
    knocks: [],
    time: 0,
  };
  placeObstacles(traffic);
  return traffic;
}

/** Moves the obstacles onto the bots', walkers' and cow's places now. */
function placeObstacles(traffic: Traffic): void {
  let k = 0;
  const along = (
    x: number,
    z: number,
    heading: number,
    length: number,
    width: number,
  ) => {
    const n = circlesFor(length, width);
    const span = Math.max(0, length - width);
    for (let c = 0; c < n; c += 1) {
      const o = traffic.obstacles[k++];
      if (!o) return;
      const t = n === 1 ? 0 : -span / 2 + (span * c) / (n - 1);
      o.x = x + Math.cos(heading) * t;
      o.z = z - Math.sin(heading) * t;
    }
  };
  for (const bot of traffic.bots) {
    const spec = BOT_KINDS[bot.kind];
    along(bot.x, bot.z, bot.heading, spec.length, spec.width);
  }
  for (const walker of traffic.walkers) {
    const o = traffic.obstacles[k++];
    if (o) {
      o.x = walker.x;
      o.z = walker.z;
    }
  }
  for (const cow of traffic.cows) {
    for (const t of [-COW.length / 4, COW.length / 4]) {
      const o = traffic.obstacles[k++];
      if (!o) continue;
      o.x = cow.x + Math.cos(cow.heading) * t;
      o.z = cow.z - Math.sin(cow.heading) * t;
    }
  }
}

const moverOf = (
  id: string,
  what: Mover['what'],
  length: number,
  width: number,
  slow: boolean,
): Mover => ({
  id,
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  length,
  width,
  what,
  slow,
});

/** The movers list for this frame (the same objects every frame). */
function gatherMovers(
  traffic: Traffic,
  guest: GuestState | undefined,
): Mover[] {
  const { movers } = traffic;
  const want =
    traffic.bots.length +
    traffic.walkers.length +
    traffic.cows.length +
    traffic.standing.length +
    1;
  if (movers.length !== want) {
    movers.length = 0;
    for (const bot of traffic.bots) movers.push(botMover(bot));
    for (const walker of traffic.walkers)
      movers.push(moverOf(walker.id, 'walker', 0.5, 0.5, true));
    for (const cow of traffic.cows)
      movers.push(moverOf(cow.id, 'cow', COW.length, COW.width, true));
    movers.push(...traffic.standing);
    const kind = traffic.guest?.kind ?? 'jeep';
    movers.push(
      moverOf(
        GUEST_ID,
        'vehicle',
        BOT_KINDS[kind].length,
        BOT_KINDS[kind].width,
        false,
      ),
    );
  }
  let k = 0;
  for (const bot of traffic.bots) botMover(bot, movers[k++]);
  const set = (
    mover: Mover | undefined,
    x: number,
    z: number,
    heading: number,
    speed: number,
  ) => {
    if (!mover) return;
    mover.x = x;
    mover.z = z;
    mover.heading = heading;
    mover.speed = speed;
  };
  for (const walker of traffic.walkers)
    set(movers[k++], walker.x, walker.z, walker.heading, walker.speed);
  for (const cow of traffic.cows)
    set(movers[k++], cow.x, cow.z, cow.heading, cow.speed);
  k += traffic.standing.length;
  const last = movers[k];
  if (last) {
    // Far away when there is no guest: nobody minds it.
    if (guest) set(last, guest.x, guest.z, guest.heading, guest.speed);
    else set(last, 1e6, 1e6, 0, 0);
  }
  return movers;
}

/**
 * One frame of `seconds` for everyone; `guest` is the player's vehicle as it is now (none: no guest on the road). Bots
 * in `driven` are planned as the rest but not moved: the caller moves them after (their own vehicle simulations).
 */
export function stepTraffic(
  traffic: Traffic,
  seconds: number,
  guest?: GuestState,
  driven?: ReadonlySet<Bot>,
): void {
  traffic.time += seconds;
  traffic.horns.length = 0;
  traffic.knocks.length = 0;
  const movers = gatherMovers(traffic, guest);
  // The guest's own autopilot plan (it sees the bots; it does not count itself).
  if (traffic.guest && guest) {
    const g = traffic.guest;
    g.x = guest.x;
    g.z = guest.z;
    g.heading = guest.heading;
    g.speed = Math.max(0, guest.speed);
    locate(g);
    // Its own mover has its id, so the plan skips it.
    const plan = planBot(traffic.network, g, movers, seconds);
    if (plan.horn) traffic.horns.push(GUEST_ID);
  }
  for (const bot of traffic.bots) {
    const plan = planBot(traffic.network, bot, movers, seconds);
    if (plan.horn) traffic.horns.push(bot.id);
  }
  for (const bot of traffic.bots)
    if (!driven?.has(bot)) stepKinematic(bot, seconds);
  for (const walker of traffic.walkers) stepWalker(walker, movers, seconds);
  for (const cow of traffic.cows) stepCow(cow, seconds);
  if (guest) knock(traffic, guest);
  placeObstacles(traffic);
}

/** A bot the guest drives into (at more than a walk) stops where it is and stands a while. */
function knock(traffic: Traffic, guest: GuestState): void {
  if (Math.abs(guest.speed) < 0.5) return;
  const kind = BOT_KINDS[traffic.guest?.kind ?? 'jeep'];
  for (const bot of traffic.bots) {
    const spec = BOT_KINDS[bot.kind];
    const dx = guest.x - bot.x;
    const dz = guest.z - bot.z;
    // In the bot's own frame: along and across its body.
    const along = dx * Math.cos(bot.heading) - dz * Math.sin(bot.heading);
    const across = dx * Math.sin(bot.heading) + dz * Math.cos(bot.heading);
    const reach = kind.length / 2;
    if (
      Math.abs(along) < spec.length / 2 + reach &&
      Math.abs(across) < spec.width / 2 + kind.width / 2
    ) {
      if (bot.hold === 0) traffic.knocks.push(bot.id);
      bot.hold = KNOCK_HOLD;
      bot.speed = 0;
    }
  }
}
