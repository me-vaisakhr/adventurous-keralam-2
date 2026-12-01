import { describe, expect, it } from 'vitest';
import { JEEP_IDLE, newJeep, stepJeep, type Jeep } from '../../../jeep.js';
import { locate, type BotKind, type BotPlan } from '../../../road/bot.js';
import { routePoint } from '../../../road/route.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
} from '../../../vehicle/ambassador.js';
import { AMBASSADOR_MK4 } from '../../../vehicle/specs/ambassador-mk4.js';
import { CJ500D } from '../../../vehicle/specs/jeep.js';
import { bigMapGround } from '../ground.js';
import {
  ambassadorWorld,
  driveAmbassador,
  driveJeep,
  jeepWorld,
  newCarDriver,
} from './car.js';
import { course, offLine, planFrom } from './drive.test-support.js';

/** What one drive round the course showed. */
interface Run {
  startedOff: boolean;
  ran: boolean;
  /** The plan's pace on the first straight, and the most the vehicle made there (m/s). */
  pace: number;
  top: number;
  topGear: number;
  /** The worst distance from its line after the first 10 s (m), and the most the front wheels turned (rad). */
  worstLine: number;
  mostSteer: number;
  /** Where it stood at the end, from the route's end (m), and its last speed (m/s). */
  fromEnd: number;
  endSpeed: number;
}

interface Car {
  x: number;
  z: number;
  heading: number;
  speed: number;
}

/** One vehicle under test: made where the bot starts, driven once a plan, stepped each substep, and read. */
interface Rig<V extends Car> {
  make(at: { x: number; z: number; heading: number }): V;
  drive(v: V, plan: BotPlan): void;
  step(v: V, dt: number): V;
  running(v: V): boolean;
  gear(v: V): number;
  steered(v: V): number;
}

const SUB = 12;
const PLAN = 0.1;

/** A bot driving the course for 50 s: a plan every 0.1 s, the sim stepped at 1/120 s. */
function run<V extends Car>(kind: BotKind, rig: Rig<V>): Run {
  const { network, bot } = course();
  const driver = bot(kind);
  let v = rig.make(driver);
  const out: Run = {
    startedOff: !rig.running(v),
    ran: false,
    pace: 0,
    top: 0,
    topGear: 0,
    worstLine: 0,
    mostSteer: 0,
    fromEnd: 0,
    endSpeed: 0,
  };
  for (let k = 0; k < 500; k += 1) {
    const plan = planFrom(network, driver, v);
    rig.drive(v, plan);
    for (let i = 0; i < SUB; i += 1) v = rig.step(v, PLAN / SUB);
    if (rig.running(v)) out.ran = true;
    out.topGear = Math.max(out.topGear, rig.gear(v));
    out.mostSteer = Math.max(out.mostSteer, Math.abs(rig.steered(v)));
    if (driver.along < 100) {
      out.pace = Math.max(out.pace, plan.speed);
      out.top = Math.max(out.top, v.speed);
    }
    // Its line where it is now (the plan above has moved the bot on 0.1 s).
    Object.assign(driver, { x: v.x, z: v.z, heading: v.heading });
    locate(driver);
    if (k > 100 && driver.along < driver.route.length - 20)
      out.worstLine = Math.max(out.worstLine, offLine(driver, v));
  }
  const end = routePoint(driver.route, driver.route.length, driver.lateral);
  out.fromEnd = Math.hypot(end.x - v.x, end.z - v.z);
  out.endSpeed = v.speed;
  return out;
}

function expectDriven(got: Run, lock: number): void {
  expect(got.startedOff).toBe(true);
  expect(got.ran).toBe(true);
  expect(got.pace).toBeGreaterThan(5);
  expect(Math.abs(got.top - got.pace)).toBeLessThan(1.5);
  expect(got.topGear).toBeGreaterThan(1);
  expect(got.mostSteer).toBeGreaterThan(0.05);
  expect(got.mostSteer).toBeLessThanOrEqual(lock + 1e-9);
  expect(got.worstLine).toBeLessThan(0.8);
  expect(Math.abs(got.endSpeed)).toBeLessThan(0.3);
  expect(got.fromEnd).toBeLessThan(5);
}

describe('a bot driving the Ambassador through its own controls', () => {
  it('starts it, picks up the pace through the gears, keeps its line round the bend and stops at the end', () => {
    const { network } = course();
    const ground = bigMapGround(network);
    const memory = newCarDriver();
    const input = { ...IDLE_INPUT };
    const got = run<Ambassador>('car', {
      make: (at) => newAmbassador(at),
      drive: (car, plan) => driveAmbassador(car, plan, memory, input),
      step: (car, dt) =>
        stepAmbassador(car, input, dt, ambassadorWorld(ground, 0)),
      running: (car) => car.power.phase === 'running',
      gear: (car) => Number(car.power.gear) || 0,
      steered: (car) => car.steered,
    });
    expectDriven(got, AMBASSADOR_MK4.lock);
  });
});

describe('a bot driving the jeep through its own controls', () => {
  it('heats and starts the diesel, picks up the pace through the gears, keeps its line and stops at the end', () => {
    const { network } = course();
    const ground = bigMapGround(network);
    const memory = newCarDriver();
    const controls = { ...JEEP_IDLE };
    const got = run<Jeep>('jeep', {
      make: (at) => newJeep(at.x, at.z, at.heading),
      drive: (jeep, plan) => driveJeep(jeep, plan, memory, controls),
      step: (jeep, dt) =>
        stepJeep(jeep, controls, dt, jeepWorld(ground, jeep, 0)),
      running: (jeep) => jeep.engine === 'running',
      gear: (jeep) => Number(jeep.gear) || 0,
      steered: (jeep) => jeep.steered,
    });
    expectDriven(got, CJ500D.lock);
  });
});
