import { describe, expect, it } from 'vitest';
import { BOT_KINDS, type Bot } from './bot.js';
import { DEMO_NETWORK, DEMO_TRAFFIC } from './demo-network.js';
import { sampleGround } from './ground.js';
import { buildNetwork } from './network.js';
import { projectOnRoute, type RouteSpot } from './route.js';
import { GUEST_ID, newTraffic, stepTraffic, type Traffic } from './traffic.js';
import { cowOnRoad } from './walkers.js';

const network = buildNetwork(DEMO_NETWORK);
const DT = 1 / 30;

/** Every bot's corners (an oriented box), for overlap checks. */
const corners = (bot: Bot) => {
  const { length, width } = BOT_KINDS[bot.kind];
  const ax = Math.cos(bot.heading);
  const az = -Math.sin(bot.heading);
  return [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].map(([a = 0, c = 0]) => ({
    x: bot.x + (ax * a * length) / 2 - (az * c * width) / 2,
    z: bot.z + (az * a * length) / 2 + (ax * c * width) / 2,
  }));
};

/** Two convex quads overlap (separating axes). */
function overlap(
  a: { x: number; z: number }[],
  b: { x: number; z: number }[],
): boolean {
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i] ?? { x: 0, z: 0 };
      const q = poly[(i + 1) % poly.length] ?? p;
      const nx = q.z - p.z;
      const nz = p.x - q.x;
      const project = (points: { x: number; z: number }[]) =>
        points.map((r) => r.x * nx + r.z * nz);
      const pa = project(a);
      const pb = project(b);
      if (
        Math.max(...pa) < Math.min(...pb) ||
        Math.max(...pb) < Math.min(...pa)
      )
        return false;
    }
  return true;
}

interface Record {
  rightOfMiddle: string[];
  busDwell: number;
  cowWaits: number;
  cowHits: string[];
  junctionClash: string[];
  bridgeClash: string[];
  overlaps: string[];
  horns: number;
  waits: Set<string>;
}

function run(traffic: Traffic, seconds: number): Record {
  const record: Record = {
    rightOfMiddle: [],
    busDwell: 0,
    cowWaits: 0,
    cowHits: [],
    junctionClash: [],
    bridgeClash: [],
    overlaps: [],
    horns: 0,
    waits: new Set(),
  };
  const spot: RouteSpot = { along: 0, lateral: 0, gap: 0 };
  let dwell = 0;
  for (let f = 0; f * DT < seconds; f += 1) {
    stepTraffic(traffic, DT);
    const t = (f * DT).toFixed(1);
    record.horns += traffic.horns.length;
    for (const bot of traffic.bots) {
      if (bot.plan.waiting) record.waits.add(`${bot.id}: ${bot.plan.waiting}`);
      // Its real place across its way, away from junctions (where turning cuts the corner).
      projectOnRoute(bot.route, bot.x, bot.z, bot.along, 5, spot);
      const nearJunction = network.nodes.some(
        (node) =>
          node.junction &&
          Math.hypot(bot.x - node.x, bot.z - node.z) < node.radius + 12,
      );
      if (!bot.passing && !nearJunction && spot.lateral > 0.3)
        record.rightOfMiddle.push(`${t}s ${bot.id} ${spot.lateral.toFixed(2)}`);
    }
    const bus = traffic.bots.find((b) => b.id === 'bus');
    dwell =
      bus?.plan.waiting === 'at the bus stop' && (bus.speed ?? 1) < 0.05
        ? dwell + DT
        : 0;
    record.busDwell = Math.max(record.busDwell, dwell);
    for (const cow of traffic.cows) {
      for (const bot of traffic.bots) {
        if (bot.plan.waiting === 'the cow ahead' && cowOnRoad(cow))
          record.cowWaits += DT;
        const box = corners(bot);
        const cowBox = [
          { x: cow.x - 1, z: cow.z - 0.4 },
          { x: cow.x + 1, z: cow.z - 0.4 },
          { x: cow.x + 1, z: cow.z + 0.4 },
          { x: cow.x - 1, z: cow.z + 0.4 },
        ];
        if (overlap(box, cowBox)) record.cowHits.push(`${t}s ${bot.id}`);
      }
    }
    // At a junction: never two inside the patch on crossing ways.
    for (const node of network.nodes) {
      if (!node.junction) continue;
      const inside = traffic.bots.filter(
        (b) => Math.hypot(b.x - node.x, b.z - node.z) < node.radius,
      );
      for (let i = 0; i < inside.length; i += 1)
        for (let j = i + 1; j < inside.length; j += 1) {
          const a = inside[i];
          const b = inside[j];
          if (!a || !b) continue;
          const d = Math.abs(
            Math.atan2(
              Math.sin(a.heading - b.heading),
              Math.cos(a.heading - b.heading),
            ),
          );
          if (d > Math.PI / 4 && overlap(corners(a), corners(b)))
            record.junctionClash.push(`${t}s ${node.id} ${a.id}/${b.id}`);
        }
    }
    // On the bridge: never two going opposite ways.
    const onDeck = traffic.bots.filter(
      (b) => sampleGround(network, b.x, b.z).feature === 'bridge',
    );
    for (let i = 0; i < onDeck.length; i += 1)
      for (let j = i + 1; j < onDeck.length; j += 1) {
        const a = onDeck[i];
        const b = onDeck[j];
        if (a && b && Math.cos(a.heading - b.heading) < 0)
          record.bridgeClash.push(`${t}s ${a.id}/${b.id}`);
      }
    for (let i = 0; i < traffic.bots.length; i += 1)
      for (let j = i + 1; j < traffic.bots.length; j += 1) {
        const a = traffic.bots[i];
        const b = traffic.bots[j];
        if (a && b && overlap(corners(a), corners(b)))
          record.overlaps.push(`${t}s ${a.id}/${b.id}`);
      }
  }
  return record;
}

describe('traffic on the demo roads for three minutes', () => {
  const traffic = newTraffic(network, {
    bots: DEMO_TRAFFIC.bots,
    walkers: DEMO_TRAFFIC.walkers,
    cows: DEMO_TRAFFIC.cows,
  });
  const record = run(traffic, 180);

  it('keeps left: no bot right of its way’s middle but when passing', () => {
    expect(record.rightOfMiddle.slice(0, 5)).toEqual([]);
  });

  it('runs the bus into its stop and holds it there at least eight seconds', () => {
    expect(record.busDwell).toBeGreaterThan(8);
  });

  it('stops for the cow standing in the road, never into it', () => {
    expect(record.cowHits.slice(0, 5)).toEqual([]);
    expect(record.cowWaits).toBeGreaterThan(1);
  });

  it('gives way at the junctions: never two crossing inside a patch together', () => {
    expect(record.junctionClash.slice(0, 5)).toEqual([]);
    expect([...record.waits].some((w) => w.includes('giving way'))).toBe(true);
  });

  it('takes the one-lane bridge one at a time', () => {
    expect(record.bridgeClash.slice(0, 5)).toEqual([]);
  });

  it('never drives one bot into another', () => {
    expect(record.overlaps.slice(0, 5)).toEqual([]);
  });

  it('waits for what the rules say, and sounds the horn', () => {
    const waits = [...record.waits].join('\n');
    expect(waits).toContain('bus: at the bus stop');
    expect(waits).toMatch(/giving way at the (kavala|east junction)/);
    expect(record.horns).toBeGreaterThan(0);
  });

  it('keeps every bot going: none stands more than half a minute', () => {
    for (const bot of traffic.bots) expect(bot.waited, bot.id).toBeLessThan(30);
  });
});

describe('a guest parked across the lane', () => {
  it('stops the bus behind it, three metres short, and the bus sounds its horn', () => {
    const traffic = newTraffic(network, {
      bots: DEMO_TRAFFIC.bots
        .filter((b) => b.id === 'bus')
        .map((b) => ({ ...b, along: 20 })),
      walkers: [],
      cows: [],
    });
    const bus = traffic.bots[0];
    if (!bus) throw new Error('no bus');
    // The jeep stands in the bus's lane 60 m on, across it.
    const parked = { x: 0, z: 0, heading: Math.PI / 2, speed: 0 };
    const spot: RouteSpot = { along: 0, lateral: 0, gap: 0 };
    parked.x = -5;
    parked.z = 3.5;
    projectOnRoute(bus.route, parked.x, parked.z, 60, 30, spot);
    expect(spot.lateral).toBeLessThan(0);
    expect(spot.along - bus.along).toBeGreaterThan(15);
    let honked = false;
    for (let f = 0; f < 40 * 30; f += 1) {
      stepTraffic(traffic, DT, parked);
      if (traffic.horns.includes('bus')) honked = true;
    }
    const gap =
      spot.along -
      bus.along -
      (BOT_KINDS.bus.length + BOT_KINDS.jeep.width) / 2;
    expect(bus.speed).toBeLessThan(0.05);
    expect(gap).toBeGreaterThan(2.5);
    expect(gap).toBeLessThan(6);
    expect(honked).toBe(true);
    expect(traffic.knocks).not.toContain(GUEST_ID);
  });
});

describe('two meeting at the one-lane bridge', () => {
  it('lets the one nearer cross first while the other waits short of it', () => {
    const east = [
      { road: 'village', dir: 1 },
      { road: 'main-north', dir: 1 },
    ] as const;
    const west = [
      { road: 'main-south', dir: 1 },
      { road: 'village', dir: -1 },
    ] as const;
    const probe = newTraffic(network, {
      bots: [
        { id: 'a', kind: 'car', legs: east, loop: true, along: 0 },
        { id: 'b', kind: 'car', legs: west, loop: true, along: 0 },
      ],
      walkers: [],
      cows: [],
    });
    const entry = (k: number) => probe.bots[k]?.route.bridges[0]?.entry ?? 0;
    const traffic = newTraffic(network, {
      bots: [
        { id: 'a', kind: 'car', legs: east, loop: true, along: entry(0) - 30 },
        { id: 'b', kind: 'car', legs: west, loop: true, along: entry(1) - 36 },
      ],
      walkers: [],
      cows: [],
    });
    const record = run(traffic, 25);
    expect(record.bridgeClash).toEqual([]);
    expect(record.overlaps).toEqual([]);
    expect([...record.waits]).toContain('b: one on the bridge');
    expect([...record.waits]).not.toContain('a: one on the bridge');
  });
});

describe('a bullock cart on the main road', () => {
  const south = [
    { road: 'main-south', dir: 1 },
    { road: 'main-north', dir: 1 },
  ] as const;

  it('keeps to the left edge at a walk, and a car behind passes it when clear', () => {
    const traffic = newTraffic(network, {
      bots: [
        {
          id: 'cart',
          kind: 'bullock-cart',
          legs: south,
          loop: true,
          along: 20,
        },
        { id: 'car', kind: 'car', legs: south, loop: true, along: 0 },
      ],
      walkers: [],
      cows: [],
    });
    const cart = traffic.bots[0];
    const car = traffic.bots[1];
    if (!cart || !car) throw new Error('no bots');
    const length = cart.route.length;
    // How far the cart is ahead of the car along the loop (−: behind it).
    const lead = () =>
      ((((cart.along - car.along + length / 2) % length) + length) % length) -
      length / 2;
    const spot: RouteSpot = { along: 0, lateral: 0, gap: 0 };
    let fastest = 0;
    let carPassing = false;
    for (let f = 0; f < 25 * 30; f += 1) {
      stepTraffic(traffic, DT);
      fastest = Math.max(fastest, cart.speed);
      if (car.passing === 'cart') carPassing = true;
    }
    projectOnRoute(cart.route, cart.x, cart.z, cart.along, 5, spot);
    expect(spot.lateral).toBeCloseTo(-1.8, 1);
    expect(fastest * 3.6).toBeLessThanOrEqual(3.61);
    expect(carPassing).toBe(true);
    expect(lead()).toBeLessThan(0);
  });

  it('never passes a cyclist itself', () => {
    const traffic = newTraffic(network, {
      bots: [
        {
          id: 'cart',
          kind: 'bullock-cart',
          legs: south,
          loop: true,
          along: 120,
        },
        { id: 'bicycle', kind: 'bicycle', legs: south, loop: true, along: 126 },
      ],
      walkers: [],
      cows: [],
    });
    let passing = false;
    for (let f = 0; f < 30 * 30; f += 1) {
      stepTraffic(traffic, DT);
      if (traffic.bots[0]?.passing) passing = true;
    }
    expect(passing).toBe(false);
  });
});
