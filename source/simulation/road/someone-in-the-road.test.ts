import { describe, expect, it } from 'vitest';
import {
  BOT_KINDS,
  botMover,
  newBot,
  planBot,
  stepKinematic,
  type Bot,
  type BotKind,
  type Mover,
} from './bot.js';
import type { RoadKind } from './kinds.js';
import { buildNetwork } from './network.js';
import { buildRoute, routePoint } from './route.js';

/**
 * Someone standing in the road (2026-11-14: a bus waited over 30 s for the player standing at Puthenkavala junction,
 * an auto too; they moved only when the player stepped off). A driver sounds the horn, waits a little, then, with room
 * and nobody coming, eases round on the far side at a walk, a metre or more clear; with no room, it waits.
 */

const STEP = 0.1;

function road(kind: RoadKind) {
  const network = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'b', x: 300, z: 0, height: 0 },
    ],
    roads: [{ id: 'r', name: 'Road', kind, from: 'a', to: 'b' }],
  });
  const route = buildRoute(network, [{ road: 'r', dir: 1 }], false);
  return { network, route };
}

/** A person standing still in the car's lane, 60 m on. */
function standing(bot: Bot, along: number): Mover {
  const p = routePoint(bot.route, along, bot.lateral);
  return {
    id: 'player:p',
    x: p.x,
    z: p.z,
    heading: Math.PI / 2,
    speed: 0,
    length: 0.5,
    width: 0.5,
    what: 'walker',
    slow: true,
  };
}

/** How far (m) the body's edge is from the person (a 0.25 m circle). */
function clearance(bot: Bot, person: Mover): number {
  const { length, width } = BOT_KINDS[bot.kind];
  const dx = person.x - bot.x;
  const dz = person.z - bot.z;
  const along = dx * Math.cos(bot.heading) - dz * Math.sin(bot.heading);
  const across = dx * Math.sin(bot.heading) + dz * Math.cos(bot.heading);
  return (
    Math.hypot(
      Math.max(0, Math.abs(along) - length / 2),
      Math.max(0, Math.abs(across) - width / 2),
    ) - 0.25
  );
}

/** A car (or `vehicle`) driving up to someone standing in its lane, for `seconds`; with `coming`, a car coming the other way. */
function meet(
  kind: RoadKind,
  seconds: number,
  coming = false,
  vehicle: BotKind = 'car',
) {
  const { network, route } = road(kind);
  const bot = newBot('car', vehicle, route, 20);
  // Settle on its line first, so the person stands in it.
  for (let k = 0; k < 20; k += 1) planBot(network, bot, [botMover(bot)], STEP);
  const person = standing(bot, 80);
  // From the far end at 8 m/s in the other lane (it passes the person about 21 s on).
  const other: Mover = {
    id: 'other',
    x: 250,
    z: 1.375,
    heading: Math.PI,
    speed: 8,
    length: BOT_KINDS.car.length,
    width: BOT_KINDS.car.width,
    what: 'vehicle',
    slow: false,
  };
  const movers = coming
    ? [botMover(bot), person, other]
    : [botMover(bot), person];
  let startedAt = -1;
  let otherByAt = -1;
  let stoppedAt = -1;
  let passedAt = -1;
  let hornAt = -1;
  let closest = Number.POSITIVE_INFINITY;
  let waitingAtEnd = '';
  for (let k = 0; k * STEP < seconds; k += 1) {
    const plan = planBot(network, bot, movers, STEP);
    stepKinematic(bot, STEP);
    const t = k * STEP;
    other.x -= other.speed * STEP;
    if (otherByAt < 0 && other.x < person.x) otherByAt = t;
    if (startedAt < 0 && bot.passing === person.id) startedAt = t;
    if (stoppedAt < 0 && bot.speed < 0.05 && t > 1) stoppedAt = t;
    if (plan.horn && hornAt < 0) hornAt = t;
    closest = Math.min(closest, clearance(bot, person));
    if (passedAt < 0 && bot.along > 80 + BOT_KINDS[vehicle].length)
      passedAt = t;
    waitingAtEnd = plan.waiting;
  }
  return {
    stoppedAt,
    passedAt,
    hornAt,
    closest,
    waitingAtEnd,
    startedAt,
    otherByAt,
  };
}

describe('someone standing in the road', () => {
  it('on a main road: the car stops, sounds the horn, then eases round a metre clear within 15 s', () => {
    const run = meet('main', 60);
    expect(run.stoppedAt).toBeGreaterThan(0);
    expect(run.hornAt).toBeGreaterThan(run.stoppedAt);
    expect(run.passedAt).toBeGreaterThan(run.hornAt);
    expect(run.passedAt - run.stoppedAt).toBeLessThan(15);
    expect(run.closest).toBeGreaterThanOrEqual(1);
  });

  it('waits for one coming the other way to go by before easing round', () => {
    const run = meet('main', 60, true);
    expect(run.otherByAt).toBeGreaterThan(run.stoppedAt + 5);
    expect(run.startedAt).toBeGreaterThan(run.otherByAt);
    expect(run.passedAt).toBeGreaterThan(run.startedAt);
    expect(run.closest).toBeGreaterThanOrEqual(1);
  });

  it('on a road too narrow to pass a metre clear: the car waits for them, waiting for a reason', () => {
    const run = meet('laterite', 60);
    expect(run.stoppedAt).toBeGreaterThan(0);
    expect(run.passedAt).toBe(-1);
    expect(run.closest).toBeGreaterThanOrEqual(1);
    expect(run.waitingAtEnd).toBe('someone ahead');
  });

  it('a bus stops far enough short to get out round them (it turns wide), and eases round a metre clear', () => {
    // 2026-11-15: a bus crept up and stood by the player, its body not yet out on its line, sent as driving.
    const run = meet('main', 60, false, 'bus');
    expect(run.stoppedAt).toBeGreaterThan(0);
    expect(run.passedAt).toBeGreaterThan(run.stoppedAt);
    expect(run.passedAt - run.stoppedAt).toBeLessThan(30);
    expect(run.closest).toBeGreaterThanOrEqual(1);
  });

  it('a bus on a road too narrow to get round them waits for them, waiting for a reason', () => {
    const run = meet('village', 60, false, 'bus');
    expect(run.passedAt).toBe(-1);
    expect(run.closest).toBeGreaterThanOrEqual(1);
    expect(run.waitingAtEnd).toBe('someone ahead');
  });
});
