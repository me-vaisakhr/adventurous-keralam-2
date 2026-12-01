import { describe, expect, it } from 'vitest';
import { GRAVITY } from '../plants.js';
import {
  cornerLoads,
  settleSuspension,
  stepSuspension,
  wheelHeights,
  type BodyLoad,
  type SuspensionSpec,
} from './suspension.js';

type C = 'fl' | 'fr' | 'rl' | 'rr';
const CAR: SuspensionSpec<C> = {
  order: ['fl', 'fr', 'rl', 'rr'],
  sprung: 1000,
  unsprung: 32.5,
  pitchInertia: 1500,
  rollInertia: 400,
  centreHeight: 0.58,
  rollCentre: 0.25,
  corners: {
    fl: {
      along: 1.136,
      across: -0.675,
      spring: 15000,
      damper: 1200,
      bump: 0.08,
    },
    fr: {
      along: 1.136,
      across: 0.675,
      spring: 15000,
      damper: 1200,
      bump: 0.08,
    },
    rl: {
      along: -1.334,
      across: -0.675,
      spring: 16000,
      damper: 1300,
      bump: 0.08,
    },
    rr: {
      along: -1.334,
      across: 0.675,
      spring: 16000,
      damper: 1300,
      bump: 0.08,
    },
  },
  restShare: { fl: 0.27, fr: 0.27, rl: 0.23, rr: 0.23 },
};
const FLAT = { fl: 0, fr: 0, rl: 0, rr: 0 };
const loads = (): Record<C, number> => ({ fl: 0, fr: 0, rl: 0, rr: 0 });
const person = (along: number, across: number): BodyLoad => ({
  mass: 70,
  along,
  across,
});

describe('suspension', () => {
  it('balances its rest shares about the centre of mass', () => {
    const moment = CAR.order.reduce(
      (sum, k) => sum + CAR.restShare[k] * CAR.corners[k].along,
      0,
    );
    expect(Math.abs(moment)).toBeLessThan(0.002);
  });

  it('rests level empty, carrying its weight on the wheels', () => {
    const s = settleSuspension(CAR, []);
    expect(s.heave).toBeCloseTo(0, 4);
    expect(s.pitch).toBeCloseTo(0, 3);
    const out = loads();
    cornerLoads(CAR, s, FLAT, out);
    const total = CAR.order.reduce((sum, k) => sum + out[k], 0);
    expect(total).toBeCloseTo((1000 + 4 * 32.5) * GRAVITY, 0);
  });

  it('sags about a centimetre for each person aboard', () => {
    const one = settleSuspension(CAR, [person(0, 0)]);
    expect(-one.heave).toBeGreaterThan(0.008);
    expect(-one.heave).toBeLessThan(0.015);
    const four = settleSuspension(CAR, [
      person(-0.2, 0.35),
      person(-0.2, -0.35),
      person(-1.05, 0.4),
      person(-1.05, -0.4),
    ]);
    expect(four.heave).toBeLessThan(one.heave * 3);
    expect(four.pitch).toBeGreaterThan(0); // people behind the centre of mass: tail down, nose up
  });

  it('leans towards a heavy side', () => {
    const driverOnly = settleSuspension(CAR, [person(-0.2, 0.35)]);
    expect(driverOnly.roll).toBeLessThan(0); // the right side down
  });

  it('settles on uneven ground and stays there', () => {
    const flat = settleSuspension(CAR, [person(0, 0)]);
    const raised = settleSuspension(CAR, [person(0, 0)], {
      fl: 0.1,
      fr: 0.1,
      rl: 0.1,
      rr: 0.1,
    });
    expect(raised.heave).toBeCloseTo(flat.heave + 0.1, 6);
    expect(raised.pitch).toBeCloseTo(flat.pitch, 6);
    // Nose up a slope with the left front wheel on a kerb as well.
    const ground = { fl: 0.25, fr: 0.12, rl: 0, rr: 0 };
    const s = settleSuspension(CAR, [person(0, 0)], ground);
    expect(s.ground).toEqual(ground);
    expect(s.pitch).toBeGreaterThan(flat.pitch);
    const before = { ...s };
    stepSuspension(
      CAR,
      s,
      { loads: [person(0, 0)], ax: 0, ay: 0, ground },
      1,
      loads(),
    );
    expect(s.heave).toBeCloseTo(before.heave, 4);
    expect(s.pitch).toBeCloseTo(before.pitch, 4);
    expect(s.roll).toBeCloseTo(before.roll, 4);
  });

  it('stays settled when stepped with nothing happening', () => {
    const s = settleSuspension(CAR, [person(0, 0)]);
    const before = { ...s };
    stepSuspension(
      CAR,
      s,
      { loads: [person(0, 0)], ax: 0, ay: 0, ground: FLAT },
      1,
      loads(),
    );
    expect(s.heave).toBeCloseTo(before.heave, 4);
    expect(s.pitch).toBeCloseTo(before.pitch, 4);
  });

  it('squats accelerating, dives braking, and leans out of a bend', () => {
    const squat = settleSuspension(CAR, []);
    stepSuspension(
      CAR,
      squat,
      { loads: [], ax: 3, ay: 0, ground: FLAT },
      1.5,
      loads(),
    );
    expect(squat.pitch).toBeGreaterThan(0.005);
    const dive = settleSuspension(CAR, []);
    stepSuspension(
      CAR,
      dive,
      { loads: [], ax: -7, ay: 0, ground: FLAT },
      1.5,
      loads(),
    );
    expect(dive.pitch).toBeLessThan(-0.02);
    // Turning left: the centripetal pull is to the left (ay < 0), so the body rolls out of the bend: the right side down.
    const bend = settleSuspension(CAR, []);
    stepSuspension(
      CAR,
      bend,
      { loads: [], ax: 0, ay: -4, ground: FLAT },
      1.5,
      loads(),
    );
    expect(bend.roll).toBeLessThan(-0.01);
  });

  it('rolls about its roll centre, not the ground: some 2.7° in a 0.4 g bend', () => {
    // Only the centre of mass's height above the roll axis (0.58 − 0.25 m) levers the body over: 1000 kg × 4 m/s² ×
    // 0.33 m against the springs' roll stiffness (Σk·across², about 28 kN·m/rad) settles at −0.047 rad (measured −0.0467).
    const bend = settleSuspension(CAR, []);
    stepSuspension(
      CAR,
      bend,
      { loads: [], ax: 0, ay: -4, ground: FLAT },
      3,
      loads(),
    );
    expect(bend.roll).toBeLessThan(-0.03);
    expect(bend.roll).toBeGreaterThan(-0.07);
    expect(Math.abs(bend.rollV)).toBeLessThan(0.01);
  });

  it('moves more weight onto the rear wheels accelerating', () => {
    const s = settleSuspension(CAR, []);
    const out = loads();
    stepSuspension(CAR, s, { loads: [], ax: 3, ay: 0, ground: FLAT }, 1.5, out);
    expect(out.rl + out.rr).toBeGreaterThan((0.46 * 1000 + 65) * GRAVITY);
  });

  it('rides a bump and settles again, damped', () => {
    const s = settleSuspension(CAR, []);
    const out = loads();
    stepSuspension(
      CAR,
      s,
      { loads: [], ax: 0, ay: 0, ground: { fl: 0.05, fr: 0.05, rl: 0, rr: 0 } },
      0.1,
      out,
    );
    expect(s.heaveV).toBeGreaterThan(0);
    for (let t = 0; t < 6; t += 0.1)
      stepSuspension(
        CAR,
        s,
        { loads: [], ax: 0, ay: 0, ground: FLAT },
        0.1,
        out,
      );
    expect(Math.abs(s.heave)).toBeLessThan(0.002);
    expect(Math.abs(s.heaveV)).toBeLessThan(0.01);
  });

  it('rides a rise in the road the same in one long step as in many short ones', () => {
    // The front wheels climb 0.05 m over 0.1 s: given in one call, the ground ramps across its substeps, so it matches
    // the same climb fed as ten 0.01 s calls (each 0.005 m higher).
    const climb = (fl: number) => ({ fl, fr: fl, rl: 0, rr: 0 });
    const once = settleSuspension(CAR, []);
    stepSuspension(
      CAR,
      once,
      { loads: [], ax: 0, ay: 0, ground: climb(0.05) },
      0.1,
      loads(),
    );
    const many = settleSuspension(CAR, []);
    for (let k = 1; k <= 10; k += 1)
      stepSuspension(
        CAR,
        many,
        { loads: [], ax: 0, ay: 0, ground: climb(0.005 * k) },
        0.01,
        loads(),
      );
    expect(many.heave).toBeGreaterThan(0);
    expect(Math.abs(once.heave - many.heave)).toBeLessThan(
      0.1 * Math.abs(many.heave),
    );
  });

  it('gives the wheel loads of the body as the step leaves it', () => {
    // People climb into the empty body: it starts to sag, and the loads it hands back are those of where it has got
    // to, not of a substep before.
    const s = settleSuspension(CAR, []);
    const out = loads();
    stepSuspension(
      CAR,
      s,
      { loads: [person(-0.1, 0.35)], ax: 0, ay: 0, ground: FLAT },
      0.05,
      out,
    );
    const now = loads();
    cornerLoads(CAR, s, FLAT, now);
    for (const k of CAR.order) expect(out[k]).toBeCloseTo(now[k], 6);
  });

  it('lifts a wheel rather than pulling it down', () => {
    const s = settleSuspension(CAR, []);
    const out = loads();
    stepSuspension(
      CAR,
      s,
      { loads: [], ax: 0, ay: 0, ground: { fl: -0.3, fr: 0, rl: 0, rr: 0 } },
      0.02,
      out,
    );
    // The ground fell away further than the spring extends: the wheel hangs off it, pressing nothing, above the ground.
    expect(out.fl).toBe(0);
    const wheels = loads();
    wheelHeights(CAR, s, wheels);
    expect(wheels.fl).toBeGreaterThan(-0.3);
    expect(wheels.fr).toBe(0);
  });

  it('sags on a broken spring and keeps bouncing without a damper', () => {
    const broken = {
      fl: { spring: 0.25, damper: 1 },
      fr: { spring: 1, damper: 1 },
      rl: { spring: 1, damper: 1 },
      rr: { spring: 1, damper: 1 },
    };
    const s = settleSuspension(CAR, []);
    const out = loads();
    for (let t = 0; t < 4; t += 0.1)
      stepSuspension(
        CAR,
        s,
        { loads: [], ax: 0, ay: 0, ground: FLAT, condition: broken },
        0.1,
        out,
      );
    // The front left corner sags; across is + right and roll + is right side up, so the left side down is roll +.
    expect(s.roll).toBeGreaterThan(0.01);
    const noDampers = {
      fl: { spring: 1, damper: 0.1 },
      fr: { spring: 1, damper: 0.1 },
      rl: { spring: 1, damper: 0.1 },
      rr: { spring: 1, damper: 0.1 },
    };
    const bouncy = settleSuspension(CAR, []);
    const damped = settleSuspension(CAR, []);
    const bump = { fl: 0.05, fr: 0.05, rl: 0, rr: 0 };
    stepSuspension(
      CAR,
      bouncy,
      { loads: [], ax: 0, ay: 0, ground: bump, condition: noDampers },
      0.1,
      out,
    );
    stepSuspension(
      CAR,
      damped,
      { loads: [], ax: 0, ay: 0, ground: bump },
      0.1,
      out,
    );
    for (let t = 0; t < 3; t += 0.1) {
      stepSuspension(
        CAR,
        bouncy,
        { loads: [], ax: 0, ay: 0, ground: FLAT, condition: noDampers },
        0.1,
        out,
      );
      stepSuspension(
        CAR,
        damped,
        { loads: [], ax: 0, ay: 0, ground: FLAT },
        0.1,
        out,
      );
    }
    expect(Math.abs(bouncy.heaveV) + Math.abs(bouncy.pitchV)).toBeGreaterThan(
      Math.abs(damped.heaveV) + Math.abs(damped.pitchV),
    );
  });
});
