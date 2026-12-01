import { describe, expect, it } from 'vitest';
import { botMover, newBot, planBot, stepKinematic, type Bot } from './bot.js';
import { buildNetwork } from './network.js';
import { buildRoute } from './route.js';

/** One straight 600 m road with a bus stop on the left halfway. */
const network = buildNetwork({
  nodes: [
    { id: 'a', x: 0, z: 0, height: 0 },
    { id: 'b', x: 600, z: 0, height: 0 },
  ],
  roads: [
    {
      id: 'r',
      name: 'Main',
      kind: 'village',
      from: 'a',
      to: 'b',
      features: [{ kind: 'bus-stop', s: 300, side: 'left' }],
    },
  ],
});
const DT = 1 / 30;

function drive(
  bot: Bot,
  seconds: number,
  each: (bot: Bot) => void = () => undefined,
): void {
  for (let t = 0; t < seconds; t += DT) {
    planBot(network, bot, [botMover(bot)], DT);
    stepKinematic(bot, DT);
    each(bot);
  }
}

describe('a bus whose stops its service decides (stopsBy: service)', () => {
  const route = buildRoute(network, [{ road: 'r', dir: 1 }], false);
  const stop = route.stops[0];
  if (stop === undefined) throw new Error('no bus stop on the route');

  it('passes the stop when its service wants none', () => {
    const bus = {
      ...newBot('bus', 'bus', route, 200),
      stopsBy: 'service' as const,
    };
    let slowest = Infinity;
    drive(bus, 40, (b) => {
      if (Math.abs(b.along - stop) < 5) slowest = Math.min(slowest, b.speed);
    });
    expect(bus.along).toBeGreaterThan(stop + 20);
    expect(slowest).toBeGreaterThan(2);
  });

  it('stops where its service says, stands past the kit dwell, and goes once told', () => {
    const bus: Bot = {
      ...newBot('bus', 'bus', route, 200),
      stopsBy: 'service',
      serveAt: stop,
    };
    drive(bus, 60);
    expect(Math.abs(bus.along - stop)).toBeLessThan(1);
    expect(bus.speed).toBeLessThan(0.05);
    expect(bus.plan.waiting).toBe('at the bus stop');
    bus.serveAt = undefined;
    drive(bus, 20);
    expect(bus.along).toBeGreaterThan(stop + 20);
  });
});
