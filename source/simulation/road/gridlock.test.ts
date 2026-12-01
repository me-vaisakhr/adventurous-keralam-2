import { describe, expect, it } from 'vitest';
import {
  BOT_KINDS,
  botMover,
  locate,
  newBot,
  planBot,
  stepKinematic,
} from './bot.js';
import { DEMO_NETWORK } from './demo-network.js';
import { buildNetwork } from './network.js';
import { buildRoute, routePoint } from './route.js';
import { newTraffic, stepTraffic } from './traffic.js';

/**
 * Gridlock at a junction (2026-11-14, the big map's soak test): vehicles stopped inside a junction's patch, each in the
 * other's way, and the queues at its edges giving way to them for good.
 */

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
const eastward = buildRoute(
  network,
  [
    { road: 'w', dir: 1 },
    { road: 'e', dir: 1 },
  ],
  false,
);
const westToNorth = buildRoute(
  network,
  [
    { road: 'e', dir: -1 },
    { road: 'n', dir: 1 },
  ],
  false,
);
const passOf = (route: typeof eastward) => {
  const pass = route.junctions[0];
  if (!pass) throw new Error('no junction');
  return pass;
};

describe('gridlock at a junction', () => {
  it('does not give way to one inside that is itself stuck waiting on it', () => {
    const a = newBot('A', 'car', eastward, passOf(eastward).entry - 6);
    const b = newBot('B', 'car', westToNorth, passOf(westToNorth).entry + 2);
    b.waitsOn = 'A';
    b.waitsHow = 'blocked';
    b.blocked = 10;
    const movers = [botMover(a), botMover(b)];
    for (let k = 0; k < 60; k += 1) planBot(network, a, movers, 0.1);
    expect(a.plan.waiting.startsWith('giving way')).toBe(false);
    expect(a.plan.speed).toBeGreaterThan(0.5);
  });

  it('still gives way to one inside that is not waiting on it', () => {
    const a = newBot('A', 'car', eastward, passOf(eastward).entry - 6);
    const b = newBot('B', 'car', westToNorth, passOf(westToNorth).entry + 2);
    const movers = [botMover(a), botMover(b)];
    planBot(network, a, movers, 0.1);
    expect(a.plan.waiting.startsWith('giving way')).toBe(true);
    expect(a.waitsOn).toBe('B');
    expect(a.waitsHow).toBe('giving-way');
  });

  it('breaks a ring of vehicles stuck inside a junction: after 5 s the lowest id goes on', () => {
    const pass = passOf(eastward);
    expect(pass.exit - pass.entry).toBeGreaterThan(7);
    const a = newBot('A', 'car', eastward, pass.entry + 0.5);
    const b = newBot('B', 'car', eastward, pass.entry + 6);
    b.waitsOn = 'A';
    b.waitsHow = 'blocked';
    b.blocked = 10;
    const movers = [botMover(a), botMover(b)];
    planBot(network, a, movers, 0.1);
    expect(a.waitsOn).toBe('B');
    for (let k = 0; k < 60; k += 1) planBot(network, a, movers, 0.1);
    expect(a.waitsOn).toBe('');
    expect(a.plan.speed).toBeGreaterThan(0.5);
  });

  it('never drives through one it meets head-on on the open road', () => {
    const a = newBot('A', 'car', eastward, 100);
    const b = newBot('B', 'car', eastward, 106);
    b.waitsOn = 'A';
    b.waitsHow = 'blocked';
    b.blocked = 10;
    const movers = [botMover(a), botMover(b)];
    for (let k = 0; k < 80; k += 1) planBot(network, a, movers, 0.1);
    expect(a.plan.speed).toBeLessThan(0.5);
  });
});

describe('two wide vehicles meeting on a one-lane road', () => {
  // A main road, then 180 m of village road (3.5 m and its shoulders, one stretch) on which a bus and a lorry cannot
  // pass.
  const lane = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'm', x: 100, z: 0, height: 0 },
      { id: 'b', x: 280, z: 0, height: 0 },
    ],
    roads: [
      { id: 'main', name: 'Main road', kind: 'main', from: 'a', to: 'm' },
      { id: 'q', name: 'Quarry road', kind: 'village', from: 'm', to: 'b' },
    ],
  });

  it('one waits in a passing place for the other, and neither stands nose to nose', () => {
    const traffic = newTraffic(lane, {
      bots: [
        {
          id: 'bus',
          kind: 'bus',
          legs: [
            { road: 'main', dir: 1 },
            { road: 'q', dir: 1 },
          ],
          loop: false,
          along: 40,
        },
        {
          id: 'lorry',
          kind: 'lorry',
          legs: [
            { road: 'q', dir: -1 },
            { road: 'main', dir: -1 },
          ],
          loop: false,
          along: 20,
        },
      ],
      walkers: [],
      cows: [],
    });
    const [bus, lorry] = traffic.bots;
    if (!bus || !lorry) throw new Error('no bots');
    let closest = Number.POSITIVE_INFINITY;
    let oneWaited = false;
    for (let k = 0; k < 2400; k += 1) {
      stepTraffic(traffic, 0.1);
      closest = Math.min(closest, Math.hypot(bus.x - lorry.x, bus.z - lorry.z));
      if (bus.plan.waiting === 'one coming on the narrow road')
        oneWaited = true;
      expect(bus.blocked).toBeLessThan(30);
      expect(lorry.blocked).toBeLessThan(30);
    }
    expect(oneWaited).toBe(true);
    // They met only where the main road is wide enough for both.
    expect(lorry.route.length - lorry.along).toBeLessThan(20);
    expect(bus.route.length - bus.along).toBeLessThan(20);
    expect(closest).toBeGreaterThan(2);
  });
});

describe('two stopped nose to nose on a village road wide enough for both', () => {
  const lane = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'b', x: 400, z: 0, height: 0 },
    ],
    roads: [
      { id: 'v', name: 'Village road', kind: 'village', from: 'a', to: 'b' },
    ],
  });

  it('each moves over and edges past: a bus and an auto', () => {
    const traffic = newTraffic(lane, {
      bots: [
        {
          id: 'bus',
          kind: 'bus',
          legs: [{ road: 'v', dir: 1 }],
          loop: false,
          along: 180,
        },
        {
          id: 'auto',
          kind: 'auto',
          legs: [{ road: 'v', dir: -1 }],
          loop: false,
          along: 400 - 194,
        },
      ],
      walkers: [],
      cows: [],
    });
    const [bus, auto] = traffic.bots;
    if (!bus || !auto) throw new Error('no bots');
    for (let k = 0; k < 400; k += 1) stepTraffic(traffic, 0.1);
    expect(bus.along).toBeGreaterThan(215);
    expect(auto.along).toBeGreaterThan(400 - 160);
  });
});

describe('two cars meeting on a laterite road too narrow for both', () => {
  const lane = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'm', x: 100, z: 0, height: 0 },
      { id: 'b', x: 400, z: 0, height: 0 },
    ],
    roads: [
      { id: 'main', name: 'Main road', kind: 'main', from: 'a', to: 'm' },
      { id: 'l', name: 'Laterite lane', kind: 'laterite', from: 'm', to: 'b' },
    ],
  });

  it('one waits in a passing place for the other to come through', () => {
    const traffic = newTraffic(lane, {
      bots: [
        {
          id: 'car',
          kind: 'car',
          legs: [
            { road: 'main', dir: 1 },
            { road: 'l', dir: 1 },
          ],
          loop: false,
          along: 40,
        },
        {
          id: 'taxi',
          kind: 'car',
          legs: [
            { road: 'l', dir: -1 },
            { road: 'main', dir: -1 },
          ],
          loop: false,
          along: 20,
        },
      ],
      walkers: [],
      cows: [],
    });
    const [car, taxi] = traffic.bots;
    if (!car || !taxi) throw new Error('no bots');
    let waited = false;
    for (let k = 0; k < 1500; k += 1) {
      stepTraffic(traffic, 0.1);
      if (
        [car, taxi].some(
          (b) => b.plan.waiting === 'one coming on the narrow road',
        )
      )
        waited = true;
      expect(car.blocked).toBeLessThan(30);
      expect(taxi.blocked).toBeLessThan(30);
    }
    expect(waited).toBe(true);
    expect(car.route.length - car.along).toBeLessThan(20);
    expect(taxi.route.length - taxi.along).toBeLessThan(20);
  });
});

describe('a bus and a lorry meeting in a passing place', () => {
  const lane = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'b', x: 400, z: 0, height: 0 },
    ],
    roads: [
      { id: 'q', name: 'Quarry road', kind: 'village', from: 'a', to: 'b' },
    ],
  });

  it('both pull onto the verge and edge past', () => {
    // The passing place between the road's two stretches is at 185–215 m.
    const traffic = newTraffic(lane, {
      bots: [
        {
          id: 'bus',
          kind: 'bus',
          legs: [{ road: 'q', dir: 1 }],
          loop: false,
          along: 188,
        },
        {
          id: 'lorry',
          kind: 'lorry',
          legs: [{ road: 'q', dir: -1 }],
          loop: false,
          along: 400 - 210,
        },
      ],
      walkers: [],
      cows: [],
    });
    const [bus, lorry] = traffic.bots;
    if (!bus || !lorry) throw new Error('no bots');
    for (let k = 0; k < 600; k += 1) stepTraffic(traffic, 0.1);
    expect(bus.along).toBeGreaterThan(230);
    expect(lorry.along).toBeGreaterThan(400 - 170);
  });
});

describe('a bus stopped just past its stop', () => {
  // 2026-11-14, the whole-day soak: a bus on its real simulation, braking softer than its plan, stopped 1–1.4 m past
  // its stop. Its plan braked it to the stop behind it for good (no pace) and only served one within 0.8 m: it stood
  // with no reason given and the bazaar road queued behind it for minutes.
  const demo = buildNetwork(DEMO_NETWORK);
  const route = buildRoute(
    demo,
    [
      { road: 'main-south', dir: 1 },
      { road: 'main-north', dir: 1 },
    ],
    true,
  );

  it('serves it there and goes on', () => {
    const at = route.stops[0];
    if (at === undefined) throw new Error('no stop');
    const bus = newBot('bus', 'bus', route, at + 1.3);
    const movers = [botMover(bus)];
    const waits = new Set<string>();
    for (let k = 0; k < 150; k += 1) {
      planBot(demo, bus, movers, 0.1);
      waits.add(bus.plan.waiting);
    }
    expect(waits).toContain('at the bus stop');
    expect(bus.plan.speed).toBeGreaterThan(0.5);
  });
});

describe('two side by side on the open road, each stopped for the other', () => {
  // 2026-11-14, the whole-day soak: two Bullets out of a jam stood side by side going the same way, each a little
  // ahead of the other's back and in its path, each blocked waiting on the other, for good.
  it('the one in front goes on', () => {
    const a = newBot('A', 'motorbike', eastward, 100.5);
    const b = newBot('B', 'motorbike', eastward, 100);
    a.lateral = -0.9;
    b.lateral = -0.9;
    const movers = [botMover(a), botMover(b)];
    for (let k = 0; k < 20; k += 1) {
      planBot(network, a, movers, 0.1);
      planBot(network, b, movers, 0.1);
    }
    expect(a.plan.speed).toBeGreaterThan(0.5);
  });
});

describe('a hairpin through a junction', () => {
  // 2026-11-14, the whole-day soak: at the bazaar's small junctions some ways turn nearly back on themselves. The
  // point a bot steers for came round behind it, pure pursuit gave it no turn there, and a scooter drove off across
  // the fields for good at junction pace, its place on its route stuck in the patch: everyone at the junction gave way
  // to it for hours.
  const hairpin = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'j', x: 200, z: 0, height: 0 },
      { id: 'b', x: 400, z: 0, height: 0 },
      { id: 'c', x: 0, z: -12, height: 0 },
    ],
    roads: [
      { id: 'w', name: 'West', kind: 'village', from: 'a', to: 'j' },
      { id: 'e', name: 'East', kind: 'village', from: 'j', to: 'b' },
      { id: 'back', name: 'Back', kind: 'village', from: 'j', to: 'c' },
    ],
  });

  it.each(['motorbike', 'car', 'lorry'] as const)(
    'a %s turns back round it and keeps to its way',
    (kind) => {
      const traffic = newTraffic(hairpin, {
        bots: [
          {
            id: 'bot',
            kind,
            legs: [
              { road: 'w', dir: 1 },
              { road: 'back', dir: 1 },
            ],
            loop: false,
            along: 150,
          },
        ],
        walkers: [],
        cows: [],
      });
      const [bot] = traffic.bots;
      if (!bot) throw new Error('no bot');
      let farthest = 0;
      for (let k = 0; k < 1200; k += 1) {
        stepTraffic(traffic, 0.1);
        const p = routePoint(bot.route, bot.along);
        farthest = Math.max(farthest, Math.hypot(p.x - bot.x, p.z - bot.z));
      }
      expect(bot.along).toBeGreaterThan(300);
      expect(farthest).toBeLessThan(2 * BOT_KINDS[kind].turn + 4);
    },
  );
});

describe('the way out of a junction blocked', () => {
  // 2026-11-14, the whole-day soak: at the quarry gate a lorry followed a bus into the junction and stood in it behind
  // the bus, which waited for a narrow stretch; those coming off the stretch were queued behind ones the lorry held up
  // crossing the junction, so nobody moved again. Real drivers keep the junction clear: none goes in without room for
  // it past the far side.
  it('waits at the near edge rather than stand in the junction', () => {
    const pass = passOf(eastward);
    const a = newBot('A', 'car', eastward, pass.entry - 25);
    const b = newBot('B', 'car', eastward, pass.exit + 3);
    b.plan.waiting = 'one coming on the narrow road';
    const movers = [botMover(a), botMover(b)];
    for (let k = 0; k < 200; k += 1) {
      planBot(network, a, movers, 0.1);
      stepKinematic(a, 0.1);
    }
    expect(a.speed).toBeLessThan(0.1);
    expect(a.along + 4.3 / 2).toBeLessThan(pass.entry + 0.5);
    expect(a.waitsOn).toBe('B');
  });

  it('goes in when there is room past it', () => {
    const pass = passOf(eastward);
    const a = newBot('A', 'car', eastward, pass.entry - 25);
    const b = newBot('B', 'car', eastward, pass.exit + 14);
    const movers = [botMover(a), botMover(b)];
    for (let k = 0; k < 200; k += 1) {
      planBot(network, a, movers, 0.1);
      stepKinematic(a, 0.1);
    }
    expect(a.along).toBeGreaterThan(pass.exit);
  });
});

describe('a narrow stretch just past a junction', () => {
  // 2026-11-14, the whole-day soak (the quarry gate): the place to wait for a narrow stretch began so near a junction
  // that a long vehicle waiting there stood in the junction, and those it waited for queued behind ones it held up.
  const gate = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'j', x: 100, z: 0, height: 0 },
      { id: 'b', x: 280, z: 0, height: 0 },
      { id: 'c', x: 100, z: -150, height: 0 },
    ],
    roads: [
      { id: 'main', name: 'Main road', kind: 'main', from: 'a', to: 'j' },
      { id: 'q', name: 'Quarry road', kind: 'village', from: 'j', to: 'b' },
      { id: 'n', name: 'North lane', kind: 'village', from: 'j', to: 'c' },
    ],
  });

  it('a bus waits for it short of the junction, not in it', () => {
    const traffic = newTraffic(gate, {
      bots: [
        {
          id: 'bus',
          kind: 'bus',
          legs: [
            { road: 'main', dir: 1 },
            { road: 'q', dir: 1 },
          ],
          loop: false,
          along: 50,
        },
        {
          id: 'lorry',
          kind: 'lorry',
          legs: [
            { road: 'q', dir: -1 },
            { road: 'n', dir: 1 },
          ],
          loop: false,
          along: 40,
        },
      ],
      walkers: [],
      cows: [],
    });
    const [bus, lorry] = traffic.bots;
    if (!bus || !lorry) throw new Error('no bots');
    const pass = bus.route.junctions[0];
    if (!pass) throw new Error('no junction');
    let waited = false;
    for (let k = 0; k < 1200; k += 1) {
      stepTraffic(traffic, 0.1);
      if (bus.speed > 0.1) continue;
      if (bus.plan.waiting !== 'one coming on the narrow road') continue;
      waited = true;
      const front = bus.along + BOT_KINDS.bus.length / 2;
      const back = bus.along - BOT_KINDS.bus.length / 2;
      expect(front < pass.entry + 0.5 || back > pass.exit).toBe(true);
    }
    expect(waited).toBe(true);
    expect(bus.along).toBeGreaterThan(pass.exit + 40);
  });
});

describe('one stopped askew across a one-lane road', () => {
  // 2026-11-14, the whole-day soak: a bus on its real simulation came out of the bazaar ring's hairpin slewed a
  // radian off its road and stopped behind a parked jeep. A Bullet coming the other way did not count it as one coming
  // (it did not face it squarely), so never moved over to squeeze by, and the two stood for good.
  const lane = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'b', x: 400, z: 0, height: 0 },
    ],
    roads: [
      { id: 'v', name: 'Village road', kind: 'village', from: 'a', to: 'b' },
    ],
  });
  const east = buildRoute(lane, [{ road: 'v', dir: 1 }], false);
  const west = buildRoute(lane, [{ road: 'v', dir: -1 }], false);

  it('the one coming moves over and edges past it', () => {
    const bullet = newBot('bullet', 'motorbike', east, 100);
    const bus = newBot('bus', 'bus', west, 400 - 109);
    bus.z = 0.3;
    bus.heading = Math.PI - 1.1;
    const movers = [botMover(bullet), botMover(bus)];
    for (let k = 0; k < 40; k += 1) planBot(lane, bullet, movers, 0.1);
    expect(bullet.plan.speed).toBeGreaterThan(0.5);
  });
});

describe('finding its place again on a way out and back along one road', () => {
  // 2026-11-14, the whole-day soak: a lorry's loop runs up the ghat and later back down it. Swinging wide round a
  // hairpin it was found again on the way up, facing back down it, and turned round in the road.
  const lane = buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'b', x: 400, z: 0, height: 0 },
    ],
    roads: [
      { id: 'v', name: 'Village road', kind: 'village', from: 'a', to: 'b' },
    ],
  });
  const outAndBack = buildRoute(
    lane,
    [
      { road: 'v', dir: 1 },
      { road: 'v', dir: -1 },
    ],
    true,
  );

  it('puts it on the way it faces along', () => {
    const lorry = newBot('lorry', 'lorry', outAndBack, 600);
    // Nine metres off the road, facing back toward a.
    lorry.z += 9;
    lorry.along = 600;
    locate(lorry);
    expect(lorry.along).toBeGreaterThan(400);
    expect(lorry.along).toBeLessThan(620);
  });
});

describe('passing one that pulls off to park', () => {
  // 2026-11-14, the soak: a taxi passing a cyclist kept passing it once it had parked on the verge, followed it onto
  // the verge on its line, and stood behind an auto parked there.
  it('keeps to its own side of the road, no further left than its line', () => {
    const car = newBot('car', 'car', eastward, 100);
    const cycle = newBot('cycle', 'bicycle', eastward, 108);
    cycle.z -= 5.3;
    const parked = { ...botMover(cycle), parked: true, speed: 0 };
    delete parked.bot;
    car.passing = 'cycle';
    for (let k = 0; k < 40; k += 1)
      planBot(network, car, [botMover(car), parked], 0.1);
    expect(car.lateral).toBeGreaterThan(-1.5);
  });
});
