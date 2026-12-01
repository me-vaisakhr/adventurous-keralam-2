import { describe, expect, it } from 'vitest';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
} from './ambassador.js';
import { placeOnGround, slopeSine } from './ambassador-ground.js';
import { GRAVITY } from '../plants.js';

/** A 20 % grade rising toward +x, or level ground. */
const world = (grade: number): AmbassadorWorld => ({
  groundAt: () => 'tar',
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles: [],
  heightAt: (x) => grade * x,
});
const drive = (
  car: Ambassador,
  input: Partial<AmbassadorInput>,
  seconds: number,
  where: AmbassadorWorld,
): Ambassador => {
  let now = car;
  const set = { ...IDLE_INPUT, ...input };
  for (let t = 0; t < seconds; t += 1 / 60)
    now = stepAmbassador(now, set, 1 / 60, where);
  return now;
};
/** Set down on the slope facing up it (heading 0 runs toward +x), at `speed`. */
const onSlope = (grade: number, speed = 0): Ambassador => {
  const car = placeOnGround(
    newAmbassador({ x: 0, z: 0, heading: 0 }),
    world(grade),
  );
  return { ...car, speed, wheelSpin: speed / 0.33 };
};

describe('the Ambassador on a slope', () => {
  it('reads the slope from the ground under its wheels', () => {
    const car = onSlope(0.2);
    expect(slopeSine(car.suspension.ground)).toBeCloseTo(
      0.2 / Math.hypot(1, 0.2),
      3,
    );
  });

  it('rolls back down a 20% hill in neutral with the handbrake off', () => {
    const car = drive(onSlope(0.2), { handbrake: false }, 2, world(0.2));
    expect(car.speed).toBeLessThan(-1);
    expect(car.x).toBeLessThan(-1);
  });

  it('is held on a 20% hill by the handbrake, and by the footbrake', () => {
    const handbrake = drive(onSlope(0.2), { handbrake: true }, 3, world(0.2));
    expect(Math.abs(handbrake.x)).toBeLessThan(0.01);
    expect(handbrake.speed).toBe(0);
    const footbrake = drive(
      onSlope(0.2),
      { handbrake: false, brake: 1 },
      3,
      world(0.2),
    );
    expect(Math.abs(footbrake.x)).toBeLessThan(0.01);
  });

  it('stands still on level ground with the handbrake off', () => {
    const car = drive(onSlope(0), { handbrake: false }, 3, world(0));
    expect(car.x).toBe(0);
    expect(car.speed).toBe(0);
  });

  it('coasting up a 20% hill slows by about g × the slope’s sine more than on the level', () => {
    const up = drive(onSlope(0.2, 10), { handbrake: false }, 1, world(0.2));
    const level = drive(onSlope(0, 10), { handbrake: false }, 1, world(0));
    const extra = level.speed - up.speed;
    expect(extra).toBeGreaterThan(
      0.9 * GRAVITY * slopeSine(onSlope(0.2).suspension.ground),
    );
    expect(extra).toBeLessThan(
      1.1 * GRAVITY * slopeSine(onSlope(0.2).suspension.ground),
    );
  });
});
