import { describe, expect, it } from 'vitest';
import {
  AUTO_IDLE,
  newAutorickshaw,
  pullStart,
  stepAutorickshaw,
  type Autorickshaw,
  type AutoWorld,
} from './autorickshaw.js';
import {
  JEEP_IDLE,
  newJeep,
  stepJeep,
  type Jeep,
  type JeepWorld,
} from './jeep.js';
import {
  BULLET_IDLE,
  kickBullet,
  newBullet,
  nudgeKick,
  setBulletStand,
  stepBullet,
  tickle,
  type Bullet,
  type BulletControls,
  type BulletWorld,
} from './motorcycle.js';
import {
  SCOOTER_IDLE,
  kickStart,
  newScooter,
  setStand,
  stepScooter,
  type Scooter,
  type ScooterWorld,
} from './scooter.js';
import {
  newBodyRock,
  stepBodyRock,
  type BodyRockSpec,
} from './vehicle/body-rock.js';
import { engineRockReading } from './vehicle/kit/stages.js';
import { AUTO_ROCK } from './vehicle/specs/autorickshaw.js';
import { BULLET, BULLET_ROCK } from './vehicle/specs/bullet.js';
import { CHETAK_ROCK } from './vehicle/specs/chetak.js';
import { JEEP_ROCK } from './vehicle/specs/jeep.js';
import { RPM } from './vehicle/units.js';

/**
 * The start and stop lurch on the kit's engined vehicles (body-rock.ts with each one's figures): each started, left to
 * idle, blipped, settled and stopped, its body's rock stepped each frame as the client steps it.
 */
const FLAT = {
  groundAt: () => 'tar' as const,
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const STEP = 1 / 60;
const sure = () => 0;

interface Sample {
  t: number;
  /** Which part of the drive, and the engine's phase. */
  part: string;
  engine: string;
  roll: number;
}

interface Turning {
  engine: 'stopped' | 'cranking' | 'running' | 'seized';
  engineSpin: number;
  shakePhase: number;
  runningFor: number;
  stoppedFor: number;
}

/** Steps `start` through `plan` (each a part's name, its seconds and one frame's step), rocking its body with it. */
function film<V extends Turning>(
  spec: BodyRockSpec,
  start: V,
  plan: readonly [string, number, (vehicle: V, at: number) => V][],
): Sample[] {
  let next = start;
  const rock = newBodyRock();
  const samples: Sample[] = [];
  let t = 0;
  for (const [part, seconds, step] of plan)
    for (let at = 0; at < seconds - 1e-9; at += STEP) {
      next = step(next, at);
      stepBodyRock(spec, rock, engineRockReading(next), STEP);
      t += STEP;
      samples.push({ t, part, engine: next.engine, roll: rock.roll });
    }
  return samples;
}

const most = (samples: readonly Sample[]) =>
  Math.max(0, ...samples.map((each) => Math.abs(each.roll)));
/** The samples of `part` from `from` to `to` seconds into it. */
function during(samples: readonly Sample[], part: string, from = 0, to = 99) {
  const of = samples.filter((each) => each.part === part);
  const begins = of[0]?.t ?? 0;
  return of.filter((each) => each.t - begins >= from && each.t - begins < to);
}
/** The first second after it first runs: the catch. */
function catching(samples: readonly Sample[]) {
  const at = samples.find((each) => each.engine === 'running')?.t ?? Infinity;
  return samples.filter((each) => each.t >= at && each.t < at + 1);
}
/** How many times a second the roll crosses its own mean, halved: its frequency (Hz). */
function frequency(samples: readonly Sample[]): number {
  const values = samples.map((each) => each.roll);
  const mean = values.reduce((sum, each) => sum + each, 0) / values.length;
  let crossings = 0;
  for (let k = 1; k < values.length; k += 1)
    if ((values[k - 1] ?? mean) - mean < 0 !== (values[k] ?? mean) - mean < 0)
      crossings += 1;
  return crossings / 2 / ((samples.at(-1)?.t ?? 0) - (samples[0]?.t ?? 0));
}

const chetak = () => {
  const controls = { ...SCOOTER_IDLE, choke: true };
  const world: ScooterWorld = FLAT;
  const step = (scooter: Scooter, change = {}) =>
    stepScooter(scooter, { ...controls, ...change }, STEP, world, sure);
  return film<Scooter>(
    CHETAK_ROCK,
    setStand({ ...newScooter(), rider: true }, false),
    [
      ['still', 0.5, (s) => step(s)],
      ['idle', 6, (s, at) => step(at === 0 ? kickStart(s, controls, sure) : s)],
      ['blip', 0.4, (s) => step(s, { throttle: 1 })],
      ['settle', 8, (s) => step(s)],
      ['stop', 3, (s) => step(s, { kill: true })],
    ],
  );
};

const ON: BulletControls = { ...BULLET_IDLE, ignition: 'on' };
const bullet = () => {
  const world: BulletWorld = FLAT;
  const step = (b: Bullet, change = {}) =>
    stepBullet(b, { ...ON, ...change }, STEP, world, sure);
  /** The ritual: tickle, find compression, ease past it on the decompressor, one full kick. */
  const ritual = (b: Bullet) => {
    let next = tickle(tickle(b, ON), ON);
    for (let i = 0; i < 4 && next.crank < 0.75; i += 1)
      next = nudgeKick(next, ON);
    next = nudgeKick(next, { ...ON, decompressor: true });
    return kickBullet(next, ON, sure);
  };
  return film<Bullet>(
    BULLET_ROCK,
    setBulletStand({ ...newBullet(), rider: true }, 'up'),
    [
      ['still', 0.5, (b) => step(b)],
      ['idle', 6, (b, at) => step(at === 0 ? ritual(b) : b)],
      ['blip', 0.4, (b) => step(b, { throttle: 1 })],
      ['settle', 8, (b) => step(b)],
      ['stop', 3, (b) => step(b, { ignition: 'off' })],
    ],
  );
};

const auto = () => {
  const controls = { ...AUTO_IDLE, choke: true };
  const world: AutoWorld = FLAT;
  const step = (a: Autorickshaw, change = {}) =>
    stepAutorickshaw(a, { ...controls, ...change }, STEP, world, sure);
  return film<Autorickshaw>(
    AUTO_ROCK,
    newAutorickshaw({ x: 0, z: 0, heading: 0 }),
    [
      ['still', 0.5, (a) => step(a)],
      ['idle', 6, (a, at) => step(at === 0 ? pullStart(a, controls, sure) : a)],
      ['blip', 0.4, (a) => step(a, { throttle: 1 })],
      ['settle', 8, (a) => step(a)],
      ['stop', 3, (a) => step(a, { kill: true })],
    ],
  );
};

const jeep = () => {
  const world: JeepWorld = FLAT;
  const step = (j: Jeep, change = {}) =>
    stepJeep(j, { ...JEEP_IDLE, key: 'on', ...change }, STEP, world);
  return film<Jeep>(JEEP_ROCK, { ...newJeep(), coolant: 80 }, [
    ['still', 0.5, (j) => step(j)],
    // Cranked with the stop knob out, it turns over on the starter without catching.
    ['crank', 1.5, (j) => step(j, { key: 'start', stop: true })],
    [
      'idle',
      5,
      (j) => step(j, { key: j.engine === 'running' ? 'on' : 'start' }),
    ],
    ['blip', 0.4, (j) => step(j, { throttle: 1 })],
    ['settle', 8, (j) => step(j)],
    ['stop', 3, (j) => step(j, { stop: true })],
  ]);
};

describe('the start and stop lurch on the kit’s engined vehicles', () => {
  for (const [name, drive] of [
    ['Chetak', chetak],
    ['Bullet', bullet],
    ['autorickshaw', auto],
    ['jeep', jeep],
  ] as const)
    it(`the ${name} rocks as it catches and as it stops, more than at a steady idle, and is still after`, () => {
      const samples = drive();
      const idle = most(during(samples, 'idle', 4, 6));
      expect(most(catching(samples))).toBeGreaterThan(2 * idle);
      expect(most(during(samples, 'stop', 0, 1.2))).toBeGreaterThan(2 * idle);
      expect(most(during(samples, 'blip'))).toBeGreaterThan(idle);
      expect(most(during(samples, 'still'))).toBe(0);
      expect(most(during(samples, 'stop', 2.5))).toBeLessThan(
        0.2 * most(catching(samples)),
      );
    });

  it('the Bullet’s idle rocks it slowly, once a firing: every other turn at its slow idle', () => {
    const samples = during(bullet(), 'idle', 3, 6);
    const firing = BULLET.engine.idle / 60 / 2;
    expect(most(samples)).toBeGreaterThan(0.0002);
    expect(frequency(samples)).toBeGreaterThan(0.85 * firing);
    expect(frequency(samples)).toBeLessThan(1.15 * firing);
    // The two-strokes' quick firing is not the rock's: their idle hardly rocks the body.
    expect(most(during(chetak(), 'idle', 4, 6))).toBeLessThan(
      0.2 * most(samples),
    );
  });

  it('the jeep shudders on the starter: each compression rocks it back and forth while it cranks', () => {
    const cranking = during(jeep(), 'crank', 0.3);
    expect(cranking.every((each) => each.engine === 'cranking')).toBe(true);
    expect(most(cranking)).toBeGreaterThan(0.0003);
    // Back and forth at the compressions' pace, not a single lean.
    expect(frequency(cranking)).toBeGreaterThan(2);
  });

  it('a kicked engine’s spin jumping up turns the block the other way at once; a starter’s spin-up does not jump', () => {
    const rock = newBodyRock();
    const reading = {
      phase: 'stopped' as const,
      engineSpin: 0,
      shakePhase: 0,
      stoppedFor: 60,
      mounts: 1,
    };
    stepBodyRock(CHETAK_ROCK, rock, reading, STEP);
    const caught = {
      ...reading,
      phase: 'running' as const,
      engineSpin: 1200 / RPM,
    };
    stepBodyRock(CHETAK_ROCK, rock, caught, STEP);
    expect(Math.abs(rock.engineV)).toBeGreaterThan(0.01);
    // The same jump on an engine not kicked is taken as a new state put in its place.
    const jeepRock = newBodyRock();
    stepBodyRock(JEEP_ROCK, jeepRock, reading, STEP);
    stepBodyRock(JEEP_ROCK, jeepRock, caught, STEP);
    expect(jeepRock.engineV).toBe(0);
  });
});
