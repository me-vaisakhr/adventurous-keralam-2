import { type Bus, type BusControls, type BusWorld } from '../../../bus.js';
import {
  driveHeavyRoute,
  driveRoute,
  newBusDriver,
  type BusDriver,
  type BusRoute,
  type HeavyBuild,
} from '../../../bus/bus-driver.js';
import type { Bot, BotPlan } from '../../../road/bot.js';
import { routePoint, type Route } from '../../../road/route.js';
import type {
  Lorry,
  LorryControls,
  LorryWorld,
} from '../../../vehicle/lorry/lorry.js';
import { privateChassis } from '../../../vehicle/specs/bus-private.js';
import { LORRY_1210SE } from '../../../vehicle/specs/lorry-1210se.js';
import type { BigMapGround } from '../ground.js';

/**
 * The bus's and the lorry's bot drivers (spec 2026-11-14 §5 A2): the bus's own driver (bus/bus-driver.ts: the key, his
 * clutch, his gears, pure pursuit from the rear axle) at the real simulation's controls, on the road kit route's line
 * where the bot keeps (its keep-left `lateral`), his cruise the bot plan's pace; the plan's pace 0, he stops and waits
 * (handbrake on, in neutral, the engine idling). The lorry has the same driver: its Tata 1210 is the private bus's
 * chassis, on its own 4.2 m wheelbase. His lights switch on with `lamps` (lights.ts).
 */

/** The route's line is laid as points this far apart (m). */
const SPACING = 2;
/** The bot's line moved this far (m) from where the points were laid, they are laid again. */
const RELAY = 0.1;
/** Under this pace (m/s) the plan asks him to stop. */
const STOP = 0.05;

/** A heavy vehicle's driver: the bus driver's own state and the line he is following. */
export interface HeavyDriver {
  driver: BusDriver;
  route: BusRoute;
  /** The road kit route and the bot's line (m right of it) the points were laid on. */
  laidOn: Route | undefined;
  lateral: number;
}

export const newHeavyDriver = (): HeavyDriver => ({
  driver: newBusDriver(),
  route: { points: [], loop: false, cruise: 0 },
  laidOn: undefined,
  lateral: 0,
});

/** The points of the bot's line every `SPACING` m (the same indices each time, so his `near` hint holds). */
function lay(state: HeavyDriver, bot: Bot): void {
  if (
    state.laidOn === bot.route &&
    Math.abs(state.lateral - bot.lateral) < RELAY
  )
    return;
  const { route } = bot;
  const points: { x: number; z: number }[] = [];
  const count = Math.floor(route.length / SPACING);
  for (let k = 0; k <= count; k += 1) {
    const p = routePoint(route, k * SPACING, bot.lateral);
    points.push({ x: p.x, z: p.z });
  }
  if (!route.loop && count * SPACING < route.length) {
    const p = routePoint(route, route.length, bot.lateral);
    points.push({ x: p.x, z: p.z });
  }
  if (state.laidOn !== bot.route) state.driver = newBusDriver();
  state.route = { points, loop: route.loop, cruise: 0 };
  state.laidOn = route;
  state.lateral = bot.lateral;
}

/** His line laid, his cruise the plan's pace and told to wait at its 0. */
function ready(state: HeavyDriver, bot: Bot, plan: BotPlan): void {
  lay(state, bot);
  state.route.cruise = plan.speed * 3.6;
  state.driver.wait = plan.speed < STOP;
}

/** The bot's plan driven through the bus's controls for the next `seconds` (his state in `state`). */
export function driveBus(
  state: HeavyDriver,
  bus: Bus,
  bot: Bot,
  plan: BotPlan,
  seconds: number,
  lamps = false,
): BusControls {
  ready(state, bot, plan);
  const out = driveRoute(state.driver, bus, state.route, seconds);
  state.driver = out.driver;
  out.controls.lights = lamps;
  return out.controls;
}

/** The lorry's Tata 1210 (the private bus's drivetrain, one set of figures) on its own wheelbase. */
const LORRY_BUILD: HeavyBuild = {
  chassis: privateChassis(),
  wheelbase: LORRY_1210SE.wheelbase,
};

/** The bot's plan driven through the lorry's controls for the next `seconds` (his state in `state`). */
export function driveLorry(
  state: HeavyDriver,
  lorry: Lorry,
  bot: Bot,
  plan: BotPlan,
  seconds: number,
  lamps = false,
): LorryControls {
  ready(state, bot, plan);
  const out = driveHeavyRoute(
    state.driver,
    lorry,
    LORRY_BUILD,
    state.route,
    seconds,
  );
  state.driver = out.driver;
  out.controls.lights = lamps;
  return out.controls;
}

/** A heavy vehicle's world where it is on the big map: its ground, the grade it faces, how wet; no obstacles. */
function heavyWorld(
  ground: BigMapGround,
  at: { x: number; z: number; heading: number },
  wetness: number,
  air: number,
): BusWorld & LorryWorld {
  return {
    groundAt: ground.ground,
    heightAt: ground.heightAt,
    wetAt: ground.wetAt,
    wetness,
    grade: ground.gradeAhead(at.x, at.z, at.heading),
    air,
    obstacles: [],
  };
}

/** The bus's world where it is (`air` °C). */
export const busWorld = (
  ground: BigMapGround,
  bus: Bus,
  wetness: number,
  air: number,
): BusWorld => heavyWorld(ground, bus, wetness, air);

/** The lorry's world where it is (`air` °C). */
export const lorryWorld = (
  ground: BigMapGround,
  lorry: Lorry,
  wetness: number,
  air: number,
): LorryWorld => heavyWorld(ground, lorry, wetness, air);
