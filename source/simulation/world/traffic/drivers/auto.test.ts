import { describe, expect, it } from 'vitest';
import {
  AUTO_IDLE,
  newAutorickshaw,
  stepAutorickshaw,
} from '../../../autorickshaw.js';
import { locate } from '../../../road/bot.js';
import { routePoint } from '../../../road/route.js';
import { bigMapGround } from '../ground.js';
import { autoWorld, driveAuto, newAutoDriver } from './auto.js';
import { course, offLine, planFrom } from './drive.test-support.js';

/** A seeded random source (mulberry32), so a pull catches or misses the same way each run. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The bot driving the autorickshaw from parked, engine off, the length of the course and to its end. */
function drive() {
  const { network, bot } = course();
  const driver = bot('auto');
  const ground = bigMapGround(network);
  const random = seeded(7);
  let auto = newAutorickshaw(driver);
  const controls = { ...AUTO_IDLE };
  const state = newAutoDriver();
  const SUB = 12;
  const PLAN = 0.1;
  let started = false;
  let topGear = 0;
  let worst = 0;
  let lifted = false;
  let paceError = Infinity;
  let pace = 0;
  for (let k = 0; k < 900; k += 1) {
    const plan = planFrom(network, driver, auto);
    auto = driveAuto(auto, plan, state, controls, PLAN, random);
    if (auto.engine === 'running') started = true;
    for (let i = 0; i < SUB; i += 1)
      auto = stepAutorickshaw(
        auto,
        controls,
        PLAN / SUB,
        autoWorld(ground, auto, 0),
        random,
      );
    if (auto.lifted || auto.tipped) lifted = true;
    topGear = Math.max(topGear, Number(auto.gear) || 0);
    const cruising = k > 200 && driver.along < driver.route.length - 40;
    if (cruising) {
      pace = Math.max(pace, plan.speed);
      paceError = Math.min(paceError, Math.abs(auto.speed - plan.speed));
    }
    // Off the line where it is now (its spot on the route found again after the step), from 10 s on.
    driver.x = auto.x;
    driver.z = auto.z;
    locate(driver);
    if (k > 100 && driver.along < driver.route.length - 20)
      worst = Math.max(worst, offLine(driver, auto));
  }
  const end = routePoint(driver.route, driver.route.length, driver.lateral);
  return {
    auto,
    started,
    topGear,
    worst,
    lifted,
    paceError,
    pace,
    endGap: Math.hypot(end.x - auto.x, end.z - auto.z),
  };
}

describe('a bot driving the autorickshaw', () => {
  const run = drive();

  it('pulls it started from parked with the engine off', () => {
    expect(run.started).toBe(true);
  });

  it('comes up to the plan’s pace and changes up out of first', () => {
    expect(run.pace).toBeGreaterThan(3);
    expect(run.paceError).toBeLessThan(1.5);
    expect(run.topGear).toBeGreaterThan(1);
  });

  it('keeps its line round the bend without lifting a wheel', () => {
    expect(run.lifted).toBe(false);
    expect(run.worst).toBeLessThan(1);
  });

  it('stops at the route’s end', () => {
    expect(Math.abs(run.auto.speed)).toBeLessThan(0.3);
    expect(run.endGap).toBeLessThan(5);
  });
});
