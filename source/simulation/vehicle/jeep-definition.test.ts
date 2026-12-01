import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../contact/rapier.test-support.js';
import {
  bleedJeep,
  JEEP_IDLE,
  newJeep,
  stepJeep,
  type Jeep,
  type JeepControls,
  type JeepWorld,
} from '../jeep.js';
import { JEEP_DEFINITION } from './jeep-definition.js';

const FLAT: JeepWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const run = (
  start: Jeep,
  controls: Partial<JeepControls>,
  seconds: number,
  world = FLAT,
) => {
  let jeep = start;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    jeep = stepJeep(jeep, { ...JEEP_IDLE, ...controls }, 1 / 60, world);
    events.push(...jeep.events);
  }
  return { jeep, events };
};
const warm = (): Jeep => ({ ...newJeep(), coolant: 80 });

// Its blows resolved by the contact world (contact/world.ts) where a test gives it one.
beforeAll(rapierForTests);

describe('the jeep on the kit', () => {
  it('is a definition: the four-wheel-drive body, its transfer case and hubs before it, the trailer after', () => {
    expect(JEEP_DEFINITION.body.kind).toBe('four-wheel');
    expect(
      JEEP_DEFINITION.hooks.map((hook) => `${hook.id}@${hook.at}`),
    ).toEqual(['transfer@setup', 'hubs@setup', 'trailer@body']);
    expect(Object.keys(JEEP_DEFINITION.after)).toEqual(
      expect.arrayContaining(['brakes', 'tyres', 'gauges', 'crash', 'shake']),
    );
  });

  it('run dry it airlocks: refilled it only cranks until bled, then it starts', () => {
    const started = run(
      run({ ...warm(), fuel: 0.003 }, { key: 'start' }, 1.5).jeep,
      { key: 'on', throttle: 1 },
      20,
    );
    expect(started.events).toContain('out-of-fuel');
    expect(started.jeep.airlocked).toBe(true);
    const refilled = { ...started.jeep, fuel: 45 };
    expect(run(refilled, { key: 'start' }, 3).jeep.engine).not.toBe('running');
    const bled = bleedJeep(refilled);
    expect(bled.ok).toBe(true);
    expect(run(bled.jeep, { key: 'start' }, 2).events).toContain('caught');
    expect(bleedJeep({ ...started.jeep, fuel: 0 }).ok).toBe(false);
  });

  it('a flat front tyre pulls it to that side; its gauges read with the key on', () => {
    const away = (flat: boolean) => {
      const jeep = warm();
      const wheels = flat
        ? { ...jeep.wheels, FR: { ...jeep.wheels.FR, kPa: 0 } }
        : jeep.wheels;
      const going = run(
        run({ ...jeep, wheels }, { key: 'start', handbrake: false }, 1.5).jeep,
        { key: 'on', handbrake: false },
        1,
      ).jeep;
      return run(
        { ...going, speed: 4 },
        { key: 'on', handbrake: false, gear: '1', throttle: 0.3 },
        3,
      ).jeep;
    };
    // The right front flat: it wanders right (heading −).
    expect(away(true).heading).toBeLessThan(away(false).heading - 0.02);
    const idling = run(warm(), { key: 'start' }, 1.5).jeep;
    const reading = run(idling, { key: 'on' }, 10).jeep.gauges;
    expect(reading.fuel).toBeGreaterThan(0.9);
    expect(reading.temp).toBeGreaterThan(70);
    expect(reading.oilLamp).toBe(false);
  });

  it('a wall struck at an angle at 45 km/h bursts the tyre whose wheel it bends; wading wets its brakes', () => {
    const wall: JeepWorld = {
      ...FLAT,
      obstacles: [
        { kind: 'wall', box: { minX: 6, maxX: 7, minZ: -30, maxZ: 30 } },
      ],
      contact: contactForTests('jeep'),
    };
    const going = run(warm(), { key: 'start', handbrake: false }, 1.5).jeep;
    // The blow lands on the bumper's corner (the contact world's point), short of the wheel: at 30 km/h it no longer
    // reaches the wheel, at 45 it bends it.
    const angled = { ...going, heading: 0.3, speed: 45 / 3.6 };
    const crashed = run(
      angled,
      { key: 'on', handbrake: false, gear: '4', throttle: 0.6 },
      2,
      wall,
    );
    const bent = crashed.jeep.broken.filter((part) =>
      part.startsWith('wheel-'),
    );
    expect(bent.length).toBeGreaterThan(0);
    for (const part of bent) {
      const wheel = part.slice('wheel-'.length);
      expect(
        crashed.events.some(
          (event) => event.startsWith('tyre-') && event.endsWith(`:${wheel}`),
        ),
      ).toBe(true);
    }
    const ford: JeepWorld = { ...FLAT, waterAt: (x) => (x > 2 ? 0.3 : 0) };
    const waded = run(
      { ...going, speed: 2 },
      { key: 'on', handbrake: false, gear: '1', throttle: 0.4 },
      5,
      ford,
    ).jeep;
    expect(waded.wading?.brakesWet).toBeGreaterThan(0.5);
  });

  it('with the automatic clutch (no Shift) it pulls away in first, changes up with a dip, and stops on the brake without stalling', () => {
    const auto = { key: 'on' as const, handbrake: false, manualClutch: false };
    const started = run(warm(), { key: 'start', handbrake: false }, 1.5).jeep;
    const away = run(started, { ...auto, gear: '1', throttle: 0.6 }, 4);
    expect(away.events).toContain('auto-clutch:pull-away');
    expect(away.jeep.engine).toBe('running');
    expect(away.jeep.speed).toBeGreaterThan(3);
    const second = run(away.jeep, { ...auto, gear: '2', throttle: 0.6 }, 3);
    expect(second.events).toContain('auto-clutch:shift');
    expect(second.jeep.gear).toBe('2');
    const halted = run(second.jeep, { ...auto, gear: '2', brake: 1 }, 6);
    expect(halted.jeep.speed).toBeLessThan(0.1);
    expect(halted.jeep.engine).toBe('running');
    expect(halted.events).not.toContain('stalled');
  });
});
