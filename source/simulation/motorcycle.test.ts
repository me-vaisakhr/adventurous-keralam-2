import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from './contact/rapier.test-support.js';
import {
  BULLET,
  BULLET_IDLE,
  BULLET_LYING_LEAN,
  BULLET_RPM,
  bulletFriction,
  bulletGroundLift,
  bulletLeanFor,
  bulletTorque,
  kickBullet,
  newBullet,
  nudgeKick,
  pedalGear,
  setBulletStand,
  stepBullet,
  tickle,
  type Bullet,
  type BulletControls,
  type BulletGear,
  type BulletWorld,
} from './motorcycle.js';

const FLAT: BulletWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const sure = () => 0;
const STEP = 1 / 60;
const ON: BulletControls = { ...BULLET_IDLE, ignition: 'on' };

/** The ritual: tickle, find compression, ease past it on the decompressor, one full kick. */
function ritual(bullet: Bullet, controls: BulletControls = ON): Bullet {
  let next = tickle(tickle(bullet, controls), controls);
  for (let i = 0; i < 4 && next.crank < 0.75; i += 1)
    next = nudgeKick(next, controls);
  next = nudgeKick(next, { ...controls, decompressor: true });
  return kickBullet(next, controls, sure);
}

/** A rider on it, off its centre stand, started the ritual way, warmed a little. */
function started(bullet: Bullet = newBullet()): Bullet {
  let next = ritual(setBulletStand({ ...bullet, rider: true }, 'up'));
  for (let t = 0; t < 2; t += STEP)
    next = stepBullet(next, ON, STEP, FLAT, sure);
  return next;
}

/** Ride it: slip the clutch away in first, then up the gears at `shiftAt` rpm, full throttle. */
function ride(start: Bullet, seconds: number, steer = 0, shiftAt = 5300) {
  const order: BulletGear[] = ['1', '2', '3', '4'];
  let bullet = start;
  let gear = 0;
  let clutchIn = 0;
  const speeds: number[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const rpm = bullet.engineSpin * BULLET_RPM;
    if (rpm > shiftAt && gear < order.length - 1) {
      gear += 1;
      clutchIn = 0.25;
    }
    clutchIn = Math.max(0, clutchIn - STEP);
    const launching = gear === 0 && bullet.speed < 4;
    const clutch =
      clutchIn > 0
        ? 1
        : launching
          ? Math.max(0, 1 - Math.max(0, rpm - 1600) / 900)
          : 0;
    bullet = stepBullet(
      bullet,
      { ...ON, gear: order[gear] ?? '1', throttle: 1, clutch, steer },
      STEP,
      FLAT,
      sure,
    );
    speeds.push(bullet.speed);
  }
  return { bullet, speeds };
}

// Its knocks resolved by the contact world (contact/world.ts) where a test gives it one.
beforeAll(rapierForTests);

describe('the Enfield Bullet 350', () => {
  it('knocked into a wall at 25 km/h it throws its rider over the front, hurt, and goes down', () => {
    let bullet: Bullet = { ...started(), speed: 25 / 3.6 };
    const wall = {
      kind: 'wall' as const,
      box: { minX: 3, maxX: 4, minZ: -5, maxZ: 5 },
    };
    const contact = contactForTests('bullet');
    for (let t = 0; t < 1.5; t += STEP)
      bullet = stepBullet(
        bullet,
        { ...ON, throttle: 0.3 },
        STEP,
        { ...FLAT, obstacles: [wall], contact },
        sure,
      );
    expect(bullet.thrown[0]).toBe(true);
    expect(bullet.injuries[0]).not.toBe('none');
    expect(bullet.fallen).toBe(true);
    expect(bullet.broken).toContain('headlamp');
  });

  it('grazing a wall at 15° at 25 km/h it glances, not stopped dead, its rider aboard', () => {
    // Going +x, turned 15° toward a wall along x on its left (−z). Nobody steers it away: it scrapes along, slowing.
    let bullet: Bullet = {
      ...started(),
      speed: 25 / 3.6,
      heading: (15 * Math.PI) / 180,
    };
    const wall = {
      kind: 'wall' as const,
      box: { minX: -50, maxX: 50, minZ: -2.5, maxZ: -2 },
    };
    const contact = contactForTests('bullet');
    let before = 0;
    let after: number | undefined;
    for (let t = 0; t < 2 && after === undefined; t += STEP) {
      before = bullet.speed;
      bullet = stepBullet(
        bullet,
        { ...ON, throttle: 0.3 },
        STEP,
        { ...FLAT, obstacles: [wall], contact },
        sure,
      );
      if (bullet.events.some((event) => event.startsWith('hit-wall')))
        after = bullet.speed;
    }
    // Struck at the angle's share of its speed, it keeps most of its speed along the wall.
    expect(after).toBeGreaterThan(before * 0.7);
    expect(bullet.thrown[0]).toBe(false);
    expect(bullet.fallen).toBe(false);
  });

  it('makes about 13 kW from its 346 cc four-stroke, its torque low down', () => {
    let best = 0;
    let bestAt = 0;
    for (let rpm = 1500; rpm <= 6000; rpm += 100) {
      const kw = (bulletTorque(rpm, 1) * rpm) / BULLET_RPM / 1000;
      if (kw > best) {
        best = kw;
        bestAt = rpm;
      }
    }
    expect(best).toBeGreaterThan(11);
    expect(best).toBeLessThan(15);
    expect(bestAt).toBeGreaterThan(4800);
    expect(bulletTorque(2500, 1) - bulletFriction(2500)).toBeGreaterThan(
      BULLET.engine.spec.torque.nm * 0.8,
    );
  });

  it('starts by the ritual: compression found, eased past on the decompressor, one full kick', () => {
    const cold = { ...newBullet(), rider: true };
    expect(ritual(cold).engine).toBe('running');
    // No ignition: nothing.
    expect(ritual(cold, BULLET_IDLE).engine).toBe('stopped');
    // A slow push stops stiff on compression; eased past on the decompressor (the ammeter flicks).
    let found = cold;
    for (let i = 0; i < 4 && found.crank < 0.75; i += 1)
      found = nudgeKick(found, ON);
    expect(found.events).toContain('compression');
    const past = nudgeKick(found, { ...ON, decompressor: true });
    expect(past.crank).toBeLessThan(0.2);
    expect(past.events).toContain('past-tdc');
    // Kicked on compression without the decompressor it will not go over, and may kick back.
    const back = kickBullet(found, ON, sure);
    expect(back.engine).toBe('stopped');
    expect(back.events).toContain('kickback');
    // Kicked with the decompressor still held: no compression, nothing fires.
    expect(kickBullet(past, { ...ON, decompressor: true }, sure).engine).toBe(
      'stopped',
    );
    // Cold and not tickled, from just past top dead centre: it rarely catches.
    expect(kickBullet(past, ON, () => 0.5).engine).toBe('stopped');
    // Tickled too much, it floods.
    let flooded = cold;
    for (let i = 0; i < 6; i += 1) flooded = tickle(flooded, ON);
    expect(flooded.flooded).toBeGreaterThan(0.3);
  });

  it('starts on EMG with a flat battery, not on ignition; the lamps run the battery down engine off', () => {
    const flat = { ...newBullet(), rider: true, battery: 0.05 };
    expect(ritual(flat).engine).toBe('stopped');
    expect(ritual(flat, { ...BULLET_IDLE, ignition: 'emg' }).engine).toBe(
      'running',
    );
    let parked = newBullet();
    for (let t = 0; t < 600; t += 0.1)
      parked = stepBullet(parked, { ...ON, lights: true }, 0.1, FLAT, sure);
    expect(parked.battery).toBeLessThan(0.9 - 0.15);
  });

  it('rides up through four gears to about 110 km/h, quicker than the scooter; two-up slower', () => {
    const solo = ride(started(), 50);
    const top = solo.bullet.speed * 3.6;
    expect(top).toBeGreaterThan(100);
    expect(top).toBeLessThan(122);
    const to60 = solo.speeds.findIndex((v) => v * 3.6 >= 60) * STEP;
    expect(to60).toBeGreaterThan(4);
    expect(to60).toBeLessThan(10);
    const twoUp = ride(started({ ...newBullet(), pillion: 'astride' }), 50);
    const at = (speeds: readonly number[], seconds: number) =>
      (speeds[Math.round(seconds / STEP)] ?? 0) * 3.6;
    expect(at(twoUp.speeds, 6)).toBeLessThan(at(solo.speeds, 6) - 3);
  });

  it('shifts one up, three down on the right foot; neutral by a half press', () => {
    expect(pedalGear('N', 'up')).toBe('1');
    expect(pedalGear('N', 'down')).toBe('2');
    expect(pedalGear('1', 'down')).toBe('2');
    expect(pedalGear('2', 'down')).toBe('3');
    expect(pedalGear('4', 'down')).toBe('4');
    expect(pedalGear('2', 'up')).toBe('1');
    expect(pedalGear('1', 'down', true)).toBe('N');
    expect(pedalGear('3', 'up')).toBe('2');
  });

  it('stops from 60 km/h on both brakes in under 25 m', () => {
    let bullet: Bullet = {
      ...started(),
      speed: 60 / 3.6,
      wheelSpin: 60 / 3.6 / BULLET.wheelRadius,
    };
    const from = bullet.odometer;
    for (let t = 0; t < 10 && bullet.speed > 0.05; t += STEP)
      bullet = stepBullet(
        bullet,
        { ...ON, front: 1, rear: 1, clutch: 1, gear: '4' },
        STEP,
        FLAT,
        sure,
      );
    expect(bullet.odometer - from).toBeLessThan(25);
    expect(bullet.fallen).toBe(false);
  });

  it('leans on its side stand; ridden off with it down, a left lean digs it in and throws it over', () => {
    let parked = setBulletStand(newBullet(), 'side');
    for (let t = 0; t < 3; t += STEP)
      parked = stepBullet(parked, BULLET_IDLE, STEP, FLAT, sure);
    expect(parked.fallen).toBe(false);
    expect(parked.lean).toBeCloseTo(BULLET.sideStand.lean, 2);
    // Away with the stand down and a left turn.
    let careless: Bullet = {
      ...setBulletStand(started(), 'side'),
      speed: 30 / 3.6,
      wheelSpin: 30 / 3.6 / BULLET.wheelRadius,
    };
    const events: string[] = [];
    for (let t = 0; t < 3 && !careless.fallen; t += STEP) {
      careless = stepBullet(
        careless,
        { ...ON, gear: '2', throttle: 0.3, steer: 0.08 },
        STEP,
        FLAT,
        sure,
      );
      events.push(...careless.events);
    }
    expect(events).toContain('side-stand-dug-in');
    expect(careless.fallenTo).toBe(1);
  });

  it('washes out on wet mud, goes down on the inside, comes to rest on its guard; hard, the bars bend', () => {
    const mud: BulletWorld = { ...FLAT, groundAt: () => 'mud', wetness: 1 };
    let bullet: Bullet = {
      ...started(),
      speed: 45 / 3.6,
      wheelSpin: 45 / 3.6 / BULLET.wheelRadius,
    };
    for (let t = 0; t < 3 && !bullet.fallen; t += STEP)
      bullet = stepBullet(
        bullet,
        { ...ON, gear: '3', throttle: 0.3, steer: 0.25 },
        STEP,
        mud,
        sure,
      );
    expect(bullet.fallen).toBe(true);
    expect(bullet.fallenTo).toBe(-1);
    for (let t = 0; t < 2; t += STEP)
      bullet = stepBullet(bullet, BULLET_IDLE, STEP, mud, sure);
    expect(bullet.lean).toBeCloseTo(BULLET_LYING_LEAN, 3);
    expect(bulletGroundLift(bullet.lean)).toBeLessThan(0.02);
    expect(bullet.bars.left).toBeGreaterThan(0.1);
    expect(bullet.engine).toBe('stopped');
    // The turn's lean on dry tar, gently: it holds.
    const tar = ride(started(), 8, 0.02).bullet;
    expect(tar.fallen).toBe(false);
    expect(tar.lean).toBeCloseTo(bulletLeanFor(tar.speed, 0.02), 1);
  });

  it('seizes run hot with its oil low; a slack chain jumps its sprocket under a hard pull', () => {
    const dry = ride(started({ ...newBullet(), oil: 0.2 }), 60).bullet;
    expect(dry.engine).toBe('seized');
    const slack = ride(started({ ...newBullet(), chain: 0.98 }), 5).bullet;
    expect(slack.chainOff).toBe(true);
    expect(slack.speed).toBeLessThan(15);
  });

  it('on its side stand facing downhill out of gear it creeps forward, the stand folds and it falls left; in gear it holds', () => {
    const downhill: BulletWorld = { ...FLAT, grade: -0.12 };
    const parked = setBulletStand(newBullet(), 'side');
    let loose = parked;
    const events: string[] = [];
    for (let t = 0; t < 6 && !loose.fallen; t += STEP) {
      loose = stepBullet(loose, BULLET_IDLE, STEP, downhill, sure);
      events.push(...loose.events);
    }
    expect(events).toContain('side-stand-folded');
    expect(loose.fallenTo).toBe(-1);
    let held = parked;
    for (let t = 0; t < 6; t += STEP)
      held = stepBullet(
        held,
        { ...BULLET_IDLE, gear: '1' },
        STEP,
        downhill,
        sure,
      );
    expect(held.fallen).toBe(false);
    expect(held.stand).toBe('side');
    // Its tyre grips: it does not creep down the slope (under 2 cm in 6 s).
    expect(Math.abs(held.speed)).toBeLessThan(0.005);
    expect(Math.hypot(held.x - parked.x, held.z - parked.z)).toBeLessThan(0.02);
  });
});
