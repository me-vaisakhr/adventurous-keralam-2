import { beforeAll, describe, expect, it } from 'vitest';
import type { Rapier } from '../contact/rapier.js';
import { rapierForTests } from '../contact/rapier.test-support.js';
import { ContactWorld } from '../contact/world.js';
import {
  IDLE_BICYCLE,
  newBicycle,
  stepBicycle,
  type Bicycle,
  type BicycleControls,
} from '../bicycle.js';
import { JEEP_IDLE, newJeep, stepJeep, type Jeep } from '../jeep.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
} from './ambassador.js';
import { AMBASSADOR_MK4 } from './specs/ambassador-mk4.js';

/**
 * Vehicles against each other through one contact world (contact/world.ts, kit/crash.ts): both bodies dynamic, so
 * they share the blow's momentum; each records its own blow (`vehicle`), scaled by the other's mass (crash.ts).
 */

let rapier: Rapier;
beforeAll(async () => {
  rapier = await rapierForTests();
});

const FRAME = 1 / 60;
const COASTING: AmbassadorInput = {
  ...IDLE_INPUT,
  key: 'on',
  handbrake: false,
};
const PARKED: AmbassadorInput = { ...IDLE_INPUT };

/** A Mark 4 going at `kmh`, the engine running in third, the foot off. */
function going(
  at: { x: number; z: number; heading: number },
  kmh: number,
): Ambassador {
  const car = newAmbassador(at);
  const speed = kmh / 3.6;
  return {
    ...car,
    speed,
    wheelSpin: speed / AMBASSADOR_MK4.wheelRadius,
    power: {
      ...car.power,
      phase: 'running',
      engineSpin: 230,
      runningFor: 1,
      gear: '3',
    },
  };
}

const worldOf = (contacts: ContactWorld, id: string) => ({
  groundAt: () => 'tar' as const,
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles: [],
  contact: contacts.vehicle(id),
});

/** Two Mark 4s stepped frame by frame in one contact world, `a` first each frame: every frame of each. */
function meet(
  a: { car: Ambassador; input: AmbassadorInput },
  b: { car: Ambassador; input: AmbassadorInput },
  seconds: number,
): { a: Ambassador[]; b: Ambassador[] } {
  const contacts = new ContactWorld(rapier);
  const out = { a: [] as Ambassador[], b: [] as Ambassador[] };
  let carA = a.car;
  let carB = b.car;
  const worldA = worldOf(contacts, 'a');
  const worldB = worldOf(contacts, 'b');
  for (let t = 0; t < seconds; t += FRAME) {
    carA = stepAmbassador(carA, a.input, FRAME, worldA);
    carB = stepAmbassador(carB, b.input, FRAME, worldB);
    out.a.push(carA);
    out.b.push(carB);
  }
  contacts.free();
  return out;
}

const last = <T>(frames: readonly T[]): T => {
  const each = frames[frames.length - 1];
  if (each === undefined) throw new Error('no frames');
  return each;
};
const firstCrash = <T extends { crash: unknown }>(frames: readonly T[]) =>
  frames.find((each) => each.crash !== undefined);

describe('vehicles against each other', () => {
  it('two Mark 4s head on at 30 km/h each: both near stopped, each records the other car', () => {
    const { a, b } = meet(
      { car: going({ x: -6, z: 0, heading: 0 }, 30), input: COASTING },
      { car: going({ x: 6, z: 0, heading: Math.PI }, 30), input: COASTING },
      1.5,
    );
    const crashA = firstCrash(a)?.crash;
    const crashB = firstCrash(b)?.crash;
    expect(crashA?.with).toBe('vehicle');
    expect(crashB?.with).toBe('vehicle');
    // Equal masses: each takes about its own speed, closing at 60 km/h.
    expect(crashA?.kmh).toBeGreaterThan(50);
    expect(crashA?.deltaV).toBeGreaterThan(7);
    expect(crashA?.deltaV).toBeLessThan(11);
    expect(Math.abs(last(a).speed)).toBeLessThan(1.5);
    expect(Math.abs(last(b).speed)).toBeLessThan(1.5);
  });

  it('a T-bone at 40 km/h spins the struck car and shoves it along', () => {
    // The struck car parked across the way (facing −z), struck in its rear half, 1 m behind its middle.
    const { b } = meet(
      { car: going({ x: -7, z: 0, heading: 0 }, 40), input: COASTING },
      {
        car: newAmbassador({ x: 0, z: -1, heading: Math.PI / 2 }),
        input: PARKED,
      },
      1.5,
    );
    const struck = firstCrash(b);
    expect(struck?.crash?.with).toBe('vehicle');
    // Struck in its side behind its middle, it turns (about 10°), shoved along +x on its tyres.
    expect(Math.abs(last(b).heading - Math.PI / 2)).toBeGreaterThan(0.05);
    expect(last(b).x).toBeGreaterThan(0.3);
  });

  it('a bicycle ridden into a parked jeep: its rider thrown, the jeep barely moved', () => {
    const contacts = new ContactWorld(rapier);
    const jeepWorld = {
      groundAt: () => 'tar' as const,
      wetness: 0,
      grade: 0,
      air: 28,
      obstacles: [],
      contact: contacts.vehicle('jeep'),
    };
    const bikeWorld = {
      ground: () => 'tar' as const,
      grade: 0,
      wetness: 0,
      obstacles: [],
      contact: contacts.vehicle('bike'),
    };
    // The jeep parked across the bicycle's way, 3 m ahead.
    let jeep: Jeep = newJeep(4, 0, Math.PI / 2);
    let bike: Bicycle = {
      ...newBicycle(0, 0, 0),
      standDown: false,
      speed: 20 / 3.6,
    };
    const riding: BicycleControls = {
      ...IDLE_BICYCLE,
      riding: 'ridden',
      cadence: 60,
    };
    const start = { x: jeep.x, z: jeep.z };
    let crash: Bicycle['crash'];
    let jeepCrash: Jeep['crash'];
    for (let t = 0; t < 1.5; t += FRAME) {
      jeep = stepJeep(jeep, JEEP_IDLE, FRAME, jeepWorld);
      bike = stepBicycle(bike, riding, bikeWorld, FRAME, () => 0.99).bike;
      crash ??= bike.crash;
      jeepCrash ??= jeep.crash;
    }
    contacts.free();
    expect(crash?.with).toBe('vehicle');
    expect(bike.thrown[0]).toBe(true);
    expect(bike.fallen).toBe(true);
    // The jeep, sixteen times its mass, hardly felt it.
    expect(Math.hypot(jeep.x - start.x, jeep.z - start.z)).toBeLessThan(0.1);
    expect(jeepCrash?.with).toBe('vehicle');
    expect(jeepCrash?.deltaV ?? 0).toBeLessThan(0.6);
  });
});
