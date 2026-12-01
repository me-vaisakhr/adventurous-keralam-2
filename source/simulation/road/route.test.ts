import { describe, expect, it } from 'vitest';
import {
  BOT_KINDS,
  botMover,
  newBot,
  planBot,
  stepKinematic,
  type BotKind,
} from './bot.js';
import { newSample, sampleGround } from './ground.js';
import { buildNetwork } from './network.js';
import { buildRoute, nextJunction, stretchAt, type Leg } from './route.js';

/** A T: west road a–j, east road j–b, and a spur j–c to the north; j is a junction (three roads). */
const network = buildNetwork({
  nodes: [
    { id: 'a', x: 0, z: 0, height: 0 },
    { id: 'j', x: 200, z: 0, height: 0 },
    { id: 'b', x: 400, z: 0, height: 0 },
    { id: 'c', x: 200, z: -200, height: 0 },
  ],
  roads: [
    { id: 'w', name: 'West', kind: 'village', from: 'a', to: 'j' },
    { id: 'e', name: 'East', kind: 'village', from: 'j', to: 'b' },
    { id: 'n', name: 'North', kind: 'village', from: 'j', to: 'c' },
  ],
});

describe('nextJunction on an open way (not a loop)', () => {
  const route = buildRoute(
    network,
    [
      { road: 'w', dir: 1 },
      { road: 'e', dir: 1 },
    ],
    false,
  );
  const pass = route.junctions[0];
  if (!pass) throw new Error('no junction on the route');

  it('is the junction ahead, not "inside" it, before it is reached', () => {
    const next = nextJunction(route, pass.entry - 20, 30);
    expect(next?.pass.node).toBe(pass.node);
    expect(next?.ahead).toBeCloseTo(20, 3);
  });

  it('is inside while between its entry and exit', () => {
    expect(nextJunction(route, (pass.entry + pass.exit) / 2, 30)?.ahead).toBe(
      0,
    );
  });

  it('is none once passed (never a junction behind)', () => {
    expect(nextJunction(route, pass.exit + 5, 30)).toBeUndefined();
  });
});

describe('a trip (an open way clear of junctions) that starts or ends at a junction', () => {
  const j = network.nodes.find((n) => n.id === 'j');
  if (!j) throw new Error('no junction');

  it('ends at the edge of the junction, not in it (it parks on the road, not across the patch)', () => {
    const route = buildRoute(network, [{ road: 'w', dir: 1 }], false, {
      clearOfJunctions: true,
    });
    const end = route.x.length - 1;
    const last = Math.hypot(
      (route.x[end] ?? 0) - j.x,
      (route.z[end] ?? 0) - j.z,
    );
    expect(last).toBeGreaterThan(j.radius);
    expect(route.junctions).toHaveLength(0);
  });

  it('starts at the edge of the junction it sets out from', () => {
    const route = buildRoute(network, [{ road: 'e', dir: 1 }], false, {
      clearOfJunctions: true,
    });
    const first = Math.hypot((route.x[0] ?? 0) - j.x, (route.z[0] ?? 0) - j.z);
    expect(first).toBeGreaterThan(j.radius);
    expect(route.along[0]).toBe(0);
  });

  it('keeps the junctions it passes through', () => {
    const route = buildRoute(
      network,
      [
        { road: 'w', dir: 1 },
        { road: 'n', dir: 1 },
      ],
      false,
    );
    expect(route.junctions.map((p) => p.node)).toEqual([
      network.nodes.indexOf(j),
    ]);
  });
});

describe('stretchAt', () => {
  it('cuts a narrow road into stretches of about 200 m with passing places between and at its ends', () => {
    expect(stretchAt(400, 5)).toBe(-1);
    expect(stretchAt(400, 100)).toBe(0);
    expect(stretchAt(400, 200)).toBe(-1);
    expect(stretchAt(400, 300)).toBe(1);
    expect(stretchAt(400, 395)).toBe(-1);
    expect(stretchAt(90, 45)).toBe(0);
  });
});

/**
 * A main road with a village road leaving it askew (54° off its line, as Puthenkavala's market loop leaves the main
 * road): one way in turns 126°, the other 54°.
 */
const askew = buildNetwork({
  nodes: [
    { id: 'a', x: 0, z: 0, height: 0 },
    { id: 'j', x: 200, z: 0, height: 0 },
    { id: 'b', x: 400, z: 0, height: 0 },
    { id: 'c', x: 83, z: 162, height: 0 },
  ],
  roads: [
    { id: 'w', name: 'West', kind: 'main', from: 'a', to: 'j' },
    { id: 'e', name: 'East', kind: 'main', from: 'j', to: 'b' },
    { id: 'n', name: 'Loop', kind: 'village', from: 'j', to: 'c' },
  ],
});

describe('turning at a T (2026-11-14: turning vehicles ran over the kerbs at the patch’s corners)', () => {
  const ground = newSample();
  const ways: Leg[][] = [
    [
      { road: 'w', dir: 1 },
      { road: 'n', dir: 1 },
    ],
    [
      { road: 'e', dir: -1 },
      { road: 'n', dir: 1 },
    ],
    [
      { road: 'n', dir: -1 },
      { road: 'w', dir: -1 },
    ],
    [
      { road: 'n', dir: -1 },
      { road: 'e', dir: 1 },
    ],
    [
      { road: 'w', dir: 1 },
      { road: 'e', dir: 1 },
    ],
  ];
  const kinds: readonly BotKind[] = [
    'car',
    'auto',
    'motorbike',
    'bicycle',
    'jeep',
  ];
  const cases = [
    ...ways.map((legs) => ['a village T', network, legs] as const),
    ...ways.map(
      (legs) => ['a main road, a village road askew', askew, legs] as const,
    ),
  ].map(([where, net, legs]) => ({
    name: `${where}: ${legs.map((l) => `${l.road}${l.dir > 0 ? '+' : '-'}`).join(' then ')}`,
    net,
    legs,
  }));

  it.each(cases)(
    'keeps every corner of a kit-moved body inside the kerbs: $name',
    ({ net, legs }) => {
      const j = net.nodes.findIndex((n) => n.id === 'j');
      const off: string[] = [];
      for (const kind of kinds) {
        const { length, width, turn } = BOT_KINDS[kind];
        const route = buildRoute(net, legs, false, { turn });
        const pass = route.junctions.find((p) => p.node === j);
        if (!pass) throw new Error('no junction on the way');
        const bot = newBot('turner', kind, route, pass.entry - 40);
        for (let k = 0; k < 1200 && bot.along < pass.exit + 25; k += 1) {
          planBot(net, bot, [botMover(bot)], 0.1);
          stepKinematic(bot, 0.1);
          const fx = Math.cos(bot.heading);
          const fz = -Math.sin(bot.heading);
          const outside = [-1, 1].some((l) =>
            [-1, 1].some(
              (w) =>
                sampleGround(
                  net,
                  bot.x + (fx * l * length) / 2 - (fz * w * width) / 2,
                  bot.z + (fz * l * length) / 2 + (fx * w * width) / 2,
                  ground,
                ).zone < 2,
            ),
          );
          if (outside) {
            off.push(`${kind} at ${bot.x.toFixed(1)},${bot.z.toFixed(1)}`);
            break;
          }
        }
      }
      expect(off).toEqual([]);
    },
  );
});
