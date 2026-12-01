import { describe, expect, it } from 'vitest';
import { newBus, stepBus, type Bus } from '../../../bus.js';
import { BOT_KINDS, locate } from '../../../road/bot.js';
import {
  newLorry,
  stepLorry,
  type Lorry,
} from '../../../vehicle/lorry/lorry.js';
import { bigMapGround, type BigMapGround } from '../ground.js';
import { course, offLine, planFrom } from './drive.test-support.js';
import {
  busWorld,
  driveBus,
  driveLorry,
  lorryWorld,
  newHeavyDriver,
  type HeavyDriver,
} from './heavy.js';
import type { Bot, BotPlan } from '../../../road/bot.js';

const SUB = 6;
const STEP = 0.1 / SUB;
const ORDER = ['1', '2', '3', '4', '5'];

interface Rig<V extends Bus | Lorry> {
  start(bot: Bot): V;
  step(
    state: HeavyDriver,
    v: V,
    bot: Bot,
    plan: BotPlan,
    ground: BigMapGround,
  ): { v: V; key: string };
}

const BUS: Rig<Bus> = {
  start: (bot) => newBus('private', bot.x, bot.z, bot.heading),
  step(state, bus, bot, plan, ground) {
    const controls = driveBus(state, bus, bot, plan, STEP);
    return {
      v: stepBus(bus, controls, STEP, busWorld(ground, bus, 0, 28)),
      key: controls.key,
    };
  },
};

const LORRY: Rig<Lorry> = {
  start: (bot) => newLorry(bot.x, bot.z, bot.heading),
  step(state, lorry, bot, plan, ground) {
    const controls = driveLorry(state, lorry, bot, plan, STEP);
    return {
      v: stepLorry(lorry, controls, STEP, lorryWorld(ground, lorry, 0, 28)),
      key: controls.key,
    };
  },
};

/** 60 s on the course from parked: how he kept the plan's pace and line, his gears, where he stopped. */
function run<V extends Bus | Lorry>(kind: 'bus' | 'lorry', rig: Rig<V>) {
  const { network, bot } = course();
  const driver = bot(kind);
  const ground = bigMapGround(network);
  const state = newHeavyDriver();
  let v = rig.start(driver);
  const parked = v.engine;
  let started = false;
  let over = 0;
  let behind = 0;
  // The road kit's own bot on the same plan: its speed toward the plan's within its pull and brakes.
  let kit = 0;
  const spec = BOT_KINDS[kind];
  let worstLine = 0;
  let top = -1;
  for (let k = 0; k < 600; k += 1) {
    const plan = planFrom(network, driver, v);
    const late = k * 0.1 > 15;
    if (late) {
      over = Math.max(over, v.speed - plan.speed);
      behind = Math.max(behind, kit - v.speed);
    }
    kit += Math.max(
      -spec.brake * 0.1,
      Math.min(spec.accel * 0.1, plan.speed - kit),
    );
    for (let i = 0; i < SUB; i += 1) {
      const out = rig.step(state, v, driver, plan, ground);
      if (out.key === 'start') started = true;
      v = out.v;
    }
    top = Math.max(top, ORDER.indexOf(v.gear));
    // His line where he is now (the plan's `along` was read at the step's start).
    driver.x = v.x;
    driver.z = v.z;
    locate(driver);
    if (late && driver.along < driver.route.length - 20)
      worstLine = Math.max(worstLine, offLine(driver, v));
  }
  const stopAt = driver.route.length - BOT_KINDS[kind].length / 2;
  return {
    parked,
    started,
    engine: v.engine,
    over,
    behind,
    worstLine,
    top: ORDER[top],
    stopGap: Math.abs(stopAt - driver.along),
    speed: v.speed,
  };
}

describe.each([
  ['bus', () => run('bus', BUS)],
  ['lorry', () => run('lorry', LORRY)],
] as const)('a bot driving the %s through its simulation', (_, drive) => {
  const r = drive();

  it('starts parked with the engine off and starts it on the key', () => {
    expect(r.parked).toBe('stopped');
    expect(r.started).toBe(true);
    expect(r.engine).toBe('running');
  });

  it("keeps the plan's pace within 2 m/s: never over it by that, nor behind the kit's own pull up to it", () => {
    expect(r.over).toBeLessThan(2);
    expect(r.behind).toBeLessThan(2);
  });

  it('keeps within 1.2 m of its line after the first 15 s, round the bend', () => {
    expect(r.worstLine).toBeLessThan(1.2);
  });

  it('goes up through the gears', () => {
    expect(r.top).toBe('5');
  });

  it("stops within 3 m of where the plan's pace goes to 0 at the route's end", () => {
    expect(r.speed).toBeLessThan(0.05);
    expect(r.stopGap).toBeLessThan(3);
  });
});
