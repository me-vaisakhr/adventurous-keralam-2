import { describe, expect, it } from 'vitest';
import { AUTO_FIRE_LAYOUT } from './autorickshaw.js';
import {
  burntAway,
  freshFire,
  onFire,
  spill,
  stepVehicleFire,
  VEHICLE_FIRE,
  VEHICLE_FUELS,
  type VehicleFire,
  type VehicleFireWorld,
  type VehicleLayout,
} from './vehicle-fire.js';
import { light } from './fire.js';

const layout = AUTO_FIRE_LAYOUT;
const world = (over: Partial<VehicleFireWorld> = {}): VehicleFireWorld => ({
  seconds: 0.1,
  air: { wind: 1, rain: 0 },
  tankLitres: 8,
  tapOpen: true,
  exhaust: 60,
  onSide: false,
  scraping: false,
  spark: false,
  water: 0,
  sand: false,
  ...over,
});
const run = (
  seconds: number,
  start: VehicleFire,
  over: Partial<VehicleFireWorld> = {},
  litres = { left: 8 },
) => {
  let fire = start;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += 0.1) {
    const step = stepVehicleFire(
      fire,
      layout,
      world({ ...over, tankLitres: litres.left }),
    );
    fire = step.fire;
    litres.left -= step.taken;
    events.push(...step.fire.events);
  }
  return { fire, events, litres: litres.left };
};

describe('a vehicle on fire', () => {
  it('does not burn while the petrol stays in its tank, even near a flame', () => {
    const { fire, litres } = run(30, freshFire(layout), { spark: true });
    expect(onFire(fire)).toBe(false);
    expect(litres).toBe(8);
  });

  it('a cracked line drips on the hot exhaust and lights; the fire takes the seats, the hood, the tyres', () => {
    const cracked = { ...freshFire(layout), lineCracked: true };
    // A cold engine: the drip only pools.
    const cold = run(20, cracked);
    expect(cold.fire.parts.petrol.mass).toBeGreaterThan(0);
    expect(onFire(cold.fire)).toBe(false);
    const hot = run(240, cracked, { exhaust: 350 });
    expect(hot.events).toContain('petrol-lit');
    // The fire on the engine burns the rubber line through and the tank drains into it.
    expect(hot.fire.lineHeated).toBeGreaterThan(VEHICLE_FIRE.lineBurns);
    expect(hot.events).toContain('seats-lit');
    expect(hot.events).toContain('hood-lit');
    expect(hot.fire.scorch.rear).toBeGreaterThan(0.3);
    // The tap shut: no drip, no fire.
    expect(
      onFire(run(120, cracked, { exhaust: 350, tapOpen: false }).fire),
    ).toBe(false);
  });

  it('a split tank spilt and lit by sparks: the tank heats, vents, then splits and dumps the rest in a flare; no explosion', () => {
    const split = {
      ...freshFire(layout),
      tank: { temp: 30, split: true, venting: false },
    };
    const { fire, events, litres } = run(300, split, { scraping: true });
    expect(events).toContain('petrol-lit');
    expect(events).toContain('tank-venting');
    expect(litres).toBe(0);
    expect(fire.tank.temp).toBeGreaterThan(VEHICLE_FIRE.vents);
    expect(events).toContain('seats-lit');
    expect(fire.glassCracked).toBe(true);
    // In the end it burns out: the seats and hood gone, the petrol spent.
    // The seats and hood burn in minutes; the tyres smoulder on for most of an hour.
    const after = run(900, fire, {}, { left: 0 });
    expect(burntAway(after.fire, 'seats')).toBeGreaterThan(0.8);
    expect(burntAway(after.fire, 'hood')).toBeGreaterThan(0.8);
    expect(after.fire.parts.petrol.mass).toBeLessThan(0.05);
    expect(onFire(run(3600, after.fire, {}, { left: 0 }).fire)).toBe(false);
  });

  it('water scatters burning petrol but puts out the seats; sand smothers the petrol', () => {
    const split = {
      ...freshFire(layout),
      tank: { temp: 30, split: true, venting: false },
    };
    const burning = run(20, split, { spark: true });
    expect(burning.fire.parts.petrol.phase).not.toBe('unlit');
    const watered = run(1, burning.fire, { water: 5 });
    expect(watered.events).toContain('petrol-spreads');
    expect(watered.fire.parts.petrol.phase).not.toBe('unlit');
    const sanded = stepVehicleFire(burning.fire, layout, world({ sand: true }));
    expect(sanded.fire.parts.petrol.phase).toBe('unlit');
    expect(sanded.fire.events).toContain('smothered');
  });
});

describe('a car on fire: oil, the loom and the bulkhead', () => {
  /** A car's layout: the engine in front behind a steel bulkhead, the loom over the manifold, the cabin behind. */
  const car: VehicleLayout = {
    tank: { along: -1.75, across: -0.35, height: 0.5 },
    engine: { along: 1.3, across: -0.25, height: 0.55 },
    wiring: { along: 1.0, across: 0, height: 0.8 },
    seats: [
      { along: 0.5, across: 0, height: 0.9 },
      { along: -0.1, across: 0, height: 0.6 },
    ],
    hood: { along: -0.1, across: 0, height: 1.4 },
    tyres: [{ along: 1.235, across: -0.68, height: 0.33 }],
    zones: {
      front: { along: 1.2, across: 0, height: 0.95 },
      sides: { along: 0, across: 0.83, height: 0.8 },
      rear: { along: -2.0, across: 0, height: 0.85 },
    },
    masses: { seats: 25, hood: 0, tyres: 32, wiring: 6 },
    bulkhead: { along: 0.7, passes: 0.15, givesWay: 120 },
  };
  const step = (fire: VehicleFire, over: Partial<VehicleFireWorld> = {}) =>
    stepVehicleFire(fire, car, world({ tapOpen: false, exhaust: 0, ...over }))
      .fire;

  it('a layout without a loom or oil never burns them (the autorickshaw carries none)', () => {
    const fire = freshFire(layout);
    expect(fire.parts.oil.mass).toBe(0);
    expect(fire.parts.wiring.mass).toBe(0);
  });

  it('oil spilt on the engine burns once lit, and lights the loom over it', () => {
    let fire = spill(freshFire(car), 'oil', 0.3);
    expect(fire.parts.oil.mass).toBeCloseTo(0.3);
    fire = {
      ...fire,
      parts: { ...fire.parts, oil: light(fire.parts.oil, VEHICLE_FUELS.oil) },
    };
    const events: string[] = [];
    for (let t = 0; t < 120; t += 0.1) {
      fire = step(fire);
      events.push(...fire.events);
    }
    expect(events).toContain('wiring-lit');
  });

  it('the steel bulkhead keeps an engine fire out of the cabin for a minute or more, until its seals burn through', () => {
    let fire = freshFire(car);
    fire = {
      ...fire,
      parts: {
        ...fire.parts,
        wiring: light(fire.parts.wiring, VEHICLE_FUELS.wiring),
      },
    };
    let seatsAt: number | undefined;
    for (let t = 0; t < 900 && seatsAt === undefined; t += 0.1) {
      fire = step(fire);
      if (fire.events.includes('seats-lit')) seatsAt = t;
    }
    expect(seatsAt).toBeDefined();
    expect(seatsAt ?? 0).toBeGreaterThan(45);
    expect(fire.bulkheadHeated).toBeGreaterThan(0);
  });

  it('spilt petrol lies where it was spilt', () => {
    const at = { along: -1.64, across: -0.84, height: 0.02 };
    const fire = spill(freshFire(car), 'petrol', 0.5, at);
    expect(fire.pool).toEqual(at);
    expect(fire.parts.petrol.mass).toBeCloseTo(0.5);
  });
});
