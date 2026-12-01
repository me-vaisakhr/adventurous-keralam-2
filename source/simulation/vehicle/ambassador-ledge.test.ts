import { describe, expect, it } from 'vitest';
import { GRAVITY } from '../plants.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorWorld,
} from './ambassador.js';
import { placeOnGround } from './ambassador-ground.js';
import {
  AMBASSADOR_MK4,
  AMBASSADOR_MK4_SUSPENSION as SUSPENSION,
} from './specs/ambassador-mk4.js';
import {
  LEAN_MOST,
  settleSuspension,
  stepSuspension,
  type Suspension,
} from './suspension.js';

/**
 * Steps, ledges and banks under the Mark 4's wheels (suspension.ts's solid bottoming and lean hold; four-wheel.ts's
 * faces, bumpers and the ground's work): a step it cannot roll up stops it with a knock, one it can it climbs; a corner
 * dropped onto the ground bottoms without bouncing back; the ground's rises never add to its energy.
 */
const world = (
  heightAt: (x: number, z: number) => number,
): AmbassadorWorld => ({
  groundAt: () => 'tar',
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles: [],
  heightAt,
});
const rolling = (kmh: number, where: AmbassadorWorld): Ambassador => {
  const car = placeOnGround(newAmbassador({ x: 0, z: 0, heading: 0 }), where);
  return {
    ...car,
    speed: kmh / 3.6,
    wheelSpin: kmh / 3.6 / AMBASSADOR_MK4.wheelRadius,
  };
};
const drive = (car: Ambassador, seconds: number, where: AmbassadorWorld) => {
  let now = car;
  const seen: string[] = [];
  let highest = -Infinity;
  for (let t = 0; t < seconds; t += 1 / 60) {
    now = stepAmbassador(
      now,
      { ...IDLE_INPUT, handbrake: false },
      1 / 60,
      where,
    );
    seen.push(...now.events);
    highest = Math.max(highest, now.suspension.heave);
  }
  return { car: now, seen, highest };
};

/** The body's energy on its springs (J): its heave, pitch and roll's motion and its height (the springs left out). */
const bodyEnergy = (s: Suspension<string>): number =>
  0.5 * SUSPENSION.sprung * s.heaveV ** 2 +
  0.5 * SUSPENSION.pitchInertia * s.pitchV ** 2 +
  0.5 * SUSPENSION.rollInertia * s.rollV ** 2 +
  SUSPENSION.sprung * GRAVITY * s.heave;

describe('the Mark 4 at a step, a ledge and a bank', () => {
  it('is stopped with a knock by a ledge taller than its wheels can climb, not thrown up it', () => {
    // A 60 cm ledge (an embankment road's edge) across its way 6 m on.
    const ledge = world((x) => (x > 6 ? 0.6 : 0));
    for (const kmh of [10, 30, 45, 60]) {
      const { car, seen, highest } = drive(rolling(kmh, ledge), 2, ledge);
      const label = `${kmh} km/h`;
      expect(
        seen.some((e) => e.startsWith('hit-bank:')),
        label,
      ).toBe(true);
      // Its front wheels (1.24 m ahead of its middle) stopped against the face, short of it.
      expect(car.x + 1.24, label).toBeLessThan(6.05);
      expect(Math.abs(car.speed), label).toBeLessThan(1);
      // Never lifted onto it: the body stays down at the foot.
      expect(highest, label).toBeLessThan(0.1);
      expect(Math.abs(car.suspension.pitch), label).toBeLessThan(0.2);
    }
  });

  it('climbs a 15 cm kerb without a knock, slowed by lifting itself onto it', () => {
    const kerb = world((x) => (x > 6 ? 0.15 : 0));
    for (const kmh of [20, 45]) {
      const { car, seen } = drive(rolling(kmh, kerb), 3, kerb);
      const label = `${kmh} km/h`;
      expect(
        seen.some((e) => e.startsWith('hit-bank:')),
        label,
      ).toBe(false);
      expect(car.x - 2.47, label).toBeGreaterThan(6);
      // Lifting 1.1 t 15 cm takes its share of the speed (with what the springs and dampers spend).
      const flat = drive(
        rolling(
          kmh,
          world(() => 0),
        ),
        3,
        world(() => 0),
      ).car;
      expect(car.speed, label).toBeLessThan(flat.speed - 0.05);
    }
  });

  it('ploughs its bumper into a bank steeper than its nose clears and stops there', () => {
    // A 35° bank rising from 6 m on.
    const bank = world((x) => Math.max(0, (x - 6) * 0.7));
    const { car, seen, highest } = drive(rolling(40, bank), 2, bank);
    expect(seen.some((e) => e.startsWith('hit-bank:'))).toBe(true);
    expect(Math.abs(car.speed)).toBeLessThan(1);
    // Its front wheels a little way up the foot of the bank, not launched off it.
    expect(highest).toBeLessThan(0.6);
    expect(Math.abs(car.suspension.pitch)).toBeLessThan(0.6);
  });

  it('keeps going over a gentle hill’s foot (20%) with no knock', () => {
    const hill = world((x) => Math.max(0, (x - 6) * 0.2));
    const { seen } = drive(rolling(45, hill), 2, hill);
    expect(seen.some((e) => e.startsWith('hit-bank:'))).toBe(false);
  });

  it('bottoms a corner dropped onto the ground: however hard, it springs back no faster than its rubber throws it', () => {
    // The body falling, rolling onto its right side, onto the right front wheel alone: the others' ground far below.
    const ground = {
      'front-left': -2,
      'front-right': 0,
      'rear-left': -2,
      'rear-right': -2,
    };
    const c = SUSPENSION.corners['front-right'];
    for (const falling of [8, 10, 12, 15]) {
      const s = settleSuspension(SUSPENSION, []);
      s.ground = { ...ground };
      s.heave = 0.2;
      s.heaveV = -falling;
      s.rollV = -0.5;
      const before = bodyEnergy(s);
      const loads = { ...ground };
      let rebound = 0;
      for (let t = 0; t < 0.8; t += 1 / 240) {
        stepSuspension(
          SUSPENSION,
          s,
          { loads: [], ax: 0, ay: 0, ground },
          1 / 240,
          loads,
        );
        rebound = Math.max(
          rebound,
          s.heaveV + c.along * s.pitchV + c.across * s.rollV,
        );
      }
      const label = `${falling} m/s`;
      // Squeezed solid past its stop's rubber, the rest of the fall is stopped dead: what it stored is all that comes
      // back (about 3.5 m/s at that corner, whatever the fall; it grew with the fall before, 5.2 m/s from 12 m/s).
      expect(rebound, label).toBeLessThan(3.6);
      expect(bodyEnergy(s), label).toBeLessThan(before);
      expect(Math.abs(s.pitch), label).toBeLessThanOrEqual(LEAN_MOST);
      expect(Math.abs(s.roll), label).toBeLessThanOrEqual(LEAN_MOST);
    }
  });
});
