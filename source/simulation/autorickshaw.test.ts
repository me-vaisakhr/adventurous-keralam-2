import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from './contact/rapier.test-support.js';
import {
  AUTO,
  AUTO_IDLE,
  autoFriction,
  autoTorque,
  canShiftAuto,
  exhaustSmoke,
  lampLight,
  newAutorickshaw,
  pullStart,
  rightAuto,
  engineShake,
  RPM,
  settle,
  sheetFlap,
  stepAutorickshaw,
  tipThreshold,
  type AutoControls,
  type AutoGear,
  type Autorickshaw,
  type AutoWorld,
} from './autorickshaw.js';

const FLAT: AutoWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const sure = () => 0;
const STEP = 1 / 60;

/** Pull-start it (choke out while it is cold), then let it warm a little. */
function started(auto = newAutorickshaw({ x: 0, z: 0, heading: 0 })) {
  let next = auto;
  const controls: AutoControls = { ...AUTO_IDLE, choke: true };
  for (let i = 0; i < 6 && next.engine !== 'running'; i += 1)
    next = pullStart(next, controls, sure);
  for (let t = 0; t < 2; t += STEP)
    next = stepAutorickshaw(next, controls, STEP, FLAT, sure);
  return next;
}

/**
 * A driver: in first they slip the clutch to hold the revs near 2800 until
 * it is rolling fast enough for the clutch to come right out (as a real
 * driver does on a laden climb), then up a gear (clutch in, twist, out) at
 * `shiftAt` rpm, never above `top`.
 */
function drive(
  start: Autorickshaw,
  seconds: number,
  world: AutoWorld = FLAT,
  options: { top?: AutoGear; shiftAt?: number; throttle?: number } = {},
) {
  const order: AutoGear[] = ['1', '2', '3', '4'];
  const top = order.indexOf(options.top ?? '4');
  let auto = start;
  let gear = 0;
  let launching = true;
  let clutchFor = 0;
  let peakKmh = 0;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const rpm = auto.engineSpin * RPM;
    const ratio = (AUTO.gears[order[gear] ?? '1'] ?? 1) * AUTO.final;
    const locked = (auto.speed / AUTO.wheelRadius) * ratio * RPM;
    if (launching && locked > 2600) launching = false;
    if (
      !launching &&
      clutchFor <= 0 &&
      rpm > (options.shiftAt ?? 4800) &&
      gear < top
    ) {
      gear += 1;
      clutchFor = 0.4;
    }
    const clutch = launching
      ? Math.min(1, Math.max(0, (2800 - rpm) / 1500 + 0.15))
      : clutchFor > 0
        ? Math.min(1, clutchFor / 0.4)
        : 0;
    clutchFor -= STEP;
    auto = stepAutorickshaw(
      auto,
      {
        ...AUTO_IDLE,
        parked: false,
        gear: order[gear] ?? '1',
        clutch,
        throttle: options.throttle ?? 1,
      },
      STEP,
      world,
      sure,
    );
    events.push(...auto.events);
    peakKmh = Math.max(peakKmh, auto.speed * 3.6);
  }
  return { auto, peakKmh, events, gear: order[gear] };
}

// Its blows resolved by the contact world (contact/world.ts) where a test gives it one.
beforeAll(rapierForTests);

describe('autorickshaw', () => {
  it('a small two-stroke to its spec: 17 N·m net at 3500 rpm, 7.6 kW net at 5000 (engine-specs.test.ts checks them all)', () => {
    const net = (rpm: number) => autoTorque(rpm, 1) - autoFriction(rpm);
    expect(net(3500)).toBeCloseTo(17, 1);
    const kw = (rpm: number) => (net(rpm) * rpm) / RPM / 1000;
    expect(kw(5000)).toBeCloseTo(7.6, 1);
    // A sixth of the Ambassador's.
    expect(net(3500)).toBeLessThan(108 / 6);
  });

  it('pull-starts: cold it needs the choke; it idles about 1200 rpm, puffing smoke; choked warm it floods', () => {
    const cold = newAutorickshaw({ x: 0, z: 0, heading: 0 });
    let tries = cold;
    for (let i = 0; i < 5; i += 1)
      tries = pullStart(tries, AUTO_IDLE, () => 0.5);
    expect(tries.engine).toBe('stopped');
    const running = started();
    expect(running.engine).toBe('running');
    let idling = running;
    for (let t = 0; t < 5; t += STEP)
      idling = stepAutorickshaw(idling, AUTO_IDLE, STEP, FLAT, sure);
    const rpm = idling.engineSpin * RPM;
    expect(rpm).toBeGreaterThan(900);
    expect(rpm).toBeLessThan(1600);
    expect(idling.smoke).toBeGreaterThan(0.05);
    const warm = { ...newAutorickshaw({ x: 0, z: 0, heading: 0 }), head: 90 };
    let flooded = warm;
    for (let i = 0; i < 4; i += 1)
      flooded = pullStart(flooded, { ...AUTO_IDLE, choke: true }, () => 0.99);
    expect(flooded.flooded).toBeGreaterThan(0.6);
  });

  it('drives off in first, changes up on the twist grip, and tops out near 50 km/h on the flat', () => {
    const { peakKmh, gear, events } = drive(started(), 60);
    expect(gear).toBe('4');
    expect(peakKmh).toBeGreaterThan(44);
    expect(peakKmh).toBeLessThan(60);
    expect(events).not.toContain('stalled');
    // Dropping the clutch at idle in fourth from rest stalls it.
    let stall = started();
    for (let t = 0; t < 2; t += STEP)
      stall = stepAutorickshaw(
        stall,
        { ...AUTO_IDLE, parked: false, gear: '4' },
        STEP,
        FLAT,
        sure,
      );
    expect(stall.engine).toBe('stopped');
    // The twist grip without the clutch lever crunches.
    expect(canShiftAuto(started(), { ...AUTO_IDLE, gear: '1' }, '2').ok).toBe(
      false,
    );
    expect(
      canShiftAuto(started(), { ...AUTO_IDLE, gear: '1', clutch: 1 }, '2').ok,
    ).toBe(true);
  });

  it('with three passengers up a 10% climb it labours in third but climbs in first', () => {
    const full = settle({ ...started(), passengers: 3 });
    const hill = { ...FLAT, grade: 0.1 };
    const third = drive(full, 40, hill, { top: '3', shiftAt: 3000 });
    const first = drive(full, 40, hill, { top: '1' });
    expect(first.auto.speed).toBeGreaterThan(2);
    expect(third.auto.speed).toBeLessThan(first.auto.speed + 4);
    // Laden, it is far slower than empty on the same climb in first.
    const empty = drive(started(), 40, hill, { top: '1' });
    expect(empty.auto.speed).toBeGreaterThanOrEqual(first.auto.speed - 0.2);
    expect(full.corners['rear-left'].compression).toBeGreaterThan(
      started().corners['rear-left'].compression,
    );
  });

  it('tips over in a hard turn at speed, not at a crawl; it tips at about 0.6 g, sooner than a car would slide', () => {
    const empty = started();
    const threshold = tipThreshold(empty);
    expect(threshold).toBeGreaterThan(0.45);
    expect(threshold).toBeLessThan(0.75);
    const turn = (kmh: number) => {
      let auto: Autorickshaw = {
        ...empty,
        speed: kmh / 3.6,
        wheelSpin: kmh / 3.6 / AUTO.wheelRadius,
      };
      const events: string[] = [];
      for (let t = 0; t < 2 && !auto.tipped; t += STEP) {
        auto = stepAutorickshaw(
          auto,
          {
            ...AUTO_IDLE,
            parked: false,
            gear: '3',
            throttle: 0.4,
            steer: 0.35,
          },
          STEP,
          FLAT,
          sure,
        );
        events.push(...auto.events);
      }
      return { auto, events };
    };
    const fast = turn(35);
    expect(fast.events).toContain('wheel-lifted');
    expect(fast.auto.tipped).toBe(true);
    // A left turn throws it over to its right, and it stays on that side as it slides to a stop.
    expect(fast.auto.tippedTo).toBe(1);
    let lying = fast.auto;
    for (let t = 0; t < 1; t += STEP)
      lying = stepAutorickshaw(
        lying,
        { ...AUTO_IDLE, parked: false },
        STEP,
        FLAT,
        sure,
      );
    expect(lying.tippedTo).toBe(1);
    expect(lying.body.glass['mirror-right']).toBe('broken');
    expect(rightAuto(lying).tippedTo).toBe(0);
    expect(turn(10).auto.tipped).toBe(false);
  });

  it('brakes: the pedal stops it from 40 km/h in under 15 m; parked on a slope the lever holds it; it never rolls back on the flat by itself', () => {
    let auto: Autorickshaw = {
      ...started(),
      speed: 40 / 3.6,
      wheelSpin: 40 / 3.6 / AUTO.wheelRadius,
    };
    const from = auto.odometer;
    for (let t = 0; t < 5; t += STEP)
      auto = stepAutorickshaw(
        auto,
        { ...AUTO_IDLE, parked: false, brake: 1, clutch: 1 },
        STEP,
        FLAT,
        sure,
      );
    expect(auto.speed).toBe(0);
    expect(auto.odometer - from).toBeLessThan(15);
    let still = started();
    for (let t = 0; t < 5; t += STEP)
      still = stepAutorickshaw(
        still,
        { ...AUTO_IDLE, parked: false },
        STEP,
        FLAT,
        sure,
      );
    expect(Math.abs(still.speed)).toBeLessThan(0.01);
    let held = started();
    for (let t = 0; t < 5; t += STEP)
      held = stepAutorickshaw(
        held,
        AUTO_IDLE,
        STEP,
        { ...FLAT, grade: 0.08 },
        sure,
      );
    expect(Math.abs(held.speed)).toBeLessThan(0.05);
  });

  it('the battery lights the lamp engine off; the magneto brightens it with revs; a flat battery leaves only the magneto; blown, none; the smoke follows the mixture and the choke', () => {
    const off = lampLight('ok', 0, false);
    expect(off).toBeGreaterThan(0.5);
    expect(lampLight('ok', 1200, true)).toBeGreaterThan(0.5);
    expect(lampLight('ok', 4000, true)).toBeGreaterThan(off + 0.25);
    expect(lampLight('ok', 0, false, 0, false)).toBe(0);
    expect(lampLight('ok', 1200, true, 0, false)).toBeLessThan(0.1);
    expect(lampLight('blown', 4000, true)).toBe(0);
    expect(lampLight('dim', 4000, true)).toBeLessThan(0.5);
    const base = {
      mix: AUTO.mix.right,
      wear: 0,
      plug: 0,
      head: 90,
      engine: 'running' as const,
    };
    const warm = exhaustSmoke(base, 0, false);
    expect(exhaustSmoke({ ...base, head: 28 }, 0, true)).toBeGreaterThan(
      warm + 0.3,
    );
    expect(exhaustSmoke({ ...base, mix: 0.06 }, 0, false)).toBeGreaterThan(
      warm,
    );
    expect(exhaustSmoke({ ...base, engine: 'stopped' }, 0, false)).toBe(0);
  });

  it('springs and dampers: worn dampers keep it bouncing, a broken spring lets that corner down onto its stop', () => {
    const bounce = (worn: boolean) => {
      let auto = started();
      auto = {
        ...auto,
        corners: {
          ...auto.corners,
          'rear-left': {
            ...auto.corners['rear-left'],
            wornDamper: worn,
            rate: 0.6,
          },
        },
      };
      let late = 0;
      for (let t = 0; t < 2; t += STEP) {
        auto = stepAutorickshaw(auto, AUTO_IDLE, STEP, FLAT, sure);
        if (t > 1)
          late = Math.max(late, Math.abs(auto.corners['rear-left'].rate));
      }
      return late;
    };
    expect(bounce(true)).toBeGreaterThan(bounce(false) * 3);
    const broken = started();
    const sagged = settle({
      ...broken,
      corners: {
        ...broken.corners,
        'rear-right': { ...broken.corners['rear-right'], spring: 'broken' },
      },
    });
    expect(sagged.corners['rear-right'].compression).toBeCloseTo(
      AUTO.suspension.travel.rear,
      3,
    );
  });

  it('starved of oil and worked hot it seizes', () => {
    let auto: Autorickshaw = { ...started(), mix: 0.002, head: 160 };
    auto = stepAutorickshaw(
      auto,
      { ...AUTO_IDLE, throttle: 1 },
      STEP,
      FLAT,
      sure,
    );
    expect(auto.engine).toBe('seized');
    expect(pullStart(auto, AUTO_IDLE, sure).engine).toBe('seized');
  });

  it('a step of no time changes nothing (no NaN)', () => {
    const auto = started();
    const same = stepAutorickshaw(
      auto,
      { ...AUTO_IDLE, throttle: 1 },
      0,
      FLAT,
      sure,
    );
    expect(same.speed).toBe(auto.speed);
    expect(Number.isFinite(same.x)).toBe(true);
    expect(Number.isFinite(same.corners.front.compression)).toBe(true);
  });

  it('a buttoned rain sheet bellies and flutters more the faster the air, hardly at all standing still', () => {
    const still = sheetFlap(0);
    const town = sheetFlap(8);
    const fast = sheetFlap(15);
    expect(still.amplitude).toBe(0);
    expect(still.hertz).toBe(0);
    expect(town.belly).toBeGreaterThan(0.01);
    expect(fast.belly).toBeGreaterThan(town.belly);
    expect(fast.amplitude).toBeGreaterThan(town.amplitude);
    expect(fast.hertz).toBeGreaterThan(town.hertz);
    // Stiff: never more than a few centimetres.
    expect(fast.belly).toBeLessThanOrEqual(0.06);
  });

  it('into a wall at 25 km/h, full: the headlamp goes, the driver and the bench hurt', () => {
    let auto: Autorickshaw = {
      ...newAutorickshaw({ x: 0, z: 0, heading: 0 }),
      passengers: 3,
      speed: 25 / 3.6,
      wheelSpin: 25 / 3.6 / AUTO.wheelRadius,
    };
    const contact = contactForTests('auto');
    for (let t = 0; t < 2; t += STEP)
      auto = stepAutorickshaw(
        auto,
        { ...AUTO_IDLE, parked: false },
        STEP,
        {
          ...FLAT,
          obstacles: [
            { kind: 'wall', box: { minX: 5, maxX: 6, minZ: -5, maxZ: 5 } },
          ],
          contact,
        },
        sure,
      );
    expect(auto.broken).toContain('headlamp');
    expect(auto.lamp).toBe('blown');
    expect(auto.injuries.every((severity) => severity !== 'none')).toBe(true);
    expect(auto.crashes).toBeGreaterThan(0);
  });

  it('dents where it hits and cracks or breaks the windscreen head-on by the speed', () => {
    const wall = {
      kind: 'wall' as const,
      box: { minX: 5, maxX: 6, minZ: -5, maxZ: 5 },
    };
    const into = (speed: number) => {
      let auto: Autorickshaw = {
        ...newAutorickshaw({ x: 0, z: 0.3, heading: 0 }),
        speed,
        wheelSpin: speed / AUTO.wheelRadius,
      };
      const contact = contactForTests('auto');
      for (let t = 0; t < 3; t += STEP)
        auto = stepAutorickshaw(
          auto,
          { ...AUTO_IDLE, parked: false },
          STEP,
          {
            ...FLAT,
            obstacles: [wall],
            contact,
          },
          sure,
        );
      return auto.body;
    };
    const slow = into(2.5);
    expect(slow.dents.length).toBeGreaterThan(0);
    expect(slow.glass.windscreen).toBe('whole');
    // Struck ahead, a little right of its middle (it was 0.3 m to the right of the wall's centre line).
    expect(slow.dents[0]?.along ?? 0).toBeGreaterThan(0.9);
    const cracked = into(5.5);
    expect(cracked.glass.windscreen).toBe('cracked');
    expect(cracked.dents[0]?.depth ?? 0).toBeGreaterThan(
      slow.dents[0]?.depth ?? 0,
    );
    expect(into(10).glass.windscreen).toBe('broken');
  });

  it('shakes on its mounts with the engine: hardest at idle, easing with the revs, more worn, jolting on a fouled plug, still when off', () => {
    const most = (rpm: number, wear = 0, plug = 0, running = true) => {
      let peak = 0;
      for (let t = 0; t < 1; t += 0.0005)
        peak = Math.max(
          peak,
          Math.abs(engineShake(rpm, running, wear, plug, t).roll),
        );
      return peak;
    };
    expect(most(1200)).toBeGreaterThan(0.003);
    expect(most(1200)).toBeLessThan(0.01);
    expect(most(4500)).toBeLessThan(most(1200) * 0.5);
    expect(most(1200, 0.8)).toBeGreaterThan(most(1200) * 1.3);
    expect(most(1200, 0, 0.9)).toBeGreaterThan(most(1200) * 1.5);
    expect(most(1200, 0, 0, false)).toBe(0);
    // It jogs at the firing rate: a two-stroke fires every turn (20 a second at 1200 rpm).
    const at = (t: number) => engineShake(1200, true, 0, 0, t).lift;
    expect(at(0.0125)).toBeGreaterThan(0);
    expect(at(0.0125 + 1 / 20)).toBeCloseTo(at(0.0125), 6);
  });

  it('runs the main tank dry and sputters out; on reserve it runs on the last of it, then will not start dry', () => {
    const revving: AutoControls = { ...AUTO_IDLE, throttle: 0.6 };
    let auto: Autorickshaw = { ...started(), fuel: AUTO.reserve + 0.002 };
    const events: string[] = [];
    for (let t = 0; t < 120 && auto.engine === 'running'; t += STEP) {
      auto = stepAutorickshaw(auto, revving, STEP, FLAT, sure);
      events.push(...auto.events);
    }
    expect(events).toContain('out-of-fuel');
    expect(auto.engine).not.toBe('running');
    // The reserve still holds its litre: on reserve it starts and runs.
    expect(auto.fuel).toBeGreaterThan(AUTO.reserve * 0.9);
    const onReserve: AutoControls = { ...revving, tap: 'reserve' };
    auto = { ...auto, fuel: 0.002 };
    for (let i = 0; i < 6 && auto.engine !== 'running'; i += 1)
      auto = pullStart(auto, { ...onReserve, throttle: 0 }, sure);
    expect(auto.engine).toBe('running');
    for (let t = 0; t < 120 && auto.engine === 'running'; t += STEP)
      auto = stepAutorickshaw(auto, onReserve, STEP, FLAT, sure);
    expect(auto.engine).not.toBe('running');
    expect(auto.fuel).toBe(0);
    for (let i = 0; i < 6; i += 1)
      auto = pullStart(auto, { ...onReserve, throttle: 0 }, sure);
    expect(auto.engine).not.toBe('running');
  });
});
