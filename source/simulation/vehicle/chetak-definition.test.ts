import { describe, expect, it } from 'vitest';
import {
  SCOOTER_IDLE,
  kickStart,
  newScooter,
  setStand,
  stepScooter,
  type Scooter,
  type ScooterControls,
  type ScooterWorld,
} from '../scooter.js';
import { CHETAK_DEFINITION } from './chetak-definition.js';
import { CHETAK } from './specs/chetak.js';
import { RPM } from './units.js';

/**
 * What the Chetak gained on the vehicle kit (migrations plan phase 2): the shared automatic clutch when the rider does
 * not work the lever, wading through a ford, wet brakes, its seat and glovebox as openings, the engine shake's phase.
 * Its own behaviour (spec, top speed, kicks, lean, falls, crashes) is pinned by scooter.test.ts, unchanged.
 */
const FLAT: ScooterWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const STEP = 1 / 60;
const sure = () => 0;
const AUTO: ScooterControls = { ...SCOOTER_IDLE, manualClutch: false };

function running(): Scooter {
  let s = setStand({ ...newScooter(), rider: true, head: 80 }, false);
  s = kickStart(s, SCOOTER_IDLE, sure);
  for (let t = 0; t < 1; t += STEP) s = stepScooter(s, AUTO, STEP, FLAT, sure);
  return s;
}

function ride(
  from: Scooter,
  seconds: number,
  controls: (t: number, s: Scooter) => Partial<ScooterControls>,
  world: ScooterWorld = FLAT,
) {
  let s = from;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    s = stepScooter(s, { ...AUTO, ...controls(t, s) }, STEP, world, sure);
    events.push(...s.events);
  }
  return { s, events };
}

describe('the Chetak on the kit', () => {
  it('is the kit definition on the two-wheeler body, with the shared stages it lists', () => {
    expect(CHETAK_DEFINITION.body.kind).toBe('two-wheeler');
    expect(Object.keys(CHETAK_DEFINITION.before)).toEqual(['shift', 'wade']);
    expect(Object.keys(CHETAK_DEFINITION.after)).toEqual([
      'brakes',
      'tyres',
      'openings',
      'crash',
      'shake',
    ]);
    expect(CHETAK_DEFINITION.hooks.map((hook) => hook.id)).toEqual([
      'magneto-lamps',
      'premix-smoke',
    ]);
    expect(CHETAK_DEFINITION.describe.tyre).toBe('scooter');
  });

  it('with the automatic clutch it pulls away in first without stalling, dips through a change and presses at a stop', () => {
    const away = ride(running(), 6, () => ({ gear: '1', throttle: 1 }));
    expect(away.events).toContain('auto-clutch:pull-away');
    expect(away.events).not.toContain('stalled');
    expect(away.s.speed * 3.6).toBeGreaterThan(20);
    const changed = ride(away.s, 3, () => ({ gear: '2', throttle: 1 }));
    expect(changed.events).toContain('auto-clutch:shift');
    expect(changed.s.engine).toBe('running');
    const stopped = ride(changed.s, 8, () => ({
      gear: '2',
      front: 1,
      rear: 1,
    }));
    expect(stopped.s.speed).toBeLessThan(0.05);
    expect(stopped.events).toContain('auto-clutch:stopping');
    expect(stopped.s.engine).toBe('running');
    expect(stopped.s.engineSpin * RPM).toBeGreaterThan(
      CHETAK.engine.idle * 0.8,
    );
    // Stopped in gear with the clutch worked for the rider, the feet walk it back.
    const back = ride(stopped.s, 3, () => ({ gear: '2', walkBack: 1 }));
    expect(back.s.speed).toBeLessThan(-0.4);
  });

  it('wades a shallow ford slower, its brakes wet after; deep water at the intake drowns the engine', () => {
    const ford = (depth: number): ScooterWorld => ({
      ...FLAT,
      waterAt: (x) => (x > 2 ? depth : 0),
    });
    const going = ride(running(), 4, () => ({ gear: '1', throttle: 1 })).s;
    const dry = ride(going, 4, () => ({ gear: '2', throttle: 0.6 }));
    const wet = ride(
      going,
      4,
      () => ({ gear: '2', throttle: 0.6 }),
      ford(0.15),
    );
    expect(wet.s.wading?.depth).toBeCloseTo(0.15, 6);
    expect(wet.s.speed).toBeLessThan(dry.s.speed - 0.5);
    expect(wet.s.wading?.brakesWet).toBeGreaterThan(0.5);
    expect(wet.s.engine).toBe('running');
    const deep = ride(
      going,
      4,
      () => ({ gear: '2', throttle: 0.6 }),
      ford(0.6),
    );
    expect(deep.events).toContain('drowned');
    expect(deep.s.engine).toBe('stopped');
  });

  it('lifts its seat and opens its glovebox as asked, and its engine shake runs with the engine', () => {
    const s = running();
    const opened = ride(s, 1, () => ({ open: { seat: true } })).s;
    expect(opened.open.seat).toBe(1);
    expect(opened.open.glovebox).toBe(0);
    const before = s.shakePhase;
    const after = ride(s, 0.5, () => ({})).s;
    expect(after.shakePhase).not.toBe(before);
    // Stopped long since, it is still.
    const parked = newScooter();
    expect(stepScooter(parked, SCOOTER_IDLE, STEP, FLAT).shakePhase).toBe(0);
  });
});
