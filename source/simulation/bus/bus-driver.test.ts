// packages/simulation/src/bus/bus-driver.test.ts
import { describe, expect, it } from 'vitest';
import { newBus, stepBus, type BusWorld } from '../bus.js';
import type { BusModel } from '../vehicle/specs/bus.js';
import { newBusDriver, driveRoute, type BusRoute } from './bus-driver.js';
import { mapRoute, alongOf } from './route.js';

const FLAT: BusWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};

/** An oval: two 60 m straights joined by half circles of 18 m radius. */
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

/** The loop's length (m). */
const lapOf = (route: BusRoute) =>
  route.points.reduce((sum, p, k) => {
    const q = route.points[(k + 1) % route.points.length] ?? p;
    return sum + Math.hypot(q.x - p.x, q.z - p.z);
  }, 0);

/** His second lap from a standing start: the changes he made in it, the stalls, how far off the line at worst. */
function secondLap(model: BusModel, route: BusRoute) {
  const lap = lapOf(route);
  const [a, b] = route.points;
  let bus = newBus(
    model,
    a?.x ?? 0,
    a?.z ?? 0,
    a && b ? Math.atan2(-(b.z - a.z), b.x - a.x) : 0,
  );
  let driver = newBusDriver();
  let changes = 0;
  let stalls = 0;
  let worst = 0;
  for (let t = 0; t < 200 && bus.odometer < 2 * lap; t += 1 / 60) {
    const out = driveRoute(driver, bus, route, 1 / 60);
    driver = out.driver;
    const was = bus.gear;
    bus = stepBus(bus, out.controls, 1 / 60, FLAT);
    stalls += bus.events.filter((e) => e === 'stalled').length;
    if (bus.odometer > lap) {
      if (bus.gear !== was) changes += 1;
      worst = Math.max(worst, out.offLine);
    }
  }
  return { changes, stalls, worst, done: bus.odometer >= 2 * lap };
}

describe('the bus driver', () => {
  it('starts it, drives the loop on the line, and goes up through the gears', () => {
    const route = oval();
    let bus = newBus('ksrtc', -30, -18, 0);
    let driver = newBusDriver();
    let worst = 0;
    const gears = new Set<string>();
    for (let t = 0; t < 120; t += 1 / 60) {
      const out = driveRoute(driver, bus, route, 1 / 60);
      driver = out.driver;
      bus = stepBus(bus, out.controls, 1 / 60, FLAT);
      gears.add(bus.gear);
      if (t > 10) worst = Math.max(worst, out.offLine);
    }
    expect(bus.engine).toBe('running');
    expect(worst).toBeLessThan(1.2);
    expect(gears.has('3')).toBe(true);
    expect(bus.odometer).toBeGreaterThan(400);
  });

  it('keeps round a bend near its line, not cutting inside it (the wheelbase’s middle ran 0.8 m inside)', () => {
    const route = oval();
    let bus = newBus('ksrtc', -30, -18, 0);
    let driver = newBusDriver();
    let inside = 0;
    let outside = 0;
    for (let t = 0; t < 90; t += 1 / 60) {
      const out = driveRoute(driver, bus, route, 1 / 60);
      driver = out.driver;
      bus = stepBus(bus, out.controls, 1 / 60, FLAT);
      // In a bend (its middle at x ±30, 18 m round): how far in from that the bus's middle goes.
      if (t < 10 || Math.abs(bus.x) < 32) continue;
      const centre = bus.x > 0 ? 30 : -30;
      const radius = Math.hypot(bus.x - centre, bus.z);
      inside = Math.max(inside, 18 - radius);
      outside = Math.max(outside, radius - 18);
    }
    expect(inside).toBeLessThan(0.5);
    expect(outside).toBeLessThan(0.8);
  });

  it('keeps the key turned until the private bus’s engine picks up: it runs on and pulls away', () => {
    let bus = newBus('private', -30, -18, 0);
    let driver = newBusDriver();
    let stalls = 0;
    for (let t = 0; t < 20; t += 1 / 60) {
      const out = driveRoute(driver, bus, oval(), 1 / 60);
      driver = out.driver;
      bus = stepBus(bus, out.controls, 1 / 60, FLAT);
      stalls += bus.events.filter((e) => e === 'stalled').length;
    }
    expect(stalls).toBe(0);
    expect(bus.engine).toBe('running');
    expect(bus.speed).toBeGreaterThan(3);
    expect(bus.odometer).toBeGreaterThan(50);
  });

  for (const model of ['ksrtc', 'private'] as const)
    it(`${model}: holds his gear through a bend (two changes a bend at most)`, () => {
      const lap = secondLap(model, oval());
      expect(lap.done).toBe(true);
      expect(lap.stalls).toBe(0);
      expect(lap.changes).toBeLessThanOrEqual(4);
      expect(lap.worst).toBeLessThan(1.2);
    });

  it('holds still with the handbrake on when told to wait', () => {
    const route = oval();
    let bus = newBus('private', -30, -18, 0);
    let driver = { ...newBusDriver(), wait: true };
    for (let t = 0; t < 20; t += 1 / 60) {
      const out = driveRoute(driver, bus, route, 1 / 60);
      driver = out.driver;
      bus = stepBus(bus, out.controls, 1 / 60, FLAT);
    }
    expect(bus.engine).toBe('running');
    expect(bus.speed).toBeLessThan(0.05);
  });
});

describe('the bus driver at a stop', () => {
  it('stops the bus’s middle within 0.5 m of a place along the road, and waits there', () => {
    const route = {
      points: [
        { x: 0, z: 0 },
        { x: 400, z: 0 },
      ],
      loop: false,
      cruise: 35,
    };
    const map = mapRoute(route);
    let bus = newBus('ksrtc', 0, 0, 0);
    let driver = newBusDriver();
    let rested = 0;
    for (let t = 0; t < 90; t += 1 / 60) {
      const out = driveRoute(driver, bus, route, 1 / 60, { map, along: 150 });
      driver = out.driver;
      bus = stepBus(bus, out.controls, 1 / 60, FLAT);
      if (Math.abs(bus.speed) < 0.02) rested += 1 / 60;
    }
    const along = alongOf(map, bus.x, bus.z, 0).along;
    expect(Math.abs(along - 150)).toBeLessThan(0.5);
    expect(rested).toBeGreaterThan(20);
    expect(bus.engine).toBe('running');
  });

  it('stops within 0.5 m of a place two thirds round the oval (a road of many legs)', () => {
    const route = oval();
    const map = mapRoute(route);
    const target = (map.length * 2) / 3;
    let bus = newBus('ksrtc', -30, -18, 0);
    let driver = newBusDriver();
    for (let t = 0; t < 90; t += 1 / 60) {
      const out = driveRoute(driver, bus, route, 1 / 60, {
        map,
        along: target,
      });
      driver = out.driver;
      bus = stepBus(bus, out.controls, 1 / 60, FLAT);
    }
    const hint = Math.round((route.points.length * 2) / 3) - 10;
    const along = alongOf(map, bus.x, bus.z, hint).along;
    expect(Math.abs(along - target)).toBeLessThan(0.5);
    expect(Math.abs(bus.speed)).toBeLessThan(0.05);
  });

  it('far past the place he was told, he does not wait for it: he drives on', () => {
    const route = {
      points: [
        { x: 0, z: 0 },
        { x: 400, z: 0 },
      ],
      loop: false,
      cruise: 35,
    };
    const map = mapRoute(route);
    let bus = newBus('ksrtc', 160, 0, 0);
    let driver = newBusDriver();
    for (let t = 0; t < 30; t += 1 / 60) {
      const out = driveRoute(driver, bus, route, 1 / 60, { map, along: 150 });
      driver = out.driver;
      bus = stepBus(bus, out.controls, 1 / 60, FLAT);
    }
    expect(bus.x).toBeGreaterThan(200);
  });

  it('on an open road with nowhere to stop, he stops 2 m short of its end and waits', () => {
    const route = {
      points: [
        { x: 0, z: 0 },
        { x: 200, z: 0 },
      ],
      loop: false,
      cruise: 35,
    };
    const map = mapRoute(route);
    let bus = newBus('ksrtc', 0, 0, 0);
    let driver = newBusDriver();
    for (let t = 0; t < 60; t += 1 / 60) {
      const out = driveRoute(driver, bus, route, 1 / 60, {
        map,
        along: undefined,
      });
      driver = out.driver;
      bus = stepBus(bus, out.controls, 1 / 60, FLAT);
    }
    expect(Math.abs(bus.x - 198)).toBeLessThan(0.5);
    expect(Math.abs(bus.speed)).toBeLessThan(0.05);
    expect(bus.engine).toBe('running');
  });
});
