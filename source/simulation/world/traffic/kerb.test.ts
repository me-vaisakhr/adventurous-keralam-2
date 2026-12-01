import { describe, expect, it } from 'vitest';
import {
  BOT_KINDS,
  newBot,
  planBot,
  stepKinematic,
  type Bot,
} from '../../road/bot.js';
import { buildNetwork } from '../../road/network.js';
import { projectOnRoute, routePoint } from '../../road/route.js';
import {
  YARD_PACE,
  laneOffset,
  stepYard,
  tripRoute,
  vergeOffset,
  yardPath,
  yardPose,
  type Pose,
  type YardMove,
} from './kerb.js';

const STEP = 0.1;

/** A main road east 300 m from a to b, then a village road on north 200 m to c. */
const network = buildNetwork({
  nodes: [
    { id: 'a', x: 0, z: 0, height: 0 },
    { id: 'b', x: 300, z: 0, height: 0 },
    { id: 'c', x: 300, z: -200, height: 0 },
  ],
  roads: [
    { id: 'east', name: 'East', kind: 'main', from: 'a', to: 'b' },
    { id: 'north', name: 'North', kind: 'village', from: 'b', to: 'c' },
  ],
});
const NORTH = [{ road: 'north', dir: 1 }] as const;

/** Its place on the route and how far right of the line. */
const onRoute = (bot: Bot) =>
  projectOnRoute(bot.route, bot.x, bot.z, bot.along, 20, {
    along: 0,
    lateral: 0,
    gap: 0,
  });

/** Kit steps of one bot alone, `seconds` long (or until `until`): its places after each. */
function drive(bot: Bot, seconds: number, until?: (bot: Bot) => boolean) {
  const out: { x: number; z: number; speed: number; along: number }[] = [];
  for (let k = 0; k < seconds / STEP; k += 1) {
    planBot(network, bot, [], STEP);
    stepKinematic(bot, STEP);
    out.push({ x: bot.x, z: bot.z, speed: bot.speed, along: bot.along });
    if (until?.(bot)) break;
  }
  return out;
}

/** Every step's move within what its speed allows. */
function expectSmooth(
  path: readonly { x: number; z: number; speed: number }[],
  from: { x: number; z: number; speed: number },
) {
  let last = from;
  for (const p of path) {
    const d = Math.hypot(p.x - last.x, p.z - last.z);
    expect(d).toBeLessThanOrEqual(Math.max(p.speed, last.speed) * STEP + 0.05);
    last = p;
  }
}

/** The bot set where the trip starts: at its place when it pulls straight out, at its lane after a yard move. */
function setOut(parked: Pose) {
  const trip = tripRoute(network, 'car', NORTH, parked);
  const bot = newBot('car', 'car', trip.route, trip.start.along);
  const from = trip.start.yard
    ? yardPose(trip.start.yard, trip.start.yard.length)
    : parked;
  Object.assign(bot, { x: from.x, z: from.z, heading: from.heading });
  bot.lateral = trip.start.lateral;
  return { trip, bot };
}

describe('pulling out', () => {
  it('pulls out from the verge into its lane, on the road it is parked by, never backwards', () => {
    // Parked on the left verge of the east road 150 m along, facing east: the trip north starts back along it.
    const east = tripRoute(network, 'car', [{ road: 'east', dir: 1 }], {
      x: 0,
      z: 0,
      heading: 0,
    }).route;
    const side = vergeOffset(network, east, 150, 'car');
    const p = routePoint(east, 150, -side);
    const parked = { x: p.x, z: p.z, heading: 0 };
    const { trip, bot } = setOut(parked);
    expect(trip.start.yard).toBeUndefined();
    expect(trip.route.length).toBeGreaterThan(300);
    const start = { ...parked, speed: 0 };
    const path = drive(bot, 10);
    expectSmooth(path, start);
    for (let k = 1; k < path.length; k += 1)
      expect(path[k]?.along ?? 0).toBeGreaterThanOrEqual(
        (path[k - 1]?.along ?? 0) - 1e-6,
      );
    const lane = laneOffset(network, trip.route, bot.along, 'car');
    expect(Math.abs(onRoute(bot).lateral - lane)).toBeLessThan(0.3);
  });

  it('crosses from the far verge to its lane in a yard move, not along the verge (2026-11-14: a Chetak stood for hours)', () => {
    // Parked on the right-hand verge of the east road, facing east: across the oncoming lane from its own.
    const east = tripRoute(network, 'motorbike', [{ road: 'east', dir: 1 }], {
      x: 0,
      z: 0,
      heading: 0,
    }).route;
    const side = vergeOffset(network, east, 150, 'motorbike');
    const p = routePoint(east, 150, side);
    const trip = tripRoute(network, 'motorbike', [{ road: 'east', dir: 1 }], {
      x: p.x,
      z: p.z,
      heading: 0,
    });
    expect(trip.start.yard).toBeDefined();
    expect(trip.start.lateral).toBeCloseTo(
      laneOffset(network, trip.route, trip.start.along, 'motorbike'),
      3,
    );
  });

  it('backs or drives out of a porch off the road in a slow yard move that ends in its lane', () => {
    // 12 m left of the east road at 100 m, nose in (facing away from the road).
    const parked = { x: 100, z: -12, heading: Math.PI / 2 };
    const { trip, bot } = setOut(parked);
    const yard = trip.start.yard;
    if (!yard) throw new Error('no yard move');
    const move: YardMove = { path: yard, at: 0, speed: 0 };
    const path: { x: number; z: number; speed: number; heading: number }[] = [];
    for (let k = 0; k < 600 && !stepYard(move, STEP); k += 1) {
      expect(move.speed).toBeLessThanOrEqual(YARD_PACE);
      path.push({ ...yardPose(yard, move.at), speed: move.speed });
    }
    path.push({ ...yardPose(yard, yard.length), speed: 0 });
    expectSmooth(path, { ...parked, speed: 0 });
    let heading = parked.heading;
    for (const p of path) {
      const turned = Math.atan2(
        Math.sin(p.heading - heading),
        Math.cos(p.heading - heading),
      );
      expect(Math.abs(turned)).toBeLessThan(0.2);
      heading = p.heading;
    }
    // It ends in its lane, facing the road's way, where the kit takes it on.
    const end = path[path.length - 1];
    expect(Math.hypot((end?.x ?? 0) - bot.x, (end?.z ?? 0) - bot.z)).toBe(0);
    const lane = laneOffset(network, trip.route, bot.along, 'car');
    expect(Math.abs(onRoute(bot).lateral - lane)).toBeLessThan(0.05);
    expect(Math.cos(bot.heading)).toBeGreaterThan(0.99);
    const handed = { x: bot.x, z: bot.z, speed: 0 };
    expectSmooth(drive(bot, 10), handed);
  });
});

describe('pulling in', () => {
  it('stops on the chosen verge place within 1 m, easing onto the verge', () => {
    const { route } = tripRoute(network, 'car', [{ road: 'east', dir: 1 }], {
      x: 0,
      z: 0,
      heading: 0,
    });
    const bot = newBot('car', 'car', route, 20);
    const side = vergeOffset(network, route, 200, 'car');
    bot.park = { along: 200, lateral: -side };
    const start = { x: bot.x, z: bot.z, speed: 0 };
    const path = drive(bot, 120, (b) => b.speed < 0.3 && b.along > 190);
    expectSmooth(path, start);
    const place = routePoint(route, 200, -side);
    expect(Math.hypot(bot.x - place.x, bot.z - place.z)).toBeLessThan(1);
    // It went at a fair pace on the way before slowing for its place.
    expect(Math.max(...path.map((p) => p.speed))).toBeGreaterThan(8);
  });

  it('stops in its lane by a home spot off the road and backs or drives in along a smooth path', () => {
    // Home: a porch 10 m left of the north road, 120 m up it, nose in.
    const spot = { x: 290 - BOT_KINDS.car.width, z: -120, heading: Math.PI };
    const trip = tripRoute(
      network,
      'car',
      [{ road: 'east', dir: 1 }],
      { x: 20, z: -3, heading: 0 },
      spot,
    );
    const end = trip.end;
    if (!end) throw new Error('no end');
    expect(end.along).toBeGreaterThan(300);
    const bot = newBot('car', 'car', trip.route, trip.start.along);
    bot.park = end;
    drive(bot, 200, (b) => b.speed < 0.3 && b.along > end.along - 1);
    expect(Math.abs(bot.along - end.along)).toBeLessThan(1);
    const yard = yardPath(bot, spot, BOT_KINDS.car.turn);
    const there = yardPose(yard, yard.length);
    expect(there.x).toBeCloseTo(spot.x, 6);
    expect(there.z).toBeCloseTo(spot.z, 6);
    expect(Math.cos(there.heading - spot.heading)).toBeCloseTo(1, 6);
    const begin = yardPose(yard, 0);
    expect(Math.hypot(begin.x - bot.x, begin.z - bot.z)).toBeLessThan(1e-6);
  });
});

describe('yard moves within the turning circle (live check 2026-11-15)', () => {
  /** A taxi pulling in beside, a U-turn from the far verge into its lane, a porch side on, a spot just behind. */
  const CASES: readonly { name: string; from: Pose; to: Pose }[] = [
    {
      name: 'into a verge place beside',
      from: { x: 0, z: 0, heading: 0 },
      to: { x: 0, z: -3, heading: 0 },
    },
    {
      name: 'out of the far verge, facing back, into its lane',
      from: { x: 0, z: 4.5, heading: Math.PI },
      to: { x: 6, z: 1.8, heading: 0 },
    },
    {
      name: 'into a porch side on',
      from: { x: 0, z: 0, heading: 0 },
      to: { x: 4, z: -8, heading: Math.PI / 2 },
    },
    {
      name: 'into a place just behind',
      from: { x: 0, z: 0, heading: 0 },
      to: { x: -4, z: -2.5, heading: 0.3 },
    },
  ];
  const KINDS = ['car', 'auto', 'motorbike'] as const;
  const wrapped = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

  for (const kind of KINDS)
    for (const { name, from, to } of CASES)
      it(`${kind}: ${name}, its heading continuous and never turning tighter than it can`, () => {
        const turn = BOT_KINDS[kind].turn;
        const yard = yardPath(from, to, turn);
        const start = yardPose(yard, 0);
        const end = yardPose(yard, yard.length);
        expect(Math.hypot(start.x - from.x, start.z - from.z)).toBeLessThan(
          1e-6,
        );
        expect(Math.hypot(end.x - to.x, end.z - to.z)).toBeLessThan(1e-3);
        expect(Math.abs(wrapped(start.heading - from.heading))).toBeLessThan(
          1e-6,
        );
        expect(Math.abs(wrapped(end.heading - to.heading))).toBeLessThan(1e-3);
        const d = 0.05;
        let last = start;
        let lastAt = 0;
        for (let at = d; at <= yard.length + d; at += d) {
          const now = Math.min(at, yard.length);
          const p = yardPose(yard, now);
          const moved = Math.hypot(p.x - last.x, p.z - last.z);
          const turned = Math.abs(wrapped(p.heading - last.heading));
          // Heading change per metre driven at most 1/turn.
          expect(turned, `${at.toFixed(2)} m`).toBeLessThanOrEqual(
            (now - lastAt) / turn + 1e-6,
          );
          // It moves along its own axis, forward or back: never sideways nor facing round the wrong way (but for a
          // step that stops and changes gear in it).
          const cusp = yard.stops.some((s) => s > lastAt && s < now);
          lastAt = now;
          if (moved > 1e-3 && !cusp) {
            const along =
              ((p.x - last.x) * Math.cos(last.heading) -
                (p.z - last.z) * Math.sin(last.heading)) /
              moved;
            expect(Math.abs(along), `${at.toFixed(2)} m`).toBeGreaterThan(
              0.99,
            );
          }
          last = p;
        }
        // Stepped as the server does it, never more than its yaw rate in a step (2026-11-15: 40–80° in 0.25 s).
        const move: YardMove = { path: yard, at: 0, speed: 0 };
        let heading = from.heading;
        for (let k = 0; k < 4000 && !stepYard(move, STEP); k += 1) {
          const p = yardPose(yard, move.at);
          expect(Math.abs(wrapped(p.heading - heading))).toBeLessThanOrEqual(
            (YARD_PACE * STEP) / turn + 1e-3,
          );
          heading = p.heading;
        }
      });
});
