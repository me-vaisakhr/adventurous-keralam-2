import { describe, expect, it } from 'vitest';
import {
  AUTO,
  AUTO_IDLE,
  autoFriction,
  autoTorque,
  newAutorickshaw,
  pullStart,
  stepAutorickshaw,
  type AutoGear,
} from './autorickshaw.js';
import { curvePeaks, type EngineSpec } from './engine-curve.js';
import { jeepFriction, jeepTorque, CJ500D } from './jeep.js';
import { RPM } from './vehicle/units.js';
import {
  BULLET,
  BULLET_IDLE,
  bulletFriction,
  bulletTorque,
  kickBullet,
  newBullet,
  nudgeKick,
  setBulletStand,
  stepBullet,
  tickle,
  type BulletGear,
} from './motorcycle.js';
import {
  CHETAK,
  kickStart,
  newScooter,
  SCOOTER_IDLE,
  scooterFriction,
  scooterTorque,
  setStand,
  stepScooter,
  type ScooterGear,
} from './scooter.js';

/**
 * Every engined vehicle against its published figures (rounded, unverified
 * period figures, recorded in each one's art/records file): its net
 * full-throttle torque and power at their rpm, and, through its gearing,
 * mass and drag, its top speed and acceleration. The Ambassador Mark 4's
 * are checked on the vehicle framework (vehicle/specs/ambassador-mk4.test.ts
 * and vehicle/ambassador.test.ts).
 */

const FLAT = {
  groundAt: () => 'tar' as const,
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const STEP = 1 / 60;
const sure = () => 0;

function expectSpec(
  name: string,
  spec: EngineSpec,
  net: (rpm: number) => number,
) {
  const found = curvePeaks(net, spec.idle, spec.redline);
  expect(found.torque.nm, `${name} torque`).toBeCloseTo(spec.torque.nm, 0);
  expect(
    Math.abs(found.torque.rpm - spec.torque.rpm),
    `${name} torque rpm`,
  ).toBeLessThan(150);
  expect(found.power.kw / spec.power.kw, `${name} power`).toBeGreaterThan(0.98);
  expect(found.power.kw / spec.power.kw, `${name} power`).toBeLessThan(1.02);
  expect(
    Math.abs(found.power.rpm - spec.power.rpm),
    `${name} power rpm`,
  ).toBeLessThan(150);
}

/** Full throttle up the gears from a standing start: top speed and the times to 60 and 100 km/h. */
function sprint<S extends { speed: number; engineSpin: number }>(
  start: S,
  step: (s: S, gear: string, clutch: number) => S,
  gears: readonly string[],
  ratioOf: (gear: string) => number,
  radius: number,
  shiftAt: number,
  launchRpm: number,
  seconds: number,
) {
  let now = start;
  let gear = 0;
  let clutchIn = 0;
  let top = 0;
  let to60 = Infinity;
  let to100 = Infinity;
  for (let t = 0; t < seconds; t += STEP) {
    const rpm = now.engineSpin * RPM;
    if (rpm > shiftAt && gear < gears.length - 1 && clutchIn <= 0) {
      gear += 1;
      clutchIn = 0.3;
    }
    clutchIn -= STEP;
    const locked = (now.speed / radius) * ratioOf(gears[gear] ?? '1') * RPM;
    const launching = gear === 0 && locked < launchRpm;
    const clutch =
      clutchIn > 0
        ? 1
        : launching
          ? Math.max(0, Math.min(1, 1 - Math.max(0, rpm - launchRpm) / 900))
          : 0;
    now = step(now, gears[gear] ?? '1', clutch);
    const kmh = now.speed * 3.6;
    top = Math.max(top, kmh);
    if (to60 === Infinity && kmh >= 60) to60 = t;
    if (to100 === Infinity && kmh >= 100) to100 = t;
  }
  return { top, to60, to100 };
}

describe('every engine to its spec', () => {
  it('the autorickshaw (Bajaj RE, 145 cc two-stroke): 17 N·m at 3500, 7.6 kW at 5000; about 52 km/h', () => {
    expectSpec(
      'auto',
      AUTO.engine.spec,
      (r) => autoTorque(r, 1) - autoFriction(r),
    );
    let auto = newAutorickshaw({ x: 0, z: 0, heading: 0 });
    for (let i = 0; i < 8 && auto.engine !== 'running'; i += 1)
      auto = pullStart(auto, { ...AUTO_IDLE, choke: true }, sure);
    for (let t = 0; t < 2; t += STEP)
      auto = stepAutorickshaw(
        auto,
        { ...AUTO_IDLE, choke: true },
        STEP,
        FLAT,
        sure,
      );
    const run = sprint(
      auto,
      (s, gear, clutch) =>
        stepAutorickshaw(
          s,
          {
            ...AUTO_IDLE,
            parked: false,
            gear: gear as AutoGear,
            clutch,
            throttle: 1,
          },
          STEP,
          FLAT,
          sure,
        ),
      ['1', '2', '3', '4'],
      (gear) => (AUTO.gears[gear as AutoGear] ?? 1) * AUTO.final,
      AUTO.wheelRadius,
      4800,
      2800,
      60,
    );
    expect(run.top).toBeGreaterThan(49);
    expect(run.top).toBeLessThan(55);
  });

  it('the Chetak (145 cc two-stroke): 10.8 N·m at 3500, 5.6 kW at 5500; about 85 km/h', () => {
    expectSpec(
      'chetak',
      CHETAK.engine.spec,
      (r) => scooterTorque(r, 1) - scooterFriction(r),
    );
    let scooter = setStand({ ...newScooter(), rider: true }, false);
    for (let i = 0; i < 6 && scooter.engine !== 'running'; i += 1)
      scooter = kickStart(scooter, { ...SCOOTER_IDLE, choke: true }, sure);
    for (let t = 0; t < 2; t += STEP)
      scooter = stepScooter(
        scooter,
        { ...SCOOTER_IDLE, choke: true },
        STEP,
        FLAT,
        sure,
      );
    const run = sprint(
      scooter,
      (s, gear, clutch) =>
        stepScooter(
          s,
          { ...SCOOTER_IDLE, gear: gear as ScooterGear, clutch, throttle: 1 },
          STEP,
          FLAT,
          sure,
        ),
      ['1', '2', '3', '4'],
      (gear) => CHETAK.gears[gear as ScooterGear],
      CHETAK.wheelRadius,
      5600,
      2500,
      60,
    );
    expect(run.top).toBeGreaterThan(78);
    expect(run.top).toBeLessThan(88);
  });

  it('the Bullet 350 (346 cc four-stroke): 32 N·m at 3000, 13.4 kW (18 hp) at 5000; about 110 km/h', () => {
    expectSpec(
      'bullet',
      BULLET.engine.spec,
      (r) => bulletTorque(r, 1) - bulletFriction(r),
    );
    const on = { ...BULLET_IDLE, ignition: 'on' as const };
    let bullet = setBulletStand({ ...newBullet(), rider: true }, 'up');
    bullet = tickle(tickle(bullet, on), on);
    for (let i = 0; i < 4 && bullet.crank < 0.75; i += 1)
      bullet = nudgeKick(bullet, on);
    bullet = kickBullet(
      nudgeKick(bullet, { ...on, decompressor: true }),
      on,
      sure,
    );
    for (let t = 0; t < 2; t += STEP)
      bullet = stepBullet(bullet, on, STEP, FLAT, sure);
    const run = sprint(
      bullet,
      (s, gear, clutch) =>
        stepBullet(
          s,
          { ...on, gear: gear as BulletGear, clutch, throttle: 1 },
          STEP,
          FLAT,
          sure,
        ),
      ['1', '2', '3', '4'],
      (gear) => BULLET.gears[gear as BulletGear],
      BULLET.wheelRadius,
      5500,
      1600,
      60,
    );
    expect(run.top).toBeGreaterThan(105);
    expect(run.top).toBeLessThan(115);
  });

  it('the Mahindra CJ 500 D (XDP 4.90 diesel): 121 N·m at 2500, 46 kW (62 hp) at 4500 (its run checked in jeep.test.ts)', () => {
    expectSpec(
      'jeep',
      CJ500D.engine.spec,
      (r) => jeepTorque(r, 1) - jeepFriction(r),
    );
  });
});
