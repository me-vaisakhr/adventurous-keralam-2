import { beforeAll, describe, expect, it } from 'vitest';
import {
  BOT_KINDS,
  botMover,
  locate,
  newBot,
  planBot,
  stepKinematic,
  type Bot,
  type BotKind,
} from '../../road/bot.js';
import { newSample, sampleGround } from '../../road/ground.js';
import type { RoadNetwork } from '../../road/network.js';
import { buildRoute, type Leg, type Route } from '../../road/route.js';
import { compileWorld } from '../compile.js';
import { WORLD } from '../world.js';
import { bigMapGround } from './ground.js';
import { toPhysical } from './physical.js';
import type { TrafficModel } from './wire.js';

/**
 * Turning at Puthenkavala junction (2026-11-14: an auto and a Chetak turning into its legs ran over the kerb blocks
 * that edge each road out of the patch): every corner of a turning vehicle's footprint stays inside the kerbs (the
 * carriageway, its shoulders or the junction's patch: zone 2 or 3), moved by the kit or by its real simulation.
 * The fleet's kinds only: a bus or a lorry (a 10 m turn) cannot round the patch's 5.45 m corners inside the kerbs.
 */

const STEP = 0.1;
const sample = newSample();

/** The lowest zone under any corner of the body now. */
function lowestZone(network: RoadNetwork, bot: Bot): number {
  const { length, width } = BOT_KINDS[bot.kind];
  const fx = Math.cos(bot.heading);
  const fz = -Math.sin(bot.heading);
  let lowest = 3;
  for (const [l, w] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const x = bot.x + (fx * l * length) / 2 - (fz * w * width) / 2;
    const z = bot.z + (fz * l * length) / 2 + (fx * w * width) / 2;
    lowest = Math.min(lowest, sampleGround(network, x, z, sample).zone);
  }
  return lowest;
}

/** Every way through node `n`: in on one road, out on another. */
function turnsAt(network: RoadNetwork, n: number): Leg[][] {
  const roads = network.nodes[n]?.roads ?? [];
  const out: Leg[][] = [];
  for (const a of roads)
    for (const b of roads) {
      const into = network.roads[a];
      const from = network.roads[b];
      if (a === b || !into || !from) continue;
      out.push([
        { road: into.id, dir: into.to === n ? 1 : -1 },
        { road: from.id, dir: from.from === n ? 1 : -1 },
      ]);
    }
  return out;
}

const name = (legs: readonly Leg[]) => legs.map((l) => l.road).join('->');

/** The way's pass through node `n`. */
function passAt(route: Route, n: number) {
  const pass = route.junctions.find((p) => p.node === n);
  if (!pass) throw new Error('no junction on the way');
  return pass;
}

/** Kit-moved from 40 m before the patch to 25 m past it: where a corner first left the kerbs ('' none). */
function kitThrough(
  network: RoadNetwork,
  route: Route,
  n: number,
  kind: BotKind,
): string {
  const pass = passAt(route, n);
  const bot = newBot('turner', kind, route, Math.max(0, pass.entry - 40));
  for (let k = 0; k < 1200 && bot.along < pass.exit + 25; k += 1) {
    planBot(network, bot, [botMover(bot)], STEP);
    stepKinematic(bot, STEP);
    if (lowestZone(network, bot) < 2)
      return `${kind} at ${bot.x.toFixed(1)},${bot.z.toFixed(1)}`;
  }
  return '';
}

/** On its simulation from 30 m before the patch (brought up to pace by the kit) to 25 m past it. */
function simulatedThrough(
  network: RoadNetwork,
  route: Route,
  n: number,
  model: TrafficModel,
  kind: BotKind,
): string {
  const pass = passAt(route, n);
  const bot = newBot('turner', kind, route, Math.max(0, pass.entry - 70));
  while (bot.along < pass.entry - 30) {
    planBot(network, bot, [botMover(bot)], STEP);
    stepKinematic(bot, STEP);
  }
  const ground = bigMapGround(network);
  const physical = toPhysical(bot, model, ground);
  const outside = { wetness: 0, lamps: false };
  for (let k = 0; k < 1200 && bot.along < pass.exit + 25; k += 1) {
    const plan = planBot(network, bot, [botMover(bot)], STEP);
    physical.step(plan, bot, ground, STEP, outside, () => 0.5);
    const pose = physical.pose();
    bot.x = pose.x;
    bot.z = pose.z;
    bot.heading = pose.heading;
    bot.speed = Math.max(0, pose.speed);
    locate(bot);
    if (lowestZone(network, bot) < 2)
      return `${model} at ${bot.x.toFixed(1)},${bot.z.toFixed(1)}`;
  }
  return '';
}

const KINDS: readonly BotKind[] = [
  'car',
  'auto',
  'motorbike',
  'bicycle',
  'jeep',
];
const MODELS: readonly [TrafficModel, BotKind][] = [
  ['bicycle', 'bicycle'],
  ['bullet', 'motorbike'],
  ['chetak', 'motorbike'],
  ['auto', 'auto'],
  ['taxi', 'car'],
  ['jeep', 'jeep'],
];

describe('turning at Puthenkavala junction', () => {
  let network: RoadNetwork;
  let ways: Leg[][];
  let n: number;
  beforeAll(() => {
    network = compileWorld(WORLD).network;
    n = network.nodes.findIndex((node) => node.id === 'junction');
    ways = turnsAt(network, n);
  }, 300_000);

  it('keeps every kit-moved vehicle inside the kerbs on every way through', () => {
    const off: string[] = [];
    for (const legs of ways)
      for (const kind of KINDS) {
        const route = buildRoute(network, legs, false, {
          turn: BOT_KINDS[kind].turn,
        });
        const where = kitThrough(network, route, n, kind);
        if (where) off.push(`${name(legs)}: ${where}`);
      }
    expect(off).toEqual([]);
  });

  it('keeps every simulated vehicle inside the kerbs on every way through', () => {
    const off: string[] = [];
    for (const legs of ways)
      for (const [model, kind] of MODELS) {
        const route = buildRoute(network, legs, false, {
          turn: BOT_KINDS[kind].turn,
        });
        const where = simulatedThrough(network, route, n, model, kind);
        if (where) off.push(`${name(legs)}: ${where}`);
      }
    expect(off).toEqual([]);
  }, 600_000);
});

describe('turning at the hill bazaar (sharp turns on the ghat)', () => {
  it('takes a simulated auto through every way, running and lit at night (2026-11-14: one stalled at full lock, unlit)', () => {
    const network = compileWorld(WORLD).network;
    const n = network.nodes.findIndex((node) => node.id === 'hill-bazaar');
    const ground = bigMapGround(network);
    const faults: string[] = [];
    for (const legs of turnsAt(network, n)) {
      const route = buildRoute(network, legs, false, {
        turn: BOT_KINDS.auto.turn,
      });
      const pass = passAt(route, n);
      const bot = newBot('turner', 'auto', route, Math.max(0, pass.entry - 70));
      while (bot.along < pass.entry - 30) {
        planBot(network, bot, [botMover(bot)], STEP);
        stepKinematic(bot, STEP);
      }
      const physical = toPhysical(bot, 'auto', ground);
      let dark = false;
      for (let k = 0; k < 600 && bot.along < pass.exit + 15; k += 1) {
        const plan = planBot(network, bot, [botMover(bot)], STEP);
        physical.step(
          plan,
          bot,
          ground,
          STEP,
          { wetness: 0, lamps: true },
          () => 0.5,
        );
        const pose = physical.pose();
        Object.assign(bot, {
          x: pose.x,
          z: pose.z,
          heading: pose.heading,
          speed: Math.max(0, pose.speed),
        });
        locate(bot);
        if (!physical.look().lamps) dark = true;
      }
      if (dark || bot.along < pass.exit + 15)
        faults.push(`${name(legs)}: ${dark ? 'dark' : 'did not get through'}`);
    }
    expect(faults).toEqual([]);
  }, 300_000);
});
