import { describe, expect, it } from 'vitest';
import {
  AUTO_IDLE,
  RPM,
  newAutorickshaw,
  pullStart,
  stepAutorickshaw,
  type AutoControls,
  type Autorickshaw,
  type AutoWorld,
} from '../autorickshaw.js';
import { AUTO_DEFINITION, rainIn } from './autorickshaw-definition.js';
import { autoPedals, newAutoShift, stepAutoShift } from './auto-shift.js';
import { threeWheelTipThreshold, threeWheelWater } from './kit/three-wheel.js';
import { AUTO, AUTO_BODY, AUTO_GEARBOX } from './specs/autorickshaw.js';

/**
 * What the autorickshaw gained on the vehicle kit (migrations plan phase 4): the shared automatic clutch when the
 * driver does not work the lever, wading through a ford, wet brakes, the rain sheets as its own hook, the engine
 * shake's phase, and the automatic gears with its reverse lever. Its own behaviour (spec, top speed, tipping, brakes,
 * springs, crashes, seizing, fuel) is pinned by autorickshaw.test.ts, unchanged.
 */
const FLAT: AutoWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const STEP = 1 / 60;
const sure = () => 0;
const AUTOMATIC: AutoControls = {
  ...AUTO_IDLE,
  parked: false,
  manualClutch: false,
};

/** Warm, pulled into life, idling a second with the parking lever off. */
function running(): Autorickshaw {
  let auto = { ...newAutorickshaw({ x: 0, z: 0, heading: 0 }), head: 80 };
  auto = pullStart(auto, AUTO_IDLE, sure);
  for (let t = 0; t < 1; t += STEP)
    auto = stepAutorickshaw(auto, AUTOMATIC, STEP, FLAT, sure);
  return auto;
}

function drive(
  from: Autorickshaw,
  seconds: number,
  controls: (t: number, auto: Autorickshaw) => Partial<AutoControls>,
  world: AutoWorld = FLAT,
) {
  let auto = from;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    auto = stepAutorickshaw(
      auto,
      { ...AUTOMATIC, ...controls(t, auto) },
      STEP,
      world,
      sure,
    );
    events.push(...auto.events);
  }
  return { auto, events };
}

describe('the autorickshaw on the kit', () => {
  it('is the kit definition on the three-wheel body, with the shared stages and its own hooks', () => {
    expect(AUTO_DEFINITION.body.kind).toBe('three-wheel');
    expect(Object.keys(AUTO_DEFINITION.before)).toEqual(['shift', 'wade']);
    expect(Object.keys(AUTO_DEFINITION.after)).toEqual([
      'brakes',
      'tyres',
      'openings',
      'crash',
      'shake',
    ]);
    expect(AUTO_DEFINITION.hooks.map((hook) => hook.id)).toEqual([
      'battery-lamps',
      'premix-smoke',
      'rain-sheets',
    ]);
    expect(AUTO_DEFINITION.describe.tyre).toBe('autorickshaw');
    expect(AUTO_DEFINITION.describe.wheels).toEqual([
      'front',
      'rear-left',
      'rear-right',
    ]);
  });

  it('with the automatic clutch it pulls away in first without stalling, dips through a change and presses at a stop', () => {
    const away = drive(running(), 5, () => ({ gear: '1', throttle: 1 }));
    expect(away.events).toContain('auto-clutch:pull-away');
    expect(away.events).not.toContain('stalled');
    expect(away.auto.speed * 3.6).toBeGreaterThan(12);
    const changed = drive(away.auto, 3, () => ({ gear: '2', throttle: 1 }));
    expect(changed.events).toContain('auto-clutch:shift');
    expect(changed.auto.engine).toBe('running');
    expect(changed.auto.gear).toBe('2');
    const stopped = drive(changed.auto, 8, () => ({ gear: '2', brake: 1 }));
    expect(stopped.auto.speed).toBeLessThan(0.05);
    expect(stopped.events).toContain('auto-clutch:stopping');
    expect(stopped.auto.engine).toBe('running');
    expect(stopped.auto.engineSpin * RPM).toBeGreaterThan(
      AUTO.engine.idle * 0.7,
    );
  });

  it('backs up on its reverse lever with the automatic clutch', () => {
    const back = drive(running(), 4, () => ({ gear: 'R', throttle: 0.5 }));
    expect(back.auto.speed).toBeLessThan(-0.5);
    expect(back.events).not.toContain('stalled');
  });

  it('with the gears automatic: in reverse S backs it up (half throttle at most) and W brakes, then first', () => {
    const spec = {
      gearbox: AUTO_GEARBOX,
      finalDrive: AUTO.final,
      wheelRadius: AUTO.wheelRadius,
      engine: AUTO.engine.spec,
    };
    // Stopped in first, S held: it picks reverse.
    const stopped = {
      gear: '1' as const,
      speed: 0,
      throttle: 0,
      brake: 1,
      running: true,
      grounded: true,
      spinning: false,
    };
    const state = newAutoShift();
    let picked;
    for (let t = 0; t < 3 && !picked; t += STEP)
      picked = stepAutoShift(spec, state, stopped, STEP);
    expect(picked?.to).toBe('R');
    // In reverse W, with nothing on S, brakes and then picks first.
    const reversing = { ...stopped, gear: 'R' as const, brake: 0, throttle: 1 };
    let forward;
    const back = newAutoShift();
    for (let t = 0; t < 3 && !forward; t += STEP)
      forward = stepAutoShift(spec, back, reversing, STEP);
    expect(forward?.to).toBe('1');
    // In reverse, S drives (up to half throttle) and W brakes.
    expect(autoPedals(AUTO_GEARBOX, 'R', 0, 1)).toEqual({
      throttle: 0.5,
      brake: 0,
    });
    expect(autoPedals(AUTO_GEARBOX, 'R', 1, 0)).toEqual({
      throttle: 0,
      brake: 1,
    });
  });

  it('crawls through the ford and drowns its engine taken fast; wet brakes bite less until they dry', () => {
    // A 0.32 m ford from 10 m ahead.
    const ford: AutoWorld = { ...FLAT, waterAt: (x) => (x > 10 ? 0.32 : 0) };
    const crawl = drive(
      running(),
      20,
      (_, auto) => ({
        gear: '1',
        throttle: auto.speed < 1.8 ? 0.35 : 0,
      }),
      ford,
    );
    expect(crawl.auto.x).toBeGreaterThan(14);
    expect(crawl.auto.engine).toBe('running');
    expect(crawl.events).not.toContain('drowned');
    expect(crawl.auto.wading?.depth ?? 0).toBeGreaterThan(0.25);
    expect(crawl.auto.wading?.brakesWet ?? 0).toBeGreaterThan(0);
    // At 30 km/h into it, the bow wave reaches the carburettor.
    const fast: Autorickshaw = {
      ...running(),
      x: 6,
      gear: '3',
      speed: 30 / 3.6,
      wheelSpin: 30 / 3.6 / AUTO.wheelRadius,
      engineSpin: 3500 / RPM,
    };
    const splash = drive(fast, 3, () => ({ gear: '3', throttle: 0.8 }), ford);
    expect(splash.events).toContain('drowned');
    expect(splash.auto.engine).toBe('stopped');
  });

  it('rolls its rain sheets down, tied halfway or up; a passenger peeks round a sheet only once it is down; less rain comes in', () => {
    let auto = running();
    expect(auto.rainIn).toBe(1);
    const down = drive(auto, 1.5, () => ({ sheets: { left: 1, right: 0.5 } }));
    auto = down.auto;
    expect(auto.sheets.left.down).toBeCloseTo(1, 5);
    expect(auto.sheets.right.down).toBeCloseTo(0.5, 5);
    expect(auto.rainIn).toBeCloseTo(0.25, 5);
    const peeking = drive(auto, 0.5, () => ({
      sheets: { left: 1, right: 0.5 },
      peek: { left: true, right: false },
    }));
    expect(peeking.auto.sheets.left.peek).toBeCloseTo(1, 5);
    expect(peeking.auto.rainIn).toBeGreaterThan(auto.rainIn);
    // Rolled up, there is nothing to hold aside.
    const up = drive(running(), 0.5, () => ({ peek: { left: true } }));
    expect(up.auto.sheets.left.peek).toBe(0);
    expect(
      rainIn({ left: { down: 1, peek: 0 }, right: { down: 1, peek: 0 } }),
    ).toBe(0);
  });

  it('keeps its shake phase going with the engine and finds the water under its three wheels', () => {
    const idling = drive(running(), 0.5, () => ({}));
    expect(idling.auto.shakePhase).not.toBe(running().shakePhase);
    const under = { front: 0, 'rear-left': 0, 'rear-right': 0 };
    threeWheelWater(AUTO_BODY).under(
      { x: 0, z: 0, heading: 0 },
      { waterAt: (x, z) => (x > 0 ? 1 : z < 0 ? 2 : 3) },
      under,
    );
    expect(under).toEqual({ front: 1, 'rear-left': 2, 'rear-right': 3 });
    // Loaded high at the back it tips sooner.
    expect(threeWheelTipThreshold(AUTO_BODY, 0.8, 0.7)).toBeLessThan(
      threeWheelTipThreshold(AUTO_BODY, 0.7, 0.55),
    );
  });
});
