import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from './contact/rapier.test-support.js';
import {
  CHETAK,
  kickStart,
  leanFor,
  newScooter,
  SCOOTER_LYING_LEAN,
  scooterGroundLift,
  SCOOTER_IDLE,
  SCOOTER_RPM,
  scooterLight,
  scooterTorque,
  setStand,
  stepScooter,
  tipOver,
  type Scooter,
  type ScooterControls,
  type ScooterGear,
  type ScooterWorld,
} from './scooter.js';

const FLAT: ScooterWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const sure = () => 0;
const STEP = 1 / 60;

/** A rider on it, off its stand, kicked into life (choke out cold), warmed a little. */
function started(scooter: Scooter = newScooter()): Scooter {
  let next = setStand({ ...scooter, rider: true }, false);
  const controls: ScooterControls = { ...SCOOTER_IDLE, choke: true };
  for (let i = 0; i < 6 && next.engine !== 'running'; i += 1)
    next = kickStart(next, controls, sure);
  for (let t = 0; t < 2; t += STEP)
    next = stepScooter(next, controls, STEP, FLAT, sure);
  return next;
}

/** Ride it: slip the clutch away in first, then up the gears at `shiftAt` rpm, full throttle. */
function ride(start: Scooter, seconds: number, steer = 0, shiftAt = 5200) {
  const order: ScooterGear[] = ['1', '2', '3', '4'];
  let scooter = start;
  let gear = 0;
  let clutchIn = 0;
  const speeds: number[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const rpm = scooter.engineSpin * SCOOTER_RPM;
    if (rpm > shiftAt && gear < order.length - 1) {
      gear += 1;
      clutchIn = 0.25;
    }
    clutchIn = Math.max(0, clutchIn - STEP);
    const launching = gear === 0 && scooter.speed < 4;
    const clutch =
      clutchIn > 0
        ? 1
        : launching
          ? Math.max(0, 1 - Math.max(0, rpm - 2500) / 1200)
          : 0;
    scooter = stepScooter(
      scooter,
      {
        ...SCOOTER_IDLE,
        gear: order[gear] ?? '1',
        throttle: 1,
        clutch,
        steer,
      },
      STEP,
      FLAT,
      sure,
    );
    speeds.push(scooter.speed);
  }
  return { scooter, speeds };
}

// Its knocks resolved by the contact world (contact/world.ts) where a test gives it one.
beforeAll(rapierForTests);

describe('the Bajaj Chetak', () => {
  it('knocked into a wall at 25 km/h it throws its rider over the front, hurt, and goes down', () => {
    let scooter: Scooter = { ...started(), speed: 25 / 3.6 };
    const wall = {
      kind: 'wall' as const,
      box: { minX: 3, maxX: 4, minZ: -5, maxZ: 5 },
    };
    const contact = contactForTests('scooter');
    for (let t = 0; t < 1.5; t += STEP)
      scooter = stepScooter(
        scooter,
        { ...SCOOTER_IDLE, throttle: 0.3 },
        STEP,
        { ...FLAT, obstacles: [wall], contact },
        sure,
      );
    expect(scooter.thrown[0]).toBe(true);
    expect(scooter.injuries[0]).not.toBe('none');
    expect(scooter.fallen).toBe(true);
    expect(scooter.broken).toContain('headlamp');
  });

  it('makes about 5.5 kW from its 145 cc two-stroke', () => {
    let best = 0;
    for (let rpm = 2000; rpm <= 6500; rpm += 100)
      best = Math.max(
        best,
        (scooterTorque(rpm, 1) * rpm) / SCOOTER_RPM / 1000 -
          0.0003 * rpm * (rpm / SCOOTER_RPM / 1000),
      );
    expect(best).toBeGreaterThan(4.5);
    expect(best).toBeLessThan(6.5);
  });

  it('kicks into life cold with the choke; choked warm it floods, and tipped on its side a kick clears it', () => {
    const cold = { ...newScooter(), rider: true };
    expect(kickStart(cold, { ...SCOOTER_IDLE, choke: true }, sure).engine).toBe(
      'running',
    );
    expect(kickStart(cold, SCOOTER_IDLE, () => 0.5).engine).toBe('stopped');
    let warm: Scooter = { ...cold, head: 90 };
    for (let i = 0; i < 4; i += 1)
      warm = kickStart(warm, { ...SCOOTER_IDLE, choke: true }, () => 0.99);
    expect(warm.flooded).toBeGreaterThan(0.6);
    expect(kickStart(warm, SCOOTER_IDLE, () => 0.2).engine).toBe('stopped');
    // The trick: tip it over and kick twice; upright again, it starts.
    let tipped = tipOver(warm, true);
    expect(tipped.tipped).toBe(true);
    tipped = kickStart(kickStart(tipped, SCOOTER_IDLE), SCOOTER_IDLE);
    expect(tipped.flooded).toBeLessThan(0.1);
    expect(
      kickStart(tipOver(tipped, false), SCOOTER_IDLE, () => 0.2).engine,
    ).toBe('running');
  });

  it('rides up through four gears to about 80 km/h; two-up it gathers speed slower', () => {
    const solo = ride(started(), 40);
    const top = solo.scooter.speed * 3.6;
    expect(top).toBeGreaterThan(70);
    expect(top).toBeLessThan(92);
    const at = (speeds: readonly number[], seconds: number) =>
      (speeds[Math.round(seconds / STEP)] ?? 0) * 3.6;
    const twoUp = ride(started({ ...newScooter(), pillion: 'astride' }), 40);
    expect(at(twoUp.speeds, 8)).toBeLessThan(at(solo.speeds, 8) - 3);
    // About 12–14 s to 60 km/h solo (rounded, unverified period figure).
    const to60 = solo.speeds.findIndex((v) => v * 3.6 >= 60) * STEP;
    expect(to60).toBeGreaterThan(9);
    expect(to60).toBeLessThan(17);
  });

  it('stops from 50 km/h on both brakes in about 15 m, longer on the rear alone', () => {
    const stop = (front: number, rear: number) => {
      let scooter: Scooter = {
        ...started(),
        speed: 50 / 3.6,
        wheelSpin: 50 / 3.6 / CHETAK.wheelRadius,
      };
      const from = scooter.odometer;
      for (let t = 0; t < 10 && scooter.speed > 0.05; t += STEP)
        scooter = stepScooter(
          scooter,
          { ...SCOOTER_IDLE, front, rear, clutch: 1, gear: '4' },
          STEP,
          FLAT,
          sure,
        );
      return scooter.odometer - from;
    };
    const both = stop(1, 1);
    expect(both).toBeLessThan(20);
    expect(stop(0, 1)).toBeGreaterThan(both * 1.5);
  });

  it('leans into a turn as a single-track vehicle must, a foot down at a stop; left rolling without a rider it falls; on its stand it stands', () => {
    // At speed the bars barely turn: 0.03 rad at 50 km/h is already a firm lean.
    const turning = ride(started(), 8, 0.03).scooter;
    expect(turning.fallen).toBe(false);
    expect(turning.lean).toBeCloseTo(leanFor(turning.speed, 0.03), 1);
    expect(Math.abs(turning.lean)).toBeGreaterThan(0.2);
    // Stopped, ridden: a foot down, upright enough.
    let stopped = started();
    for (let t = 0; t < 2; t += STEP)
      stopped = stepScooter(stopped, SCOOTER_IDLE, STEP, FLAT, sure);
    expect(stopped.fallen).toBe(false);
    expect(Math.abs(stopped.lean)).toBeLessThan(0.15);
    // Nobody on it, rolling: over it goes.
    let alone: Scooter = { ...setStand(newScooter(), false), speed: 1 };
    for (let t = 0; t < 4; t += STEP)
      alone = stepScooter(alone, SCOOTER_IDLE, STEP, FLAT, sure);
    expect(alone.fallen).toBe(true);
    expect(alone.body.dents.length).toBeGreaterThan(0);
    // Toppling over slowly bends nothing.
    expect(alone.bars).toEqual({ twist: 0, left: 0, right: 0 });
    // On its stand: still upright.
    let parked = newScooter();
    for (let t = 0; t < 4; t += STEP)
      parked = stepScooter(parked, SCOOTER_IDLE, STEP, FLAT, sure);
    expect(parked.fallen).toBe(false);
    expect(parked.standDown).toBe(true);
  });

  it('washes out and slides down asking too much of the tyres on wet mud', () => {
    const mud: ScooterWorld = { ...FLAT, groundAt: () => 'mud', wetness: 1 };
    let scooter: Scooter = {
      ...started(),
      speed: 40 / 3.6,
      wheelSpin: 40 / 3.6 / CHETAK.wheelRadius,
    };
    const events: string[] = [];
    for (let t = 0; t < 3 && !scooter.fallen; t += STEP) {
      scooter = stepScooter(
        scooter,
        { ...SCOOTER_IDLE, gear: '3', throttle: 0.3, steer: 0.3 },
        STEP,
        mud,
        sure,
      );
      events.push(...scooter.events);
    }
    expect(events).toContain('washed-out');
    expect(scooter.fallen).toBe(true);
    // Turning left (steer +), it goes down on its left, the inside of the turn, toppling over a moment.
    expect(scooter.fallenTo).toBe(-1);
    expect(scooter.lean).toBeLessThan(SCOOTER_LYING_LEAN * 0.9);
    let down = scooter;
    let landed = Infinity;
    for (let t = 0; t < 2; t += STEP) {
      down = stepScooter(down, SCOOTER_IDLE, STEP, mud, sure);
      if (landed === Infinity && down.lean >= SCOOTER_LYING_LEAN - 1e-6)
        landed = t;
    }
    expect(landed).toBeGreaterThan(0.1);
    expect(landed).toBeLessThan(1);
    expect(down.lean).toBeCloseTo(SCOOTER_LYING_LEAN, 3);
    // It rests on its cowl and legshield's foot, about 45°, the grip's end in the air; nothing below the ground.
    expect(SCOOTER_LYING_LEAN).toBeGreaterThan(0.7);
    expect(SCOOTER_LYING_LEAN).toBeLessThan(0.85);
    expect(scooterGroundLift(down.lean)).toBeLessThan(0.02);
    expect(scooterGroundLift(1.2)).toBeGreaterThan(0.15);
    // Down at 40 km/h: the left grip's end dug in, that arm bent back and the bars twisted round to the left.
    expect(down.bars.left).toBeGreaterThan(0.1);
    expect(down.bars.right).toBe(0);
    expect(down.bars.twist).toBeGreaterThan(0);
    // The same turn gently on dry tar holds.
    const tar = ride(started(), 6, 0.03).scooter;
    expect(tar.fallen).toBe(false);
  });

  it('lights off the magneto only: dark stopped, dim at idle, bright revved', () => {
    expect(scooterLight('ok', 0, false)).toBe(0);
    expect(scooterLight('ok', 1300, true)).toBeLessThan(0.2);
    expect(scooterLight('ok', 4500, true)).toBeGreaterThan(0.9);
    expect(scooterLight('blown', 4500, true)).toBe(0);
  });

  it('runs the main tank dry, runs on reserve, then will not kick dry', () => {
    const revving: ScooterControls = { ...SCOOTER_IDLE, throttle: 0.6 };
    let scooter: Scooter = { ...started(), fuel: CHETAK.reserve + 0.002 };
    const events: string[] = [];
    for (let t = 0; t < 120 && scooter.engine === 'running'; t += STEP) {
      scooter = stepScooter(scooter, revving, STEP, FLAT, sure);
      events.push(...scooter.events);
    }
    expect(events).toContain('out-of-fuel');
    const reserve: ScooterControls = { ...SCOOTER_IDLE, tap: 'reserve' };
    scooter = { ...scooter, fuel: 0.002 };
    for (let i = 0; i < 6 && scooter.engine !== 'running'; i += 1)
      scooter = kickStart(scooter, reserve, sure);
    expect(scooter.engine).toBe('running');
    for (let t = 0; t < 120 && scooter.engine === 'running'; t += STEP)
      scooter = stepScooter(
        scooter,
        { ...reserve, throttle: 0.6 },
        STEP,
        FLAT,
        sure,
      );
    expect(scooter.fuel).toBe(0);
    for (let i = 0; i < 6; i += 1) scooter = kickStart(scooter, reserve, sure);
    expect(scooter.engine).not.toBe('running');
  });
});
