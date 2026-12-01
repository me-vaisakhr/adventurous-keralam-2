// packages/simulation/src/bus/run-service.test.ts
import { describe, expect, it } from 'vitest';
import { busLoad, newBus, type BusWorld } from '../bus.js';
import { busAboard } from '../vehicle/bus-crash.js';
import { tipsPast } from '../vehicle/kit/four-wheel-drive.js';
import { BUS_SEAT_PLACES, BUS_VARIANTS } from '../vehicle/specs/bus.js';
import { placeLoad, type RoofLoad } from './cargo.js';
import { newBusDriver, type BusRoute } from './bus-driver.js';
import { mapRoute, alongOf } from './route.js';
import {
  addHailer,
  newService,
  ackService,
  payFare,
  type Aboard,
  type BusService,
} from './service.js';
import { runService, type ServiceRun } from './run-service.js';

const FLAT: BusWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const route = {
  points: [
    { x: 0, z: 0 },
    { x: 600, z: 0 },
  ],
  loop: false,
  cruise: 35,
};
const map = mapRoute(route);
const stops = [
  { id: 'a', name: 'Kavala', at: 150 },
  { id: 'b', name: 'Palli', at: 300 },
  { id: 'c', name: 'Chantha', at: 450 },
];

/** The driver tests' oval: two 60 m straights joined by half circles of 18 m radius, a point every 2 m or so. */
function oval(): BusRoute {
  const points: { x: number; z: number }[] = [];
  for (let k = 0; k <= 30; k += 1) points.push({ x: -30 + 2 * k, z: -18 });
  for (let k = 1; k < 24; k += 1) {
    const a = -Math.PI / 2 + (Math.PI * k) / 24;
    points.push({ x: 30 + 18 * Math.cos(a), z: 18 * Math.sin(a) });
  }
  for (let k = 0; k <= 30; k += 1) points.push({ x: 30 - 2 * k, z: 18 });
  for (let k = 1; k < 24; k += 1) {
    const a = Math.PI / 2 + (Math.PI * k) / 24;
    points.push({ x: -30 + 18 * Math.cos(a), z: 18 * Math.sin(a) });
  }
  return { points, loop: true, cruise: 35 };
}

/** The run stepped `seconds`, acknowledging at once everyone it asks on or off, paying each fare asked with a rupee. */
function ride(
  start: ServiceRun,
  road: BusRoute,
  seconds: number,
  each: (run: ServiceRun) => void = () => undefined,
): ServiceRun {
  let run = start;
  for (let t = 0; t < seconds; t += 1 / 60) {
    run = runService(run, road, 1 / 60, FLAT);
    each(run);
    for (const e of run.service.events) {
      if (e.kind === 'board' || e.kind === 'alight')
        run = {
          ...run,
          service: ackService(run.service, {
            kind: e.kind === 'board' ? 'boarded' : 'alighted',
            id: e.id,
          }),
        };
      if (e.kind === 'collect')
        run = { ...run, service: payFare(run.service, e.id, 100) };
    }
  }
  return run;
}

const passenger = (id: string, more: Partial<Aboard>): Aboard => ({
  id,
  sex: 'man',
  role: 'passenger',
  from: 'a',
  to: 'b',
  place: 30,
  paid: true,
  ...more,
});
const withAboard = (s: BusService, ...people: Aboard[]): BusService => ({
  ...s,
  aboard: [...s.aboard, ...people],
});

describe('the service with the bus', () => {
  it('a man hails at 120 m: the bus stops with its rear doorway beside him, he boards, pays, and rides to "b"', () => {
    let run: ServiceRun = {
      bus: newBus('private', 0, 0, 0),
      driver: newBusDriver(),
      service: addHailer(newService({ model: 'private', map, stops }), {
        id: 'h1',
        sex: 'man',
        at: 120,
        to: 'b',
      }),
    };
    let doorGap = Infinity;
    let rode = false;
    let most = 0;
    for (let t = 0; t < 180; t += 1 / 60) {
      run = runService(run, route, 1 / 60, FLAT);
      expect(run.bus.people).toBe(run.service.aboard.length);
      most = Math.max(most, run.bus.people);
      for (const e of run.service.events) {
        if (e.kind === 'board' && e.id === 'h1') {
          const middle = alongOf(map, run.bus.x, run.bus.z, 0).along;
          doorGap = Math.abs(middle + -3.6 - 120);
          run = {
            ...run,
            service: ackService(run.service, { kind: 'boarded', id: 'h1' }),
          };
        }
        if (e.kind === 'collect' && e.id === 'h1')
          run = { ...run, service: payFare(run.service, 'h1', 100) };
        if (e.kind === 'alight' && e.id === 'h1') {
          rode = true;
          run = {
            ...run,
            service: ackService(run.service, { kind: 'alighted', id: 'h1' }),
          };
        }
      }
    }
    expect(doorGap).toBeLessThan(0.5);
    expect(run.service.tickets[0]).toMatchObject({
      id: 'h1',
      fare: 50,
      given: 100,
      change: 50,
    });
    expect(rode).toBe(true);
    // People aboard weigh the bus: the crew of three, and him while he rode.
    expect(run.bus.people).toBe(3);
    expect(most).toBe(4);
  });

  it('round the oval (many legs): a man two thirds round is picked up with the rear doorway within 0.5 m of him', () => {
    const road = oval();
    const loop = mapRoute(road);
    const at = (loop.length * 2) / 3;
    const start: ServiceRun = {
      bus: newBus('ksrtc', -30, -18, 0),
      driver: newBusDriver(),
      service: addHailer(
        newService({
          model: 'ksrtc',
          map: loop,
          stops: [
            { id: 'a', name: 'Kavala', at: 20 },
            { id: 'b', name: 'Palli', at: 90 },
            { id: 'c', name: 'Chantha', at: 200 },
          ],
        }),
        { id: 'h1', sex: 'man', at, to: 'a' },
      ),
    };
    let doorGap = Infinity;
    const hint = Math.round((road.points.length * 2) / 3) - 10;
    ride(start, road, 60, (run) => {
      if (run.service.events.some((e) => e.kind === 'board' && e.id === 'h1')) {
        const middle = alongOf(loop, run.bus.x, run.bus.z, hint).along;
        doorGap = Math.abs(middle - 3.6 - at);
      }
    });
    expect(doorGap).toBeLessThan(0.5);
  });

  it('KSRTC round the oval: a woman two thirds round is picked up by the rear doorway within 0.5 m of her, to a ladies’ seat, the door open while she passes', () => {
    const road = oval();
    const loop = mapRoute(road);
    const at = (loop.length * 2) / 3;
    let run: ServiceRun = {
      bus: newBus('ksrtc', -30, -18, 0),
      driver: newBusDriver(),
      service: addHailer(
        newService({
          model: 'ksrtc',
          map: loop,
          stops: [
            { id: 'a', name: 'Kavala', at: 20 },
            { id: 'b', name: 'Palli', at: 90 },
            { id: 'c', name: 'Chantha', at: 200 },
          ],
        }),
        { id: 'w1', sex: 'woman', at, to: 'a' },
      ),
    };
    const hint = Math.round((road.points.length * 2) / 3) - 10;
    let boarded: { door: string; place: number } | undefined;
    let doorGap = Infinity;
    // Up to her boarding, the rear door shut while it runs.
    for (let t = 0; t < 60 && !boarded; t += 1 / 60) {
      run = runService(run, road, 1 / 60, FLAT);
      if (run.service.phase === 'running')
        expect(run.bus.open['rear-door']).toBe(0);
      for (const e of run.service.events)
        if (e.kind === 'board' && e.id === 'w1') {
          boarded = e;
          const middle = alongOf(loop, run.bus.x, run.bus.z, hint).along;
          doorGap = Math.abs(middle - 3.6 - at);
        }
    }
    expect(doorGap).toBeLessThan(0.5);
    expect(boarded?.door).toBe('rear');
    expect(BUS_SEAT_PLACES[(boarded?.place ?? 0) - 1]?.ladies).toBe(true);
    // She takes 2 s to climb in: the door swings open meanwhile.
    for (let t = 0; t < 2; t += 1 / 60)
      run = runService(run, road, 1 / 60, FLAT);
    expect(run.bus.open['rear-door']).toBe(1);
    expect(Math.abs(run.bus.speed)).toBeLessThan(0.05);
    // Aboard: the double, and the door shut as it pulls away.
    run = {
      ...run,
      service: ackService(run.service, { kind: 'boarded', id: 'w1' }),
    };
    run = ride(run, road, 4);
    expect(run.service.phase).toBe('running');
    expect(run.bus.open['rear-door']).toBe(0);
  });

  for (const [name, road] of [
    ['an open road', route],
    ['the oval', oval()],
  ] as const)
    it(`${name}: a stop wanted inside the braking distance: no deadlock, the bus runs again`, () => {
      const m = mapRoute(road);
      const [p0, p1] = road.points;
      let run: ServiceRun = {
        bus: newBus(
          'ksrtc',
          p0?.x ?? 0,
          p0?.z ?? 0,
          p0 && p1 ? Math.atan2(-(p1.z - p0.z), p1.x - p0.x) : 0,
        ),
        driver: newBusDriver(),
        service: newService({
          model: 'ksrtc',
          map: m,
          stops: [
            { id: 'a', name: 'Kavala', at: 120 },
            { id: 'b', name: 'Palli', at: 200 },
          ],
        }),
      };
      for (let t = 0; t < 30 && run.bus.speed < 8; t += 1 / 60)
        run = runService(run, road, 1 / 60, FLAT);
      expect(run.bus.speed).toBeGreaterThan(8);
      // He stands where the rear doorway would be beside him with the bus's middle 2 m on: it cannot stop in 2 m.
      const along = alongOf(m, run.bus.x, run.bus.z, 0).along;
      run = {
        ...run,
        service: {
          ...run.service,
          hailers: [
            {
              id: 'h1',
              sex: 'man',
              at: along + 2 - 3.6,
              to: 'b',
              raised: true,
            },
          ],
          stop: { along: along + 2, for: 'h1' },
        },
      };
      let settled = false;
      let ranAgain = false;
      ride(run, road, 20, (r) => {
        if (
          r.service.events.some(
            (e) =>
              (e.kind === 'board' || e.kind === 'hail-missed') && e.id === 'h1',
          )
        )
          settled = true;
        if (settled && r.service.phase === 'running') ranAgain = true;
      });
      expect(settled).toBe(true);
      expect(ranAgain).toBe(true);
    });

  it('the bus carries each person in the place the service gives them', () => {
    const service = withAboard(
      newService({ model: 'ksrtc', map, stops }),
      passenger('w1', { sex: 'woman', place: 2 }),
    );
    // Row 0's left seat by the aisle: a ladies' seat.
    expect(BUS_SEAT_PLACES[1]?.ladies).toBe(true);
    const run = runService(
      { bus: newBus('ksrtc', 0, 0, 0), driver: newBusDriver(), service },
      route,
      1 / 60,
      FLAT,
    );
    const aboard = busAboard(run.bus);
    const conductor =
      service.aboard.find((a) => a.role === 'conductor')?.place ?? -1;
    expect(run.bus.people).toBe(3);
    expect(aboard[0]).toBe(true);
    expect(aboard[2]).toBe(true);
    expect(aboard[4]).toBe(false);
    expect(aboard[conductor]).toBe(true);
    expect(aboard.filter(Boolean)).toHaveLength(3);
    // Weighed where they are, not in the first three places.
    expect(busLoad(run.bus)).not.toEqual(
      busLoad({ model: 'ksrtc', people: 3, roof: 0, thrown: [] }),
    );
  });

  it('on a short open road with nobody to stop for: it stops at the end, everyone gets off, and it waits there', () => {
    const road = {
      points: [
        { x: 0, z: 0 },
        { x: 120, z: 0 },
      ],
      loop: false,
      cruise: 35,
    };
    const short = mapRoute(road);
    const service = withAboard(
      newService({
        model: 'ksrtc',
        map: short,
        stops: [
          { id: 'a', name: 'Kavala', at: 30 },
          { id: 'b', name: 'Palli', at: 60 },
        ],
      }),
      // Carried past his stop: he gets off at the road's end.
      passenger('p1', { from: 'b', to: 'a' }),
    );
    let off = false;
    let wentAfter = false;
    const run = ride(
      { bus: newBus('ksrtc', 65, 0, 0), driver: newBusDriver(), service },
      road,
      60,
      (r) => {
        if (r.service.events.some((e) => e.kind === 'alight' && e.id === 'p1'))
          off = true;
        if (off && r.service.events.some((e) => e.kind === 'go'))
          wentAfter = true;
      },
    );
    expect(off).toBe(true);
    expect(wentAfter).toBe(false);
    expect(Math.abs(run.bus.x - 118)).toBeLessThan(0.5);
    expect(Math.abs(run.bus.speed)).toBeLessThan(0.05);
    expect(run.service.phase).toBe('stopped');
    expect(run.service.aboard.some((a) => a.role === 'passenger')).toBe(false);
  });

  it('a man with a rice sack: it goes up before he boards, the bus waits for it, the roof weighs it while he rides; he gets off and it comes down to him', () => {
    let run: ServiceRun = {
      bus: newBus('private', 0, 0, 0),
      driver: newBusDriver(),
      service: addHailer(newService({ model: 'private', map, stops }), {
        id: 'h1',
        sex: 'man',
        at: 120,
        to: 'b',
        load: 'rice',
      }),
    };
    const order: string[] = [];
    /** When the client's loader will be done with the load on its way (s), and which it is. */
    let done:
      | { at: number; ack: 'loaded' | 'unloaded'; id: string }
      | undefined;
    let most = 0;
    for (let t = 0; t < 180; t += 1 / 60) {
      run = runService(run, route, 1 / 60, FLAT);
      most = Math.max(most, run.bus.roof);
      if (done) {
        // The loader on the roof: the bus stands, its door open.
        expect(Math.abs(run.bus.speed)).toBeLessThan(0.05);
        expect(run.service.phase).toBe('stopped');
        if (t >= done.at) {
          run = {
            ...run,
            service: ackService(run.service, { kind: done.ack, id: done.id }),
          };
          done = undefined;
        }
      }
      for (const e of run.service.events) {
        if (e.kind === 'load-up' || e.kind === 'load-down') {
          order.push(e.kind);
          done = {
            at: t + 20,
            ack: e.kind === 'load-up' ? 'loaded' : 'unloaded',
            id: e.load.id,
          };
          expect(run.bus.roof).toBe(e.kind === 'load-up' ? 0 : 50);
        }
        if ((e.kind === 'board' || e.kind === 'alight') && e.id === 'h1') {
          order.push(e.kind);
          // Aboard with his sack tied on; off with it still up (it comes down to him after).
          expect(run.service.roof).toHaveLength(1);
          run = {
            ...run,
            service: ackService(run.service, {
              kind: e.kind === 'board' ? 'boarded' : 'alighted',
              id: e.id,
            }),
          };
        }
        if (e.kind === 'collect')
          run = { ...run, service: payFare(run.service, e.id, 100) };
      }
    }
    expect(order).toEqual(['load-up', 'board', 'alight', 'load-down']);
    expect(most).toBe(50);
    expect(run.bus.roof).toBe(0);
  });

  it('500 kg on the roof: the bus weighs it, and tips sooner (KSRTC full: from 0.73 g to 0.68 g)', () => {
    const roof: RoofLoad[] = [];
    for (let k = 0; k < 10; k++) {
      const spots = placeLoad(roof, 'rice');
      if (spots) roof.push({ id: `l${k}`, kind: 'rice', owner: 'x', spots });
    }
    const run = runService(
      {
        bus: newBus('ksrtc', 0, 0, 0),
        driver: newBusDriver(),
        service: { ...newService({ model: 'ksrtc', map, stops }), roof },
      },
      route,
      1 / 60,
      FLAT,
    );
    expect(run.bus.roof).toBe(500);
    const g = (kg: number) =>
      tipsPast(
        BUS_VARIANTS.ksrtc.track,
        busLoad({ model: 'ksrtc', people: 55, roof: kg, thrown: [] }).height,
      ) / 9.81;
    expect(g(0)).toBeCloseTo(0.73, 2);
    expect(g(500)).toBeCloseTo(0.68, 2);
  });
});
