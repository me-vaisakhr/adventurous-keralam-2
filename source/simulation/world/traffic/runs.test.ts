import { describe, expect, it } from 'vitest';
import { coinsFor, fareFor } from '../../bus/fares.js';
import type { Aboard, Hailer, ServiceEvent } from '../../bus/service.js';
import {
  botMover,
  newBot,
  planBot,
  stepKinematic,
  type Bot,
} from '../../road/bot.js';
import { buildNetwork } from '../../road/network.js';
import { buildRoute } from '../../road/route.js';
import { BUS_PLACES } from '../../vehicle/bus-crash.js';
import { busRunService, stepRun, THROUGH, type BusRun } from './runs.js';

/** A straight 600 m road with three bus stops on the left: a run on the road kit. */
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
      features: [150, 300, 450].map((s) => ({
        kind: 'bus-stop' as const,
        s,
        side: 'left' as const,
      })),
    },
  ],
});
const route = buildRoute(network, [{ road: 'r', dir: 1 }], false);
const stops = route.stops.map((at, k) => ({
  at,
  name: ['Kavala', 'Palli', 'Chantha'][k] ?? '',
}));
const DT = 1 / 30;

/** Where the bus stood still (m along) and how long (s), and every event, driving the kit's bus bot by the run for `seconds`. */
function drive(
  run: BusRun,
  hailers: readonly Omit<Hailer, 'raised'>[],
  seconds: number,
): { bus: Bot; events: ServiceEvent[]; stoodAt: number[]; stoodFor: number[] } {
  const bus: Bot = { ...newBot('bus', 'bus', route, 60), stopsBy: 'service' };
  const events: ServiceEvent[] = [];
  const stoodAt: number[] = [];
  const stoodFor: number[] = [];
  let moving = false;
  for (let t = 0; t < seconds; t += DT) {
    const step = stepRun(run, bus, DT, t === 0 ? hailers : []);
    events.push(...step.events);
    bus.serveAt = step.stopAt;
    planBot(network, bus, [botMover(bus)], DT);
    stepKinematic(bus, DT);
    if (moving && bus.speed < 0.05 && bus.along < 500) {
      stoodAt.push(bus.along);
      stoodFor.push(0);
    } else if (!moving && stoodFor.length > 0)
      stoodFor[stoodFor.length - 1] = (stoodFor.at(-1) ?? 0) + DT;
    moving = bus.speed >= 0.05;
  }
  return { bus, events, stoodAt, stoodFor };
}

const stopId = (k: number): string => `s${k}`;
const near = (list: number[], at: number) =>
  list.some((x) => Math.abs(x - at) < 5);

describe('a big-map bus run served by the bus service', () => {
  const [s1 = 0, s2 = 0, s3 = 0] = route.stops;
  const hailers = [
    { id: 'amma', sex: 'woman' as const, at: s2, to: stopId(2) },
    { id: 'appu', sex: 'man' as const, at: s2 + 1, to: stopId(2) },
  ];

  it('passes the stop where nobody waits, stops where they do, and where they ring to get off, then goes', () => {
    const { bus, events, stoodAt, stoodFor } = drive(
      busRunService(route, stops, 7),
      hailers,
      120,
    );
    expect(near(stoodAt, s1)).toBe(false);
    // The bus's middle stands so its rear doorway is by them (the service's stop).
    expect(stoodAt.length).toBe(2);
    expect(stoodAt[0]).toBeGreaterThan(s1 + 20);
    expect(stoodAt[0]).toBeLessThan(s2 + 10);
    expect(stoodAt[1]).toBeGreaterThan(s2 + 20);
    expect(stoodAt[1]).toBeLessThan(s3 + 10);
    // Two through the one doorway in turn at the second; both off at the third.
    expect(stoodFor[0]).toBeGreaterThanOrEqual(2 * THROUGH.person - 0.5);
    expect(stoodFor[1]).toBeGreaterThanOrEqual(2 * THROUGH.person - 0.5);
    const boarded = events.filter((e) => e.kind === 'board').map((e) => e.id);
    const alighted = events.filter((e) => e.kind === 'alight').map((e) => e.id);
    expect(boarded.sort()).toEqual(['amma', 'appu']);
    expect(alighted.sort()).toEqual(['amma', 'appu']);
    expect(
      events.filter((e) => e.kind === 'bell' && e.rings === 1).length,
    ).toBeGreaterThan(0);
    expect(events.filter((e) => e.kind === 'go').length).toBe(2);
    expect(bus.along).toBeGreaterThan(s3 + 20);
  });

  it('takes the fare by stages, in paise, with the change exact', () => {
    const { events } = drive(busRunService(route, stops, 7), hailers, 120);
    const paid = events.flatMap((e) => (e.kind === 'paid' ? [e] : []));
    expect(paid.map((p) => p.id).sort()).toEqual(['amma', 'appu']);
    for (const p of paid) {
      expect(p.fare).toBe(fareFor(3, 1, 2));
      expect(p.given - p.fare).toBe(p.change);
      expect(coinsFor(p.change).reduce((a, b) => a + b, 0)).toBe(p.change);
    }
  });

  it('passes a hailer by when it is full', () => {
    const run = busRunService(route, stops, 7);
    const taken = new Set(run.service.aboard.map((a) => a.place));
    const full: Aboard[] = BUS_PLACES.flatMap((_, place) =>
      taken.has(place)
        ? []
        : [
            {
              id: `p${place}`,
              sex: 'man',
              role: 'passenger',
              from: stopId(0),
              to: stopId(2),
              place,
              paid: true,
            },
          ],
    );
    run.service = { ...run.service, aboard: [...run.service.aboard, ...full] };
    const { events, stoodAt } = drive(
      run,
      [{ id: 'appu', sex: 'man', at: s2, to: stopId(2) }],
      120,
    );
    expect(events).toContainEqual({
      kind: 'hail-refused',
      id: 'appu',
      why: 'full',
    });
    expect(events.some((e) => e.kind === 'board')).toBe(false);
    // It stops only at the third, for those aboard getting off there.
    expect(stoodAt.length).toBe(1);
    expect(stoodAt[0]).toBeGreaterThan(s2 + 20);
  });

  it('is the same for the same seed', () => {
    const a = drive(busRunService(route, stops, 11), hailers, 120).events;
    const b = drive(busRunService(route, stops, 11), hailers, 120).events;
    expect(b).toEqual(a);
  });
});
