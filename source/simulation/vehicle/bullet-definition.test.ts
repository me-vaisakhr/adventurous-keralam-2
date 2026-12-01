import { describe, expect, it } from 'vitest';
import {
  BULLET_IDLE,
  bulletGearStep,
  kickBullet,
  newBullet,
  setBulletStand,
  stepBullet,
  type Bullet,
  type BulletControls,
  type BulletWorld,
} from '../motorcycle.js';
import { autoPedals, newAutoShift, stepAutoShift } from './auto-shift.js';
import { BULLET_DEFINITION } from './bullet-definition.js';
import { BULLET, BULLET_GEARBOX } from './specs/bullet.js';
import { RPM } from './units.js';

/**
 * What the Bullet gained on the vehicle kit (migrations plan phase 3): the shared automatic clutch when the rider does
 * not work the lever, wading through a ford, wet brakes, its side boxes as openings, the engine shake's phase, the
 * common keys' gear steps on its foot lever, and the automatic gears on a box with no reverse. Its own behaviour (spec,
 * top speed, the ritual, stands, lean, falls, the chain, seizing) is pinned by motorcycle.test.ts, unchanged.
 */
const FLAT: BulletWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const STEP = 1 / 60;
const sure = () => 0;
const ON: BulletControls = { ...BULLET_IDLE, ignition: 'on' };
const AUTO: BulletControls = { ...ON, manualClutch: false };

/** Warm, off its stand, kicked into life from just past top dead centre, idling a second. */
function running(): Bullet {
  let b = setBulletStand(
    { ...newBullet(), rider: true, head: 80, crank: 0.05 },
    'up',
  );
  b = kickBullet(b, ON, sure);
  for (let t = 0; t < 1; t += STEP) b = stepBullet(b, AUTO, STEP, FLAT, sure);
  return b;
}

function ride(
  from: Bullet,
  seconds: number,
  controls: (t: number, b: Bullet) => Partial<BulletControls>,
  world: BulletWorld = FLAT,
) {
  let b = from;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    b = stepBullet(b, { ...AUTO, ...controls(t, b) }, STEP, world, sure);
    events.push(...b.events);
  }
  return { b, events };
}

describe('the Bullet on the kit', () => {
  it('is the kit definition on the two-wheeler body with a side stand and a chain, and the shared stages it lists', () => {
    expect(BULLET_DEFINITION.body.kind).toBe('two-wheeler');
    expect(Object.keys(BULLET_DEFINITION.before)).toEqual(['shift', 'wade']);
    expect(Object.keys(BULLET_DEFINITION.after)).toEqual([
      'brakes',
      'tyres',
      'openings',
      'crash',
      'shake',
    ]);
    expect(BULLET_DEFINITION.hooks.map((hook) => hook.id)).toEqual([
      'crank',
      'battery-lamps',
      'exhaust',
      'stands',
    ]);
    expect(BULLET_DEFINITION.describe.tyre).toBe('motorcycle');
  });

  it('with the automatic clutch it pulls away in first without stalling, dips through a change and presses at a stop', () => {
    const away = ride(running(), 5, () => ({ gear: '1', throttle: 1 }));
    expect(away.events).toContain('auto-clutch:pull-away');
    expect(away.events).not.toContain('stalled');
    expect(away.b.speed * 3.6).toBeGreaterThan(20);
    const changed = ride(away.b, 3, () => ({ gear: '2', throttle: 1 }));
    expect(changed.events).toContain('auto-clutch:shift');
    expect(changed.b.engine).toBe('running');
    const stopped = ride(changed.b, 8, () => ({
      gear: '2',
      front: 1,
      rear: 1,
    }));
    expect(stopped.b.speed).toBeLessThan(0.05);
    expect(stopped.events).toContain('auto-clutch:stopping');
    expect(stopped.b.engine).toBe('running');
    expect(stopped.b.engineSpin * RPM).toBeGreaterThan(
      BULLET.engine.idle * 0.8,
    );
  });

  it('idles at its slow thump: about 800 rpm warm in neutral or with the lever in, faster on the choke, slowed by a shut throttle', () => {
    const MANUAL: BulletControls = { ...ON, manualClutch: true };
    const idle = (controls: Partial<BulletControls>) => {
      let b = running();
      for (let t = 0; t < 30; t += STEP)
        b = stepBullet(b, { ...MANUAL, ...controls }, STEP, FLAT, sure);
      expect(b.engine).toBe('running');
      return b.engineSpin * RPM;
    };
    const neutral = idle({ gear: 'N' });
    expect(neutral).toBeGreaterThan(700);
    expect(neutral).toBeLessThan(900);
    const leverIn = idle({ gear: '1', clutch: 1 });
    expect(leverIn).toBeGreaterThan(700);
    expect(leverIn).toBeLessThan(900);
    const choked = idle({ gear: 'N', choke: true });
    expect(choked).toBeGreaterThan(neutral + 150);
    expect(choked).toBeLessThan(1500);
    // Blipped to 4000 rpm and let go, it falls back to idle within a few seconds.
    let b = running();
    for (let t = 0; t < 3 && b.engineSpin * RPM < 4000; t += STEP)
      b = stepBullet(b, { ...MANUAL, throttle: 1 }, STEP, FLAT, sure);
    expect(b.engineSpin * RPM).toBeGreaterThan(4000);
    for (let t = 0; t < 4; t += STEP)
      b = stepBullet(b, MANUAL, STEP, FLAT, sure);
    expect(b.engineSpin * RPM).toBeLessThan(1000);
  });

  it('steps its foot lever a gear up or down whatever the pedal’s direction (E and Q)', () => {
    expect(bulletGearStep('N', 1)).toBe('1');
    expect(bulletGearStep('1', 1)).toBe('2');
    expect(bulletGearStep('3', 1)).toBe('4');
    expect(bulletGearStep('4', 1)).toBeUndefined();
    expect(bulletGearStep('4', -1)).toBe('3');
    expect(bulletGearStep('2', -1)).toBe('1');
    expect(bulletGearStep('1', -1)).toBe('N');
    expect(bulletGearStep('N', -1)).toBeUndefined();
  });

  it('with the gears automatic and no reverse: never picks neutral or a reverse, and S and W stay brake and throttle', () => {
    const spec = {
      gearbox: BULLET_GEARBOX,
      finalDrive: 1,
      wheelRadius: BULLET.wheelRadius,
      engine: BULLET.engine.spec,
    };
    const state = newAutoShift();
    const base = {
      speed: 0,
      throttle: 0,
      brake: 1,
      running: true,
      grounded: true,
      spinning: false,
    };
    // Braked at a standstill in first for seconds: it stays in first (a car would pick reverse).
    for (let t = 0; t < 3; t += STEP)
      expect(
        stepAutoShift(spec, state, { ...base, gear: '1' }, STEP),
      ).toBeUndefined();
    // The pedals are as pressed in every gear.
    expect(autoPedals(BULLET_GEARBOX, '1', 0.2, 0.9)).toEqual({
      throttle: 0.2,
      brake: 0.9,
    });
    // In neutral, the throttle picks first; rolling to a stop in second it steps down to first, not neutral.
    expect(
      stepAutoShift(
        spec,
        newAutoShift(),
        { ...base, gear: 'N', brake: 0, throttle: 0.5 },
        STEP,
      ),
    ).toEqual({ to: '1', why: 'pull-away' });
    expect(
      stepAutoShift(
        spec,
        newAutoShift(),
        { ...base, gear: '2', brake: 0.5, speed: 0.6 },
        STEP,
      ),
    ).toEqual({ to: '1', why: 'stopping' });
  });

  it('wades a shallow ford slower, its brakes wet after; deep water at the intake drowns the engine', () => {
    const ford = (depth: number): BulletWorld => ({
      ...FLAT,
      waterAt: (x) => (x > 2 ? depth : 0),
    });
    const going = ride(running(), 4, () => ({ gear: '1', throttle: 1 })).b;
    const dry = ride(going, 4, () => ({ gear: '2', throttle: 0.6 }));
    const wet = ride(going, 4, () => ({ gear: '2', throttle: 0.6 }), ford(0.2));
    expect(wet.b.wading?.depth).toBeCloseTo(0.2, 6);
    expect(wet.b.speed).toBeLessThan(dry.b.speed - 0.5);
    expect(wet.b.wading?.brakesWet).toBeGreaterThan(0.5);
    expect(wet.b.engine).toBe('running');
    const deep = ride(
      going,
      4,
      () => ({ gear: '2', throttle: 0.6 }),
      ford(0.8),
    );
    expect(deep.events).toContain('drowned');
    expect(deep.b.engine).toBe('stopped');
  });

  it('opens its side boxes as asked, its engine shake runs with the engine, and a side-saddle pillion is leant against', () => {
    const b = running();
    const opened = ride(b, 1, () => ({ open: { toolbox: true } })).b;
    expect(opened.open.toolbox).toBe(1);
    expect(opened.open['battery-box']).toBe(0);
    const after = ride(b, 0.5, () => ({})).b;
    expect(after.shakePhase).not.toBe(b.shakePhase);
    expect(stepBullet(newBullet(), BULLET_IDLE, STEP, FLAT).shakePhase).toBe(0);
    // Riding straight two-up: astride it rides upright; side-saddle (her weight to the left) it leans right.
    const straight = (pillion: Bullet['pillion']) =>
      ride({ ...running(), pillion }, 6, () => ({ gear: '1', throttle: 0.5 })).b
        .lean;
    expect(Math.abs(straight('astride'))).toBeLessThan(0.01);
    expect(straight('side-saddle')).toBeLessThan(-0.02);
  });

  it('keeps its stands as one word for its readers, and its side stand folds under it creeping downhill', () => {
    let b = setBulletStand(newBullet(), 'side');
    expect([b.stand, b.standDown, b.sideStand]).toEqual(['side', false, true]);
    for (let t = 0; t < 6 && !b.fallen; t += STEP)
      b = stepBullet(b, BULLET_IDLE, STEP, { ...FLAT, grade: -0.12 }, sure);
    expect(b.fallen).toBe(true);
    expect([b.stand, b.sideStand]).toEqual(['up', false]);
  });
});
