import { describe, expect, it } from 'vitest';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
} from './ambassador.js';
import {
  bodyRockSpec,
  engineRockOnMounts,
  newBodyRock,
  stepBodyRock,
  type BodyRock,
} from './body-rock.js';
import {
  AMBASSADOR_MK4,
  AMBASSADOR_MK4_MOUNTS,
  AMBASSADOR_MK4_ROCK,
  AMBASSADOR_MK4_SUSPENSION,
} from './specs/ambassador-mk4.js';
import { RPM } from './units.js';

const SPEC = bodyRockSpec(
  AMBASSADOR_MK4_SUSPENSION,
  AMBASSADOR_MK4_MOUNTS,
  AMBASSADOR_MK4_ROCK,
  AMBASSADOR_MK4.power.engine.inertia,
);
const DEG = 180 / Math.PI;
const FRAME = 1 / 60;
const world: AmbassadorWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles: [],
};

/** One frame of the car and its body's rock, recorded. */
interface Sample {
  t: number;
  roll: number;
  /** The engine's roll on its mounts (rad). */
  engine: number;
  rpm: number;
  phase: Ambassador['power']['phase'];
}

/**
 * Drives the car through `script` (each step an input held for its seconds) at `frame` a step, stepping the body's
 * rock with it each frame as the client does; returns every frame's roll (rad) and revs.
 */
function run(
  start: Ambassador,
  script: readonly [Partial<AmbassadorInput>, number][],
  options: { frame?: number; mounts?: number } = {},
): { samples: Sample[]; car: Ambassador; rock: BodyRock } {
  const frame = options.frame ?? FRAME;
  let car = start;
  const rock = newBodyRock();
  const samples: Sample[] = [];
  let t = 0;
  for (const [input, seconds] of script) {
    const held = {
      ...IDLE_INPUT,
      seats: [true, false, false, false],
      ...input,
    };
    for (let s = 0; s < seconds - 1e-9; s += frame) {
      car = stepAmbassador(car, held, frame, world);
      stepBodyRock(
        SPEC,
        rock,
        {
          phase: car.power.phase,
          engineSpin: car.power.engineSpin,
          shakePhase: car.shakePhase,
          stoppedFor: car.power.stoppedFor,
          mounts: options.mounts ?? 1,
        },
        frame,
      );
      t += frame;
      samples.push({
        t,
        roll: rock.roll,
        engine: engineRockOnMounts(rock),
        rpm: car.power.engineSpin * RPM,
        phase: car.power.phase,
      });
    }
  }
  return { samples, car, rock };
}

const warmCar = (): Ambassador => {
  const car = newAmbassador({ x: 0, z: 0, heading: 0 });
  return { ...car, power: { ...car.power, coolant: 80 } };
};
/** Cold without the choke it cranks on and on (`catchAfter.cold` 15 s): steady cranking to look at. */
const coldCar = (): Ambassador => {
  const car = newAmbassador({ x: 0, z: 0, heading: 0 });
  return { ...car, power: { ...car.power, coolant: 20 } };
};

const between = (samples: readonly Sample[], from: number, to: number) =>
  samples.filter((each) => each.t >= from && each.t < to);
const most = (samples: readonly Sample[]) =>
  Math.max(...samples.map((each) => Math.abs(each.roll)));
const rollOf = (each: Sample) => each.roll;
const engineOf = (each: Sample) => each.engine;
const caughtAt = (samples: readonly Sample[]): number =>
  samples.find((each) => each.phase === 'running')?.t ?? Infinity;
/** How many times a second the roll (or `of`) crosses its own mean, halved: its frequency (Hz). */
function frequency(
  samples: readonly Sample[],
  of: (each: Sample) => number = rollOf,
): number {
  const values = samples.map(of);
  const mean = values.reduce((sum, each) => sum + each, 0) / values.length;
  let crossings = 0;
  for (let k = 1; k < values.length; k += 1) {
    const before = (values[k - 1] ?? mean) - mean;
    const now = (values[k] ?? mean) - mean;
    if (before < 0 !== now < 0) crossings += 1;
  }
  const span = (samples.at(-1)?.t ?? 0) - (samples[0]?.t ?? 0);
  return crossings / 2 / span;
}

describe('the body rocking on its springs with the engine', () => {
  it('takes its roll stiffness and damping from the springs and dampers at the wheels', () => {
    // Σ k·across² and Σ c·across² over the four corners.
    expect(SPEC.body.stiffness).toBeCloseTo(
      2 * (15000 + 16000) * 0.675 ** 2,
      0,
    );
    expect(SPEC.body.damping).toBeCloseTo(2 * (1200 + 1300) * 0.675 ** 2, 0);
    const hz =
      Math.sqrt(SPEC.body.stiffness / SPEC.body.inertia) / (2 * Math.PI);
    expect(hz).toBeGreaterThan(1);
    expect(hz).toBeLessThan(1.6);
  });

  it('chugs side to side while cranking, every other compression hardest', () => {
    const { samples } = run(coldCar(), [[{ key: 'start' }, 3]]);
    const steady = between(samples, 1, 3);
    expect(steady.every((each) => each.phase === 'cranking')).toBe(true);
    const rpm = steady.reduce((sum, each) => sum + each.rpm, 0) / steady.length;
    // A four-stroke four compresses a cylinder every half turn: the engine and the body chug to each pair, a hard
    // compression and a softer one (near the engine's own rocking frequency on its mounts).
    const pairs = rpm / 60;
    for (const of of [rollOf, engineOf]) {
      expect(frequency(steady, of)).toBeGreaterThan(pairs * 0.8);
      expect(frequency(steady, of)).toBeLessThan(pairs * 1.2);
    }
    // The engine rocks most of a degree; the body, heavy and above its own roll's frequency, a hundredth or so.
    expect(
      Math.max(...steady.map((each) => Math.abs(each.engine))) * DEG,
    ).toBeGreaterThan(0.4);
    expect(most(steady) * DEG).toBeGreaterThan(0.005);
    expect(most(steady) * DEG).toBeLessThan(0.05);
  });

  it('rolls over on its springs as it catches and flares, the right side down, and settles', () => {
    const { samples } = run(warmCar(), [
      [{ key: 'start' }, 1.2],
      [{ key: 'on' }, 4],
    ]);
    const caught = caughtAt(samples);
    expect(caught).toBeLessThan(1);
    // The revs flare well over the idle and fall back.
    const flare = Math.max(
      ...between(samples, caught, caught + 1.5).map((each) => each.rpm),
    );
    expect(flare).toBeGreaterThan(1100);
    expect(flare).toBeLessThan(1450);
    const catching = between(samples, caught, caught + 1);
    const deepest = Math.min(...catching.map((each) => each.roll));
    // The crank spinning up clockwise (seen from the front) rolls the body the other way: the right side down.
    expect(-deepest * DEG).toBeGreaterThan(0.08);
    expect(-deepest * DEG).toBeLessThan(0.25);
    expect(most(catching)).toBeCloseTo(-deepest, 9);
    // A second and a half on it has all but settled, and idling it rests.
    expect(most(between(samples, caught + 1.5, caught + 2))).toBeLessThan(
      -deepest * 0.15,
    );
    expect(most(between(samples, caught + 3.5, caught + 4)) * DEG).toBeLessThan(
      0.01,
    );
  });

  it('rolls against a blip of the throttle, then rocks back as the revs fall', () => {
    const { samples } = run(warmCar(), [
      [{ key: 'start' }, 1.2],
      [{ key: 'on' }, 4],
      [{ key: 'on', throttle: 1 }, 0.3],
      [{ key: 'on' }, 2],
    ]);
    const blip = 5.2;
    const rising = between(samples, blip, blip + 0.4);
    const falling = between(samples, blip + 0.4, blip + 1.4);
    const down = Math.min(...rising.map((each) => each.roll));
    const back = Math.max(...falling.map((each) => each.roll));
    expect(-down * DEG).toBeGreaterThan(0.15);
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThan(-down);
  });

  it('judders as it stops, then rests', () => {
    const { samples } = run(warmCar(), [
      [{ key: 'start' }, 1.2],
      [{ key: 'on' }, 4],
      [{ key: 'off' }, 3],
    ]);
    const off = 5.2;
    const stopping = between(samples, off, off + 0.6);
    // The crank slowing rolls the body back the other way, the right side up; the last turns' compressions judder the
    // engine back and forth on its mounts.
    const back = Math.max(...stopping.map(rollOf));
    expect(back * DEG).toBeGreaterThan(0.03);
    expect(back * DEG).toBeLessThan(0.2);
    expect(most(stopping)).toBeCloseTo(back, 9);
    expect(frequency(stopping, engineOf)).toBeGreaterThan(3);
    expect(most(between(samples, off + 2.5, off + 3)) * DEG).toBeLessThan(
      0.005,
    );
  });

  it('passes more on through worn mounts, collapsed onto their stops', () => {
    const script: [Partial<AmbassadorInput>, number][] = [
      [{ key: 'start' }, 3],
    ];
    const sound = most(between(run(coldCar(), script).samples, 1, 3));
    const worn = most(
      between(run(coldCar(), script, { mounts: 0.1 }).samples, 1, 3),
    );
    expect(worn).toBeGreaterThan(sound * 1.5);
  });

  it('rocks the same at 30 or 120 frames a second', () => {
    const script: [Partial<AmbassadorInput>, number][] = [
      [{ key: 'start' }, 1.2],
      [{ key: 'on' }, 2],
    ];
    const at = (frame: number) =>
      most(run(warmCar(), script, { frame }).samples);
    const sixty = at(1 / 60);
    expect(at(1 / 30)).toBeCloseTo(sixty, 3);
    expect(at(1 / 120)).toBeCloseTo(sixty, 3);
  });

  it('leans the engine on its mounts against its spin-up, more than the body', () => {
    const { samples, rock } = run(warmCar(), [
      [{ key: 'start' }, 1.2],
      [{ key: 'on' }, 4],
      [{ key: 'on', throttle: 1 }, 0.15],
    ]);
    expect(samples.at(-1)?.rpm ?? 0).toBeGreaterThan(1200);
    expect(engineRockOnMounts(rock)).toBeLessThan(0);
    expect(Math.abs(engineRockOnMounts(rock))).toBeGreaterThan(
      Math.abs(rock.roll),
    );
  });
  it('takes a state put in its place as it is, not as a jolt', () => {
    const rock = newBodyRock();
    const input = {
      phase: 'running' as const,
      engineSpin: 78,
      shakePhase: 0,
      stoppedFor: 0,
      mounts: 1,
    };
    stepBodyRock(SPEC, rock, input, FRAME);
    // The Workshop puts a stopped engine in: its spin drops to nothing in a frame.
    stepBodyRock(
      SPEC,
      rock,
      { ...input, phase: 'stopped', engineSpin: 0, stoppedFor: 5 },
      FRAME,
    );
    expect(rock.roll).toBe(0);
    expect(rock.engine).toBe(0);
  });
});
