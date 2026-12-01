import { describe, expect, it } from 'vitest';
import type { TyreGround } from '../../tyre.js';
import {
  AUTO_IDLE,
  newAutorickshaw,
  stepAutorickshaw,
  type Autorickshaw,
} from '../../autorickshaw.js';
import {
  IDLE_BICYCLE,
  newBicycle,
  stepBicycle,
  type Bicycle,
} from '../../bicycle.js';
import {
  BULLET,
  BULLET_IDLE,
  newBullet,
  stepBullet,
  type Bullet,
} from '../../motorcycle.js';
import {
  CHETAK,
  SCOOTER_IDLE,
  newScooter,
  stepScooter,
  type Scooter,
} from '../../scooter.js';
import type { Obstacle } from '../obstacles.js';
import { ROADSTER } from '../specs/roadster.js';
import {
  EASY_ASSIST,
  barsWithin,
  easyBars,
  type RidingAssist,
} from './assist.js';

/**
 * The Riding assist in scripted rides (the report "too hard to ride: very easy to fall"): keyboard-like steering (a key
 * held full on, let go full off, through the client's ramp) mapped to the bars as the demos map it, held to a speed by
 * throttle and brake, on dry tar, wet tar and mud. In Easy nothing falls short of a crash; in Real the same rides wash
 * the two-wheelers out and tip the autorickshaw (what the assist is for).
 */

const DT = 1 / 60;
const G = 9.81;
const seeded = () => {
  let s = 7;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

interface World {
  groundAt: (x: number, z: number) => TyreGround;
  ground: (x: number, z: number) => TyreGround;
  wetness: number;
  grade: number;
  air: number;
  rain: number;
  obstacles: readonly Obstacle[];
}
const worldOn = (ground: TyreGround, wetness = 0, grade = 0): World => ({
  groundAt: () => ground,
  ground: () => ground,
  wetness,
  grade,
  air: 28,
  rain: 0,
  obstacles: [],
});

/** One machine as the demos drive it: the player's steering ask (−1 to 1) mapped to its bars, the assist passed. */
interface Machine<S> {
  start(): S;
  step(
    state: S,
    hands: { throttle: number; brake: number; ask: number },
    assist: RidingAssist,
    world: World,
  ): S;
  speed(state: S): number;
  down(state: S): boolean;
}

/** A two-wheeler's bars as its demo maps them: Real's turn of half a g at most; Easy's `easyBars`. */
const barsOf = (
  wheelbase: number,
  lock: number,
  speed: number,
  ask: number,
  assist: RidingAssist,
) =>
  assist === 'easy'
    ? ask * easyBars(wheelbase, speed, lock)
    : ask * barsWithin(wheelbase, speed, 0.5 * G, lock);

const gearFor = (speed: number) =>
  speed < 4 ? '1' : speed < 7.5 ? '2' : speed < 11 ? '3' : '4';

const running = { rider: true, standDown: false, engine: 'running' as const };

function scooterMachine(random: () => number): Machine<Scooter> {
  return {
    start: () => ({
      ...newScooter(0, 0, 0),
      ...running,
      engineSpin: 1100 / 9.549,
    }),
    step: (s, hands, assist, world) =>
      stepScooter(
        s,
        {
          ...SCOOTER_IDLE,
          manualClutch: false,
          gear: gearFor(s.speed) as Scooter['gear'],
          throttle: hands.throttle,
          front: hands.brake,
          rear: hands.brake,
          steer: barsOf(CHETAK.wheelbase, 0.6, s.speed, hands.ask, assist),
          assist,
        },
        DT,
        world,
        random,
      ),
    speed: (s) => s.speed,
    down: (s) => s.fallen,
  };
}

function bulletMachine(random: () => number): Machine<Bullet> {
  return {
    start: () => ({
      ...newBullet(0, 0, 0),
      ...running,
      sideStand: false,
      engineSpin: 1000 / 9.549,
    }),
    step: (s, hands, assist, world) =>
      stepBullet(
        s,
        {
          ...BULLET_IDLE,
          ignition: 'on',
          manualClutch: false,
          gear: gearFor(s.speed) as Bullet['gear'],
          throttle: hands.throttle,
          front: hands.brake,
          rear: hands.brake,
          steer: barsOf(BULLET.wheelbase, 0.55, s.speed, hands.ask, assist),
          assist,
        },
        DT,
        world,
        random,
      ),
    speed: (s) => s.speed,
    down: (s) => s.fallen,
  };
}

function bicycleMachine(random: () => number): Machine<Bicycle> {
  return {
    start: () => ({ ...newBicycle(0, 0, 0), standDown: false }),
    step: (s, hands, assist, world) =>
      stepBicycle(
        s,
        {
          ...IDLE_BICYCLE,
          riding: 'ridden',
          cadence: 60 * hands.throttle,
          front: hands.brake,
          rear: hands.brake,
          steer:
            assist === 'easy'
              ? hands.ask * easyBars(ROADSTER.wheelbase, s.speed, 0.25)
              : hands.ask * 0.25,
          assist,
        },
        world,
        DT,
        random,
      ).bike,
    speed: (s) => s.speed,
    down: (s) => s.fallen,
  };
}

/** The autorickshaw's bars follow the ask at 1.6 rad/s (its demo's), kept here between frames. */
function autoMachine(random: () => number): Machine<Autorickshaw> {
  let bars = 0;
  return {
    start: () => {
      bars = 0;
      return {
        ...newAutorickshaw({ x: 0, z: 0, heading: 0 }),
        engine: 'running',
        engineSpin: 1300 / 9.549,
      };
    },
    step: (s, hands, assist, world) => {
      const lock = 0.6;
      const to =
        assist === 'easy'
          ? hands.ask * easyBars(2.1, Math.abs(s.speed), lock)
          : hands.ask * lock;
      bars += Math.max(-1.6 * DT, Math.min(1.6 * DT, to - bars));
      return stepAutorickshaw(
        s,
        {
          ...AUTO_IDLE,
          manualClutch: false,
          parked: false,
          gear: (s.speed < 3.5
            ? '1'
            : s.speed < 6.5
              ? '2'
              : s.speed < 9.5
                ? '3'
                : '4') as Autorickshaw['gear'],
          throttle: hands.throttle,
          brake: hands.brake,
          steer: bars,
          assist,
        },
        DT,
        world,
        random,
      );
    },
    speed: (s) => s.speed,
    down: (s) => s.tipped,
  };
}

/** What the rider wants at time `t` (s): a speed (m/s), the A or D key held, the slider's value, a hard stop. */
interface Want {
  speed: number;
  left?: boolean;
  right?: boolean;
  slider?: number;
  stop?: boolean;
}
type Script = (t: number) => Want;

/** The keyboard's steering ramp (the controller's: out at `rate` a second, back to centre at 4). */
function keyboard(rate: number) {
  let steer = 0;
  return (want: Want) => {
    if (want.slider !== undefined) return (steer = want.slider);
    const target = (want.left ? 1 : 0) - (want.right ? 1 : 0);
    const outward =
      Math.abs(target) > Math.abs(steer) &&
      (steer === 0 || Math.sign(steer) === Math.sign(target));
    const move = (outward ? rate : 4) * DT;
    steer =
      steer < target
        ? Math.min(target, steer + move)
        : Math.max(target, steer - move);
    return steer;
  };
}

/** Rides `script` for `seconds`: the time (s) it went down, if it did. */
function ride<S>(
  machine: Machine<S>,
  script: Script,
  seconds: number,
  assist: RidingAssist,
  world: World,
): number | undefined {
  let state = machine.start();
  const steering = keyboard(assist === 'easy' ? 1.4 : 2.5);
  for (let t = 0; t < seconds; t += DT) {
    const want = script(t);
    const speed = machine.speed(state);
    const short = want.speed - speed;
    const throttle =
      want.stop || want.speed === 0
        ? 0
        : Math.max(0, Math.min(1, 0.25 + short * 0.6));
    const brake = want.stop ? 1 : short < -1.5 ? Math.min(1, -short * 0.3) : 0;
    state = machine.step(
      state,
      { throttle, brake, ask: steering(want) },
      assist,
      world,
    );
    if (machine.down(state)) return t;
  }
  return undefined;
}

/** Up to `kmh` over `lead` s, then the manoeuvre. */
const at =
  (kmh: number, lead: number, then: (t: number) => Want): Script =>
  (t) =>
    t < lead ? { speed: kmh / 3.6 } : then(t - lead);

const LEAD = 10;
const scripts: [string, Script, number][] = [];
for (const kmh of [10, 20, 30, 40]) {
  const v = kmh / 3.6;
  scripts.push(
    [
      `gentle slider turn at ${kmh} km/h`,
      at(kmh, LEAD, (t) => ({ speed: v, slider: t < 4 ? 0.3 : 0 })),
      LEAD + 6,
    ],
    [
      `A held 3 s at ${kmh} km/h`,
      at(kmh, LEAD, (t) => ({ speed: v, left: t < 3 })),
      LEAD + 5,
    ],
    [
      `weave A/D at ${kmh} km/h`,
      at(kmh, LEAD, (t) => ({
        speed: v,
        left: t < 6 && Math.floor(t) % 2 === 0,
        right: t < 6 && Math.floor(t) % 2 === 1,
      })),
      LEAD + 7,
    ],
    [
      `hard stop from ${kmh} km/h turning`,
      at(kmh, LEAD, (t) => ({ speed: 0, stop: t < 5, left: t < 1.5 })),
      LEAD + 6,
    ],
  );
}
scripts.push(
  [
    'crawling at walking pace and slower, A held',
    (t) => ({ speed: t < 6 ? 1.2 : 0.5, left: t > 2 && t < 9 }),
    12,
  ],
  ['pulling away with A held', (t) => ({ speed: 5, left: t < 3 }), 6],
  [
    'stop and start three times',
    (t) => ({ speed: t % 6 < 3.5 ? 5 : 0, stop: t % 6 >= 3.5 }),
    18,
  ],
);

const grounds: [string, World][] = [
  ['dry tar', worldOn('tar')],
  ['wet tar', worldOn('tar', 1)],
  ['mud', worldOn('mud')],
];

const machines = (): [string, Machine<never>][] => {
  const random = seeded();
  return [
    ['Chetak', scooterMachine(random) as Machine<never>],
    ['Bullet', bulletMachine(random) as Machine<never>],
    ['bicycle', bicycleMachine(random) as Machine<never>],
    ['autorickshaw', autoMachine(random) as Machine<never>],
  ];
};

describe('the Riding assist: Easy', () => {
  for (const [name, machine] of machines())
    it(`keeps the ${name} up through turns, weaves, stops, crawling and pulling away on tar, wet tar and mud`, () => {
      const falls: string[] = [];
      for (const [ground, world] of grounds)
        for (const [label, script, seconds] of scripts) {
          const t = ride(machine, script, seconds, 'easy', world);
          if (t !== undefined)
            falls.push(`${label} on ${ground} at ${t.toFixed(2)} s`);
        }
      expect(falls).toEqual([]);
    }, 120_000);

  it('still throws a rider off when they ride into a wall', () => {
    const wall: Obstacle = {
      kind: 'wall',
      box: { minX: 30, maxX: 32, minZ: -20, maxZ: 20 },
    };
    const world = { ...worldOn('tar'), obstacles: [wall] };
    const random = seeded();
    const hit = <S>(machine: Machine<S>, events: (state: S) => string[]) => {
      let state = machine.start();
      const seen: string[] = [];
      for (let t = 0; t < 12 && !machine.down(state); t += DT) {
        const short = 25 / 3.6 - machine.speed(state);
        state = machine.step(
          state,
          {
            throttle: Math.max(0, Math.min(1, 0.25 + short)),
            brake: 0,
            ask: 0,
          },
          'easy',
          world,
        );
        seen.push(...events(state));
      }
      return { down: machine.down(state), seen };
    };
    const scooter = hit(scooterMachine(random), (s) => s.events);
    expect(scooter.down).toBe(true);
    expect(scooter.seen).toContain('thrown-off');
    const bullet = hit(bulletMachine(random), (s) => s.events);
    expect(bullet.down).toBe(true);
    expect(bullet.seen.some((event) => event.startsWith('hit-wall'))).toBe(
      true,
    );
    const bike = hit(bicycleMachine(random), (s) => s.events);
    expect(bike.down).toBe(true);
  });

  it('holds the bars short of what the tyre grips, or what lifts the three-wheeler’s wheel', () => {
    // At 40 km/h on a tyre gripping 0.5 g: a turn of at most 0.7 of it.
    const v = 40 / 3.6;
    const bars = barsWithin(1.23, v, EASY_ASSIST.grip * 0.5 * G, 0.6);
    expect((v * v * Math.tan(bars)) / 1.23 / G).toBeCloseTo(0.35, 6);
    // Slowly the full lock.
    expect(barsWithin(1.23, 1, 3, 0.6)).toBe(0.6);
  });
});

describe('the Riding assist: Real (as the vehicles always were)', () => {
  it('washes a two-wheeler out on a held key in a fast turn on wet tar, and tips the autorickshaw on dry tar', () => {
    const random = seeded();
    const turn = at(30, LEAD, (t) => ({ speed: 30 / 3.6, left: t < 3 }));
    expect(
      ride(scooterMachine(random), turn, LEAD + 5, 'real', worldOn('tar', 1)),
    ).toBeDefined();
    expect(
      ride(bulletMachine(random), turn, LEAD + 5, 'real', worldOn('tar', 1)),
    ).toBeDefined();
    const autoTurn = at(20, LEAD, (t) => ({ speed: 20 / 3.6, left: t < 3 }));
    expect(
      ride(autoMachine(random), autoTurn, LEAD + 5, 'real', worldOn('tar')),
    ).toBeDefined();
    // Absent is Real.
    expect(
      ride(
        scooterMachine(random),
        turn,
        LEAD + 5,
        undefined as never,
        worldOn('tar', 1),
      ),
    ).toBeDefined();
  }, 60_000);
});
