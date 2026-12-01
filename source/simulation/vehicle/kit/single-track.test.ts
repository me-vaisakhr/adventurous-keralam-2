import { describe, expect, it } from 'vitest';
import { GRAVITY } from '../../plants.js';
import { AMBASSADOR_MK4_HANDLING } from '../specs/ambassador-mk4.js';
import {
  newSingleTrackTurn,
  sideslipOf,
  stepSingleTrack,
  steadySteer,
  understeerOf,
  type SingleTrackBody,
} from './single-track.js';

/** A Mark 4–like car: 1200 kg, its centre of mass 1.136 m behind the front axle and 1.334 m ahead of the rear, dry tar. */
const FIGURES = AMBASSADOR_MK4_HANDLING;
const MASS = 1200;
const AHEAD = 1.136;
const BEHIND = 1.334;
const WHEELBASE = AHEAD + BEHIND;
const GRIP = 0.8;
const DT = 1 / 2400;

interface Run extends SingleTrackBody {
  speed: number;
  heading: number;
  x: number;
  z: number;
  lateral: number;
  wide: boolean;
}

/** Drives the single track alone for `seconds` at `steer`, its speed changed only by the turn's own drag. */
function run(
  speed: number,
  steer: number,
  seconds: number,
  locked: { front?: number; rear?: number } = {},
  start: Partial<Run> = {},
): Run {
  const car: Run = {
    speed,
    heading: 0,
    x: 0,
    z: 0,
    sideSpeed: 0,
    yawRate: 0,
    lateral: 0,
    wide: false,
    ...start,
  };
  const turn = newSingleTrackTurn();
  turn.mass = MASS;
  turn.ahead = AHEAD;
  turn.behind = BEHIND;
  turn.front.load = (MASS * GRAVITY * BEHIND) / WHEELBASE;
  turn.rear.load = (MASS * GRAVITY * AHEAD) / WHEELBASE;
  turn.front.grip = GRIP;
  turn.rear.grip = GRIP;
  turn.front.sliding = locked.front ?? 0;
  turn.rear.sliding = locked.rear ?? 0;
  for (let t = 0; t < seconds; t += DT) {
    turn.speed = car.speed;
    turn.steer = steer;
    stepSingleTrack(FIGURES, car, turn, DT);
    car.speed += turn.along * DT;
    car.heading += car.yawRate * DT;
    const cos = Math.cos(car.heading);
    const sin = Math.sin(car.heading);
    car.x += (cos * car.speed - sin * car.sideSpeed) * DT;
    car.z -= (sin * car.speed + cos * car.sideSpeed) * DT;
    car.lateral = turn.lateral;
    car.wide = turn.wide;
  }
  return car;
}

const DEGREE = Math.PI / 180;

describe('the single track', () => {
  it('holds a steady 0.4 g turn at 18 m/s with its nose a couple of degrees into the turn, the wheels turned well past the bicycle’s angle', () => {
    const pull = 0.4 * GRAVITY;
    const steer = steadySteer(FIGURES, WHEELBASE, 18, pull, 0.6, GRIP);
    const bicycle = Math.atan((pull * WHEELBASE) / (18 * 18));
    expect(steer).toBeGreaterThan(bicycle * 1.8);
    // Settled into the turn (slowed a little by the front tyres' drag).
    const car = run(18, steer, 4);
    expect(car.lateral / GRAVITY).toBeGreaterThan(0.33);
    // Turning left, its way is to the right of its heading: a negative sideslip, 1–4°.
    const slip = sideslipOf(car);
    expect(slip).toBeLessThan(-1 * DEGREE);
    expect(slip).toBeGreaterThan(-4 * DEGREE);
    expect(car.yawRate).toBeGreaterThan(0);
    // Mild understeer: a front tyre's slip over the rear's, a few degrees of wheel a g.
    expect(understeerOf(FIGURES) * GRAVITY).toBeGreaterThan(2 * DEGREE);
    expect(understeerOf(FIGURES) * GRAVITY).toBeLessThan(6 * DEGREE);
  });

  it('turns slowly at full lock on the bicycle’s circle, its rear axle rolling where it points (within a tenth of the old turn about its middle)', () => {
    const lock = 0.6;
    const car = run(0.8, lock, 30);
    // The middle's circle about the turn's centre: the rear axle's radius and half the wheelbase across it.
    const rearRadius = WHEELBASE / Math.tan(lock);
    expect(car.yawRate).toBeCloseTo(0.8 / rearRadius, 3);
    const middle = Math.hypot(rearRadius, WHEELBASE / 2);
    expect(middle / rearRadius).toBeLessThan(1.1);
    expect(car.sideSpeed).toBeCloseTo(BEHIND * car.yawRate, 6);
  });

  it('reversing with the wheels turned left swings its heading to the right, slowly and at speed', () => {
    expect(run(-1, 0.4, 2).yawRate).toBeLessThan(0);
    const fast = run(-5, 0.2, 2);
    expect(fast.yawRate).toBeLessThan(0);
    expect(Number.isFinite(fast.sideSpeed)).toBe(true);
  });

  it('barely steers on locked front wheels', () => {
    const rolling = run(15, 0.1, 0.5);
    const locked = run(15, 0.1, 0.5, { front: 0.85 });
    expect(Math.abs(locked.yawRate)).toBeLessThan(
      Math.abs(rolling.yawRate) * 0.25,
    );
  });

  it('lets the tail step out on locked rear wheels at speed: the sideslip grows past any steady turn’s', () => {
    const settled = run(15, 0.05, 1);
    const sliding = run(15, 0.05, 1.2, { rear: 1 }, settled);
    expect(Math.abs(sideslipOf(settled))).toBeLessThan(3 * DEGREE);
    expect(Math.abs(sideslipOf(sliding))).toBeGreaterThan(15 * DEGREE);
  });

  it('runs wide past the front tyres’ grip, its pull held near what they grip', () => {
    const car = run(18, 0.5, 2);
    expect(car.wide).toBe(true);
    expect(Math.abs(car.lateral)).toBeLessThan(GRIP * GRAVITY * 1.1);
  });

  it('stands still with nothing turning and nothing NaN at zero speed, the wheels at full lock', () => {
    const car = run(0, 0.6, 1, {}, { sideSpeed: 0.3, yawRate: 0.2 });
    expect(car.yawRate).toBe(0);
    expect(car.sideSpeed).toBe(0);
    expect(car.lateral).toBe(0);
    expect(sideslipOf(car)).toBe(0);
  });

  it('gains no speed in a turn: the tyres’ slip only takes energy', () => {
    for (const steer of [0.03, 0.08, 0.3]) {
      const before = 18;
      let car = run(before, steer, 0.05);
      let energy = car.speed ** 2 + car.sideSpeed ** 2;
      expect(energy).toBeLessThanOrEqual(before * before + 1e-6);
      for (let k = 0; k < 40; k += 1) {
        car = run(car.speed, steer, 0.05, {}, car);
        const now = car.speed ** 2 + car.sideSpeed ** 2;
        expect(now).toBeLessThanOrEqual(energy + 1e-6);
        energy = now;
      }
    }
  });

  it('caps the steer at speed to the steady turn’s, and the full lock slowly', () => {
    expect(steadySteer(FIGURES, WHEELBASE, 2, 0.45 * GRAVITY, 0.6, GRIP)).toBe(
      0.6,
    );
    const fast = steadySteer(FIGURES, WHEELBASE, 18, 0.45 * GRAVITY, 0.6, GRIP);
    expect(fast).toBeGreaterThan(3 * DEGREE);
    expect(fast).toBeLessThan(0.2);
    // On a slippery road the pull asked is held short of what the tyres grip: never the full lock at speed.
    const wet = steadySteer(FIGURES, WHEELBASE, 18, 0.45 * GRAVITY, 0.6, 0.3);
    expect(wet).toBeLessThan(0.3);
  });

  it('stopped, scrubs off a blow’s spin and shove at its grip over a moment, not at once', () => {
    // A blow at a corner (kit/crash.ts) leaves it spinning at 1.5 rad/s and sliding sideways at 2 m/s.
    const shoved = { sideSpeed: 2, yawRate: 1.5 };
    const soon = run(0, 0, 0.05, {}, shoved);
    expect(soon.yawRate).toBeGreaterThan(1);
    expect(soon.sideSpeed).toBeGreaterThan(1.5);
    // About μg: 2 m/s is gone in about a quarter of a second, the spin within half a second; it turned on the way.
    const later = run(0, 0, 0.6, {}, shoved);
    expect(later.yawRate).toBeCloseTo(0, 6);
    expect(later.sideSpeed).toBeCloseTo(0, 6);
    expect(later.heading).toBeGreaterThan(0.1);
  });
});
