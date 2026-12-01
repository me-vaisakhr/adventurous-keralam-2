import { describe, expect, it } from 'vitest';
import {
  IDLE_BICYCLE,
  newBicycle,
  stepBicycle,
  type BicycleWorld,
} from './bicycle.js';
import {
  BULLET_IDLE,
  newBullet,
  setBulletStand,
  stepBullet,
  type BulletWorld,
} from './motorcycle.js';
import {
  newScooter,
  SCOOTER_IDLE,
  setStand,
  stepScooter,
  type ScooterWorld,
} from './scooter.js';
import { WALK_BACK, walkBackForce } from './walk-back.js';

const STEP = 1 / 60;
const FLAT = {
  groundAt: () => 'tar' as const,
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
} satisfies ScooterWorld & BulletWorld;

describe('walking a two-wheeler back', () => {
  it('pushes back from a stop, easing off at a walking pace, not at speed', () => {
    expect(walkBackForce(1, 0)).toBe(-WALK_BACK.push);
    expect(walkBackForce(1, -WALK_BACK.pace)).toBeCloseTo(0, 6);
    expect(walkBackForce(1, 5)).toBe(0);
    expect(walkBackForce(0, 0)).toBe(0);
  });

  it('walks the scooter back in neutral; in gear with the clutch out it will not roll', () => {
    const ridden = setStand({ ...newScooter(), rider: true }, false);
    let free = ridden;
    let geared = ridden;
    for (let t = 0; t < 4; t += STEP) {
      free = stepScooter(free, { ...SCOOTER_IDLE, walkBack: 1 }, STEP, FLAT);
      geared = stepScooter(
        geared,
        { ...SCOOTER_IDLE, gear: '1', walkBack: 1 },
        STEP,
        FLAT,
      );
    }
    expect(free.speed).toBeLessThan(-0.4);
    expect(free.speed).toBeGreaterThan(-WALK_BACK.pace - 0.05);
    expect(free.fallen).toBe(false);
    expect(Math.abs(geared.speed)).toBeLessThan(0.1);
    // With the clutch in, it rolls back in gear too.
    let clutched = ridden;
    for (let t = 0; t < 4; t += STEP)
      clutched = stepScooter(
        clutched,
        { ...SCOOTER_IDLE, gear: '1', clutch: 1, walkBack: 1 },
        STEP,
        FLAT,
      );
    expect(clutched.speed).toBeLessThan(-0.4);
  });

  it('walks the Bullet back, slower to get going for its weight; not on its centre stand', () => {
    const ridden = setBulletStand({ ...newBullet(), rider: true }, 'up');
    let bullet = ridden;
    let after1 = 0;
    for (let t = 0; t < 4; t += STEP) {
      bullet = stepBullet(bullet, { ...BULLET_IDLE, walkBack: 1 }, STEP, FLAT);
      if (Math.abs(t - 1) < STEP / 2) after1 = bullet.speed;
    }
    expect(bullet.speed).toBeLessThan(-0.4);
    expect(bullet.fallen).toBe(false);
    expect(after1).toBeLessThan(0);
    let parked = { ...newBullet(), rider: true };
    for (let t = 0; t < 2; t += STEP)
      parked = stepBullet(parked, { ...BULLET_IDLE, walkBack: 1 }, STEP, FLAT);
    expect(parked.speed).toBe(0);
  });

  it('walks the bicycle back astride (its freewheel lets it)', () => {
    const tar: BicycleWorld = { ground: () => 'tar', grade: 0, wetness: 0 };
    let bike = { ...newBicycle(), standDown: false };
    const controls = {
      ...IDLE_BICYCLE,
      riding: 'ridden' as const,
      cadence: 0,
      walkBack: 1,
    };
    for (let t = 0; t < 3; t += STEP)
      bike = stepBicycle(bike, controls, tar, STEP, () => 0.99).bike;
    expect(bike.speed).toBeLessThan(-0.4);
    // Without the feet, it stays put at a stop.
    let still = { ...newBicycle(), standDown: false };
    for (let t = 0; t < 3; t += STEP)
      still = stepBicycle(
        still,
        { ...controls, walkBack: 0 },
        tar,
        STEP,
        () => 0.99,
      ).bike;
    expect(Math.abs(still.speed)).toBeLessThan(0.05);
  });

  it('holds still on a slope in gear with the engine off (the tyre grips, compression holds); in neutral it rolls', () => {
    const downhill = { ...FLAT, grade: -0.12 };
    const ridden = setStand({ ...newScooter(), rider: true }, false);
    let geared = ridden;
    let loose = ridden;
    for (let t = 0; t < 5; t += STEP) {
      geared = stepScooter(
        geared,
        { ...SCOOTER_IDLE, gear: '1' },
        STEP,
        downhill,
      );
      loose = stepScooter(loose, SCOOTER_IDLE, STEP, downhill);
    }
    expect(Math.abs(geared.speed)).toBeLessThan(0.005);
    expect(Math.hypot(geared.x - ridden.x, geared.z - ridden.z)).toBeLessThan(
      0.02,
    );
    expect(loose.speed).toBeGreaterThan(0.5);
    const bullet = setBulletStand({ ...newBullet(), rider: true }, 'up');
    let held = bullet;
    for (let t = 0; t < 5; t += STEP)
      held = stepBullet(held, { ...BULLET_IDLE, gear: '1' }, STEP, downhill);
    expect(Math.hypot(held.x - bullet.x, held.z - bullet.z)).toBeLessThan(0.02);
  });
});
