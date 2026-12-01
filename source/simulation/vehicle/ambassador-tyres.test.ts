import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../contact/rapier.test-support.js';
import { CAR_TYRE, tyreDrop } from '../tyre.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
  type WheelPlace,
} from './ambassador.js';
import { cornerDrops, roadSlopeSine } from './ambassador-tyres.js';
import type { Obstacle } from './obstacles.js';
import {
  AMBASSADOR_MK4,
  AMBASSADOR_MK4_SUSPENSION as SUSPENSION,
} from './specs/ambassador-mk4.js';
import { wheelHeights } from './suspension.js';
import { withTyreJob } from './tyres.js';

// Its blows resolved by the contact world (contact/world.ts), each world a fresh one.
beforeAll(rapierForTests);
const world = (
  over: Partial<AmbassadorWorld> = {},
  obstacles: readonly Obstacle[] = [],
): AmbassadorWorld => ({
  groundAt: () => 'tar',
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles,
  contact: obstacles.length > 0 ? contactForTests('car') : undefined,
  ...over,
});
const drive = (
  car: Ambassador,
  input: Partial<AmbassadorInput>,
  seconds: number,
  where: AmbassadorWorld = world(),
  seen: string[] = [],
): Ambassador => {
  let now = car;
  const set = { ...IDLE_INPUT, ...input };
  for (let t = 0; t < seconds; t += 1 / 60) {
    now = stepAmbassador(now, set, 1 / 60, where);
    seen.push(...now.events);
  }
  return now;
};
const withTyre = (
  car: Ambassador,
  place: WheelPlace,
  change: (
    tyre: Ambassador['tyres'][WheelPlace],
  ) => Ambassador['tyres'][WheelPlace],
): Ambassador => ({
  ...car,
  tyres: { ...car.tyres, [place]: change(car.tyres[place]) },
});
const rolling = (speed: number): Ambassador => ({
  ...newAmbassador({ x: 0, z: 0, heading: 0 }),
  speed,
  wheelSpin: speed / AMBASSADOR_MK4.wheelRadius,
});
/** Each corner of the body's height on its springs (m): heave, pitch and roll at the corner. */
const cornerHeight = (car: Ambassador, place: WheelPlace): number => {
  const c = SUSPENSION.corners[place];
  const s = car.suspension;
  return s.heave + c.along * s.pitch + c.across * s.roll;
};
const feet = (car: Ambassador): Record<WheelPlace, number> => {
  const out = {
    'front-left': 0,
    'front-right': 0,
    'rear-left': 0,
    'rear-right': 0,
  };
  wheelHeights(SUSPENSION, car.suspension, out);
  return out;
};

describe('the Mark 4 rides on its tyres', () => {
  it('sits lower at a flat front-left corner and leans onto it', () => {
    const sound = drive(newAmbassador({ x: 0, z: 0, heading: 0 }), {}, 3);
    const flat = drive(
      withTyre(newAmbassador({ x: 0, z: 0, heading: 0 }), 'front-left', (t) =>
        withTyreJob(t, 'deflate'),
      ),
      {},
      3,
    );
    // Its wheel's foot (the hub's height less its radius) sits as far down as the tyre's drop, about 9 cm.
    const drop = feet(sound)['front-left'] - feet(flat)['front-left'];
    expect(drop).toBeGreaterThan(0.08);
    expect(drop).toBeLessThan(0.1);
    expect(flat.tyres['front-left'].drop).toBeCloseTo(drop, 2);
    expect(feet(flat)['front-right']).toBeCloseTo(
      feet(sound)['front-right'],
      3,
    );
    // The body leans onto that corner: lowest there, nose down and left side down.
    const corner = (place: WheelPlace) =>
      cornerHeight(sound, place) - cornerHeight(flat, place);
    expect(corner('front-left')).toBeGreaterThan(0.03);
    expect(corner('front-left')).toBeGreaterThan(corner('front-right') + 0.02);
    expect(corner('front-left')).toBeGreaterThan(corner('rear-left') + 0.02);
    expect(flat.suspension.pitch).toBeLessThan(sound.suspension.pitch);
    // Roll + is the right side up: the left down.
    expect(flat.suspension.roll).toBeGreaterThan(sound.suspension.roll);
    // Leaning on its flat it does not roll away as if parked on a slope: its brakes off, it stays put.
    const parked = drive(flat, { handbrake: false }, 3);
    expect(Math.abs(parked.x)).toBeLessThan(0.01);
  });

  it('sits a little lower soft, and a wheel off sits its corner on the drum', () => {
    const soft = drive(
      withTyre(
        newAmbassador({ x: 0, z: 0, heading: 0 }),
        'rear-right',
        (t) => ({
          ...t,
          kPa: 80,
        }),
      ),
      {},
      2,
    );
    expect(-feet(soft)['rear-right']).toBeGreaterThan(0.01);
    expect(-feet(soft)['rear-right']).toBeLessThan(0.025);
    const drops = cornerDrops(newAmbassador({ x: 0, z: 0, heading: 0 }), {
      'front-left': false,
      'front-right': true,
      'rear-left': true,
      'rear-right': true,
    });
    expect(drops['front-left']).toBeGreaterThan(0.15);
    expect(drops['front-right']).toBe(0);
    // The road's slope is the road's, whatever the corners ride on.
    expect(
      roadSlopeSine(
        {
          'front-left': -0.2,
          'front-right': 0,
          'rear-left': 0,
          'rear-right': 0,
        },
        drops,
      ),
    ).toBeCloseTo(0, 6);
    expect(tyreDrop(CAR_TYRE.working, CAR_TYRE.load)).toBe(0);
  });
});

describe('the Mark 4 on a bad tyre', () => {
  it('pulls toward a flat front tyre, and toward a flat rear one less', () => {
    const coast = { key: 'on' as const, handbrake: false };
    const straight = drive(rolling(12), coast, 2);
    const left = drive(
      withTyre(rolling(12), 'front-left', (t) => withTyreJob(t, 'deflate')),
      coast,
      2,
    );
    const right = drive(
      withTyre(rolling(12), 'front-right', (t) => withTyreJob(t, 'deflate')),
      coast,
      2,
    );
    const rear = drive(
      withTyre(rolling(12), 'rear-left', (t) => withTyreJob(t, 'deflate')),
      coast,
      2,
    );
    expect(Math.abs(straight.z)).toBeLessThan(0.01);
    // + heading turns left, toward −z.
    expect(left.heading).toBeGreaterThan(0.04);
    expect(left.z).toBeLessThan(-0.3);
    expect(right.z).toBeGreaterThan(0.3);
    expect(rear.z).toBeLessThan(-0.05);
    expect(rear.z).toBeGreaterThan(left.z);
    // It drags: a flat slows it more than four good tyres.
    expect(left.speed).toBeLessThan(straight.speed);
  });

  it('drags far harder once a flat runs on its rim', () => {
    const coast = { key: 'on' as const, handbrake: false, steer: 0 };
    const flat = drive(
      withTyre(rolling(15), 'rear-right', (t) => withTyreJob(t, 'deflate')),
      coast,
      2,
    );
    const rim = drive(
      withTyre(rolling(15), 'rear-right', (t) => withTyreJob(t, 'run-flat')),
      coast,
      2,
    );
    expect(15 - rim.speed).toBeGreaterThan((15 - flat.speed) * 1.5);
  });

  it('pinches a soft tyre on a pothole’s far lip hit at speed, not crawling', () => {
    // A 12 cm steep-sided pothole right across the road, 0.8 m long.
    const pothole = world({
      heightAt: (x) => (x > 10 && x < 10.8 ? -0.12 : 0),
    });
    const soft = (speed: number) =>
      [
        'front-left',
        'front-right',
        'rear-left',
        'rear-right',
      ].reduce<Ambassador>(
        (car, place) =>
          withTyre(car, place as WheelPlace, (t) => ({ ...t, kPa: 100 })),
        rolling(speed),
      );
    const fastSeen: string[] = [];
    const fast = drive(
      soft(22),
      { key: 'on', handbrake: false },
      1,
      pothole,
      fastSeen,
    );
    expect(fastSeen).toContain('tyre-pinch-flat:front-left');
    expect(fast.tyres['front-left'].leak).toBe('pinch');
    const slowSeen: string[] = [];
    const slow = drive(
      soft(2),
      { key: 'on', handbrake: false },
      8,
      pothole,
      slowSeen,
    );
    // Its front wheels (1.24 m ahead of its middle) have climbed out over the far lip.
    expect(slow.x + 1.24).toBeGreaterThan(10.9);
    expect(slowSeen.some((e) => e.startsWith('tyre-pinch'))).toBe(false);
  });

  it('a crash on a corner bends that wheel and bursts its tyre, leaving the others', () => {
    const tree: Obstacle = { kind: 'tree', x: 5, z: -0.7, radius: 0.2 };
    const seen: string[] = [];
    const crashed = drive(
      rolling(12),
      { key: 'on', handbrake: false },
      1.5,
      world({}, [tree]),
      seen,
    );
    expect(crashed.broken).toContain('wheel-front-left');
    expect(crashed.parts['wheel-front-left'].condition).toBeLessThanOrEqual(
      0.5,
    );
    expect(seen).toContain('tyre-blow-out:front-left');
    expect(crashed.tyres['front-left'].kPa).toBeLessThan(10);
    expect(crashed.tyres['front-right'].kPa).toBeCloseTo(CAR_TYRE.working, 0);
  });
});
