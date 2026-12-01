import { describe, expect, it } from 'vitest';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
} from './ambassador.js';
import { AMBASSADOR_MK4_WADING as MK4 } from './ambassador-ground.js';
import {
  DRY_WADING,
  bowRise,
  brakeBite,
  stepBrakesWet,
  wade,
  wadingDrag,
  wadingRolling,
  wettedDragArea,
} from './wading.js';

const WEIGHT = 1200 * 9.81;
const level = (depth: number) => [depth, depth, depth, depth];

describe('wading', () => {
  it('has no drag, rolling or bow wave out of the water', () => {
    const dry = wade(MK4, DRY_WADING, level(0), 16, WEIGHT);
    expect(dry.drag).toBe(0);
    expect(dry.rolling).toBe(0);
    expect(dry.bow).toBe(0);
    expect(dry.overFloor).toBe(false);
    expect(dry.drowning).toBe(false);
  });

  it('drags harder the deeper the water and with the square of the speed', () => {
    const shallow = wettedDragArea(MK4, level(0.1));
    const knee = wettedDragArea(MK4, level(0.3));
    const deep = wettedDragArea(MK4, level(0.5));
    expect(shallow).toBeGreaterThan(0);
    expect(knee).toBeGreaterThan(shallow * 2);
    // Past the floor the body's front meets the water too: the area grows faster than the depth.
    expect(deep - knee).toBeGreaterThan(knee - shallow);
    expect(wadingDrag(knee, 10)).toBeCloseTo(4 * wadingDrag(knee, 5), 6);
    // Against the motion, either way.
    expect(wadingDrag(knee, -5)).toBeCloseTo(-wadingDrag(knee, 5), 6);
  });

  it('shelters the following wheels in the leading ones’ wake', () => {
    const front = wettedDragArea(MK4, [0.15, 0.15, 0, 0]);
    const rear = wettedDragArea(MK4, [0, 0, 0.15, 0.15]);
    expect(rear).toBeLessThan(front * 0.5);
  });

  it('adds rolling resistance with the depth, up to a wheel’s radius', () => {
    const half = wadingRolling(MK4, level(MK4.wheelRadius / 2), WEIGHT);
    const full = wadingRolling(MK4, level(MK4.wheelRadius), WEIGHT);
    expect(half).toBeCloseTo(full / 2, 6);
    expect(wadingRolling(MK4, level(1), WEIGHT)).toBeCloseTo(full, 6);
    expect(full).toBeCloseTo(MK4.rolling * WEIGHT, 6);
  });

  it('raises a bow wave over the cabin floor at speed, but never drowns the Mark 4 in 0.3 m', () => {
    expect(wade(MK4, DRY_WADING, level(0.3), 1, WEIGHT).bow).toBeLessThan(0.05);
    const fast = wade(MK4, DRY_WADING, level(0.3), 20, WEIGHT);
    expect(fast.bow).toBeCloseTo(0.6 * 0.3, 6);
    expect(fast.overFloor).toBe(true);
    // Taken slowly, the water stays under the cabin's floor.
    expect(wade(MK4, DRY_WADING, level(0.3), 2, WEIGHT).overFloor).toBe(false);
    for (const speed of [0, 2, 4, 8, 16, 30])
      expect(wade(MK4, DRY_WADING, level(0.3), speed, WEIGHT).drowning).toBe(
        false,
      );
    // Up to the intake it drowns, even crawling.
    expect(wade(MK4, DRY_WADING, level(0.8), 0.5, WEIGHT).drowning).toBe(true);
    expect(bowRise(0, 20)).toBe(0);
  });

  it('wets the brakes under water; they dry with time, faster with braking', () => {
    const soaked = stepBrakesWet(0, 0.3, MK4.drums, 0, 3);
    expect(soaked).toBeGreaterThan(0.99);
    expect(stepBrakesWet(0, 0.05, MK4.drums, 0, 3)).toBe(0);
    const idle = stepBrakesWet(soaked, 0, MK4.drums, 0, 10);
    const braked = stepBrakesWet(soaked, 0, MK4.drums, 120_000, 10);
    expect(idle).toBeGreaterThan(0.85);
    expect(braked).toBeLessThan(idle * 0.5);
    expect(brakeBite(1)).toBeLessThan(0.5);
    expect(brakeBite(0)).toBe(1);
  });
});

/**
 * The test ground's ford, as a world: a straight road along +x, 3 m ramps down to a bed 0.3 m under still water from
 * x = 0 to 30, the stream wider than the road.
 */
const FORD = { from: 0, to: 30, ramp: 3, depth: 0.3 } as const;
const fordHeight = (x: number) =>
  x <= FORD.from || x >= FORD.to
    ? 0
    : -FORD.depth *
      Math.min(1, (x - FORD.from) / FORD.ramp, (FORD.to - x) / FORD.ramp);
const fordWorld: AmbassadorWorld = {
  groundAt: () => 'laterite',
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles: [],
  heightAt: (x) => fordHeight(x),
  waterAt: (x) => Math.max(0, -fordHeight(x)),
};
const dryWorld: AmbassadorWorld = {
  ...fordWorld,
  heightAt: () => 0,
  waterAt: () => 0,
};

const running = (x: number): Ambassador => {
  let car: Ambassador = newAmbassador({ x, z: 0, heading: 0 });
  car = { ...car, power: { ...car.power, coolant: 80 } };
  const step = (input: Partial<AmbassadorInput>, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60)
      car = stepAmbassador(car, { ...IDLE_INPUT, ...input }, 1 / 60, dryWorld);
  };
  step({ key: 'start' }, 1.5);
  step({ key: 'on' }, 2);
  car = stepAmbassador(
    car,
    { ...IDLE_INPUT, key: 'on', handbrake: false, shift: { to: '1' } },
    1 / 60,
    dryWorld,
  );
  return car;
};

describe('the Mark 4 through a 0.3 m ford', () => {
  it('wades through at 15 km/h in first, never stalling', () => {
    let car = running(-25);
    const seen: string[] = [];
    let deepest = 0;
    let slowest = Infinity;
    for (let t = 0; t < 40 && car.x < FORD.to + 6; t += 1 / 60) {
      // The driver holds about 15 km/h on the throttle.
      const throttle = Math.min(
        0.6,
        Math.max(0, 0.25 + 0.15 * (15 - car.speed * 3.6)),
      );
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false, throttle },
        1 / 60,
        fordWorld,
      );
      seen.push(...car.events);
      if (car.x > FORD.from + 2) {
        deepest = Math.max(deepest, car.wading?.depth ?? 0);
        slowest = Math.min(slowest, car.speed * 3.6);
      }
    }
    expect(car.x).toBeGreaterThan(FORD.to + 6);
    expect(car.power.phase).toBe('running');
    expect(seen).not.toContain('stalled');
    expect(seen).not.toContain('drowned');
    expect(seen).not.toContain('water-over-floor');
    expect(deepest).toBeCloseTo(0.3, 2);
    expect(slowest).toBeGreaterThan(8);
    // Out of the water its brakes are still wet.
    expect(car.wading?.brakesWet ?? 0).toBeGreaterThan(0.5);
  });

  it('loses a clear amount of speed taken at 60 km/h, throwing a bow wave over its floor', () => {
    const coast = (world: AmbassadorWorld) => {
      let car: Ambassador = newAmbassador({ x: -2, z: 0, heading: 0 });
      car = {
        ...car,
        speed: 60 / 3.6,
        wheelSpin: 60 / 3.6 / MK4.wheelRadius,
      };
      const seen: string[] = [];
      while (car.x < FORD.to) {
        car = stepAmbassador(
          car,
          { ...IDLE_INPUT, handbrake: false },
          1 / 60,
          world,
        );
        seen.push(...car.events);
      }
      return { kmh: car.speed * 3.6, seen };
    };
    const dry = coast(dryWorld);
    const wet = coast(fordWorld);
    expect(dry.kmh).toBeGreaterThan(55);
    // The water takes more than half its speed in 30 m.
    expect(wet.kmh).toBeLessThan(dry.kmh * 0.5);
    expect(wet.kmh).toBeGreaterThan(5);
    expect(wet.seen).toContain('water-over-floor');
    expect(wet.seen).not.toContain('drowned');
  });

  it('drowns its engine in water up to its intake', () => {
    let car = running(0);
    const deep: AmbassadorWorld = {
      ...dryWorld,
      waterAt: () => 0.85,
    };
    const seen: string[] = [];
    for (let t = 0; t < 0.5; t += 1 / 60) {
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false },
        1 / 60,
        deep,
      );
      seen.push(...car.events);
    }
    expect(seen).toContain('drowned');
    expect(car.power.phase).toBe('stopped');
  });

  it('carries no wading record in a world without water', () => {
    const car = stepAmbassador(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      IDLE_INPUT,
      1 / 60,
      {
        groundAt: () => 'tar',
        wetness: 0,
        rain: 0,
        air: 28,
        obstacles: [],
      },
    );
    expect(car.wading).toBeUndefined();
  });
});
