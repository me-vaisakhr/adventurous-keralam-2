import {
  AUTO,
  AUTO_IDLE,
  type Autorickshaw,
  newAutorickshaw,
  stepAutorickshaw,
} from '../../autorickshaw.js';
import { IDLE_BICYCLE, newBicycle, stepBicycle } from '../../bicycle.js';
import { BUS_IDLE, newBus, stepBus } from '../../bus.js';
import {
  JEEP_IDLE,
  newJeep,
  settleJeep,
  stepJeep,
  type Jeep,
} from '../../jeep.js';
import {
  BULLET,
  BULLET_IDLE,
  newBullet,
  setBulletStand,
  stepBullet,
  type Bullet,
} from '../../motorcycle.js';
import { locate, type Bot, type BotPlan } from '../../road/bot.js';
import {
  CHETAK,
  newScooter,
  SCOOTER_IDLE,
  setStand,
  stepScooter,
  type Scooter,
} from '../../scooter.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
} from '../../vehicle/ambassador.js';
import type { AutoClutch } from '../../vehicle/auto-clutch.js';
import {
  forwardGears,
  shiftPoints,
  type AutoShiftSpec,
} from '../../vehicle/auto-shift.js';
import {
  LORRY_IDLE,
  lorryWheelPlace,
  newLorry,
  settleLorry,
  stepLorry,
} from '../../vehicle/lorry/lorry.js';
import { placeOnGround } from '../../vehicle/ambassador-ground.js';
import { busBuild } from '../../vehicle/bus-definition.js';
import {
  axleWheelPlace,
  settleAxles,
} from '../../vehicle/kit/four-wheel-drive.js';
import {
  AMBASSADOR_MK4,
  type AmbassadorGear,
} from '../../vehicle/specs/ambassador-mk4.js';
import { AUTO_GEARBOX } from '../../vehicle/specs/autorickshaw.js';
import { BULLET_GEARBOX } from '../../vehicle/specs/bullet.js';
import { CHETAK_GEARBOX } from '../../vehicle/specs/chetak.js';
import { CJ500D, JEEP_GEARS, WHEEL_AT } from '../../vehicle/specs/jeep.js';
import { lampGlow } from '../../vehicle/electrics.js';
import { TATA_1210 } from '../../vehicle/specs/tata-1210.js';
import { RPM } from '../../vehicle/units.js';
import { autoWorld, driveAuto, newAutoDriver } from './drivers/auto.js';
import { bicycleWorld, driveBicycle } from './drivers/bicycle.js';
import {
  ambassadorWorld,
  driveAmbassador,
  driveJeep,
  jeepWorld,
  newCarDriver,
} from './drivers/car.js';
import {
  busWorld,
  driveBus,
  driveLorry,
  lorryWorld,
  newHeavyDriver,
} from './drivers/heavy.js';
import {
  bulletWorld,
  driveBullet,
  driveScooter,
  newTwoWheelerDriver,
  scooterWorld,
} from './drivers/two-wheeler.js';
import type { BigMapGround } from './ground.js';
import type { TrafficModel } from './wire.js';

/**
 * A big-map vehicle moved by its real simulation (spec 2026-11-14 §5 A2), worked by its bot driver from the road kit's
 * plan; and the handover both ways with the kit's cheap kinematic mover, in place: same position, heading and speed,
 * the engine running in the gear for that speed, the driver aboard.
 */

export interface PhysicalPose {
  x: number;
  z: number;
  /** Radians from +x toward −z (the vehicles' convention). */
  heading: number;
  /** m/s. */
  speed: number;
}

/**
 * What the client is sent from the sim, in the wire's conventions (`TrafficState`): the steering (rad, + left, as the
 * sims have it) and the body's lean (rad, + to the right: the sims' own lean, + left, turned over), the brake on, and
 * its lamps lit as its sim has them (a bicycle's dynamo dark stood still, a Chetak's magneto dark with the engine off).
 */
export interface PhysicalLook {
  steer: number;
  lean: number;
  brake: boolean;
  lamps: boolean;
}

/** What the driver meets outside: how wet it is (0–1), and whether he wants his lamps on (lights.ts `lampsWanted`). */
export interface PhysicalOutside {
  wetness: number;
  lamps: boolean;
}

export interface Physical {
  readonly model: TrafficModel;
  /** `seconds` (the plan's interval) of driving `plan` for `bot`, in the sim's own fixed substeps. */
  step(
    plan: BotPlan,
    bot: Bot,
    ground: BigMapGround,
    seconds: number,
    outside: PhysicalOutside,
    random: () => number,
  ): void;
  pose(): PhysicalPose;
  look(): PhysicalLook;
}

/**
 * The sims' substeps (s): a stage frame's 1/60 s for every one (the heavy diesels' driver asked each one, as his own
 * tests run him). The light vehicles' own tests step 1/120 s; at 1/60 they keep their line and pace as well, for half
 * the server's time (the near-traffic budget, spec 2026-11-14 §5 A2).
 */
const FINE = 1 / 60;
const HEAVY = 1 / 60;
/** The air on the big map (°C), and a warm engine's head or coolant (°C): handed over running, it is warm. */
const AIR = 28;
const WARM = 80;
/** Running this long (s): past every just-started rule (a cold choke, a fresh catch). */
const RAN = 600;
/** Brake asked past this counts as on (the lamps). */
const BRAKE_ON = 0.05;
/** A lamp glowing at all counts as lit (a bicycle's dynamo lamp is dim at a crawl; the client draws it so). */
const LIT = 0;
/** The heavy driver changes up once the next gear turns the engine past this at the pace (rpm, bus-driver.ts). */
const HEAVY_UP = 1300;

/** Moving with the clutch let fully in: the automatic clutch's state for a vehicle handed over under way. */
const engaged = (speed: number): AutoClutch => ({
  dip: 0,
  engaged: speed > 0.5,
  moving: speed > 0.5 ? 1 : 0,
  reason: undefined,
});

/**
 * The gear the automatic would hold at `speed` (m/s), and the engine's spin there (rad/s, at least idle): the highest
 * forward gear that turns the engine clear of where it changes down; first when none does.
 */
export function gearFor<G extends string>(
  spec: AutoShiftSpec<G>,
  speed: number,
): { gear: G; spin: number } {
  const gears = forwardGears(spec.gearbox);
  const points = shiftPoints(spec.engine);
  const rpm = (g: G) =>
    (Math.abs(speed) / spec.wheelRadius) *
    spec.gearbox.ratios[g] *
    spec.finalDrive *
    RPM;
  let gear = gears[0] ?? spec.gearbox.neutral;
  for (const g of gears)
    if (rpm(g) >= points.lightDown + points.hysteresis) gear = g;
  return { gear, spin: Math.max(spec.engine.idle, rpm(gear)) / RPM };
}

/** A sim under the driver: built, driven, stepped, read. */
interface Rig<V extends PhysicalPose> {
  model: TrafficModel;
  vehicle: V;
  dt: number;
  /** The controls worked once a plan (light vehicles) or every substep (the heavy diesels' driver). */
  everySubstep: boolean;
  drive(
    v: V,
    plan: BotPlan,
    bot: Bot,
    seconds: number,
    random: () => number,
    lamps: boolean,
  ): V;
  advance(
    v: V,
    ground: BigMapGround,
    dt: number,
    wetness: number,
    random: () => number,
  ): V;
  look(v: V): PhysicalLook;
}

function physical<V extends PhysicalPose>(rig: Rig<V>): Physical {
  let v = rig.vehicle;
  return {
    model: rig.model,
    step(plan, bot, ground, seconds, { wetness, lamps }, random) {
      const n = Math.max(1, Math.round(seconds / rig.dt));
      const dt = seconds / n;
      if (!rig.everySubstep)
        v = rig.drive(v, plan, bot, seconds, random, lamps);
      for (let i = 0; i < n; i += 1) {
        if (rig.everySubstep) v = rig.drive(v, plan, bot, dt, random, lamps);
        v = rig.advance(v, ground, dt, wetness, random);
      }
    },
    pose: () => ({ x: v.x, z: v.z, heading: v.heading, speed: v.speed }),
    look: () => rig.look(v),
  };
}

const BULLET_SHIFT: AutoShiftSpec<(typeof BULLET_IDLE)['gear']> = {
  gearbox: BULLET_GEARBOX,
  finalDrive: 1,
  wheelRadius: BULLET.wheelRadius,
  engine: BULLET.engine.spec,
};
const CHETAK_SHIFT: AutoShiftSpec<(typeof SCOOTER_IDLE)['gear']> = {
  gearbox: CHETAK_GEARBOX,
  finalDrive: 1,
  wheelRadius: CHETAK.wheelRadius,
  engine: CHETAK.engine.spec,
};
const AUTO_SHIFT_SPEC: AutoShiftSpec<(typeof AUTO_IDLE)['gear']> = {
  gearbox: AUTO_GEARBOX,
  finalDrive: AUTO.final,
  wheelRadius: AUTO.wheelRadius,
  engine: AUTO.engine.spec,
};
const AMBASSADOR_SHIFT: AutoShiftSpec<AmbassadorGear> = {
  gearbox: AMBASSADOR_MK4.power.gearbox,
  finalDrive: AMBASSADOR_MK4.power.finalDrive,
  wheelRadius: AMBASSADOR_MK4.wheelRadius,
  engine: AMBASSADOR_MK4.power.engine.published,
};
const JEEP_SHIFT: AutoShiftSpec<(typeof JEEP_IDLE)['gear']> = {
  gearbox: {
    ratios: CJ500D.gears,
    order: JEEP_GEARS,
    pattern: 'gated',
    neutral: 'N',
    reverse: 'R',
  },
  finalDrive: CJ500D.axle * CJ500D.transfer.high,
  wheelRadius: CJ500D.wheelRadius,
  engine: CJ500D.engine.spec,
};

/** The heavy driver's gear at `speed` (his own rule: the highest that turns the Tata 1210 past `HEAVY_UP`). */
function heavyGear(speed: number): {
  gear: '1' | '2' | '3' | '4' | '5';
  spin: number;
  wheel: number;
} {
  const radius = TATA_1210.tyre.diameter / 2;
  const wheel = speed / radius;
  const rpm = (g: '1' | '2' | '3' | '4' | '5') =>
    wheel * TATA_1210.gears[g] * TATA_1210.axle * RPM;
  let gear: '1' | '2' | '3' | '4' | '5' = '1';
  for (const g of ['2', '3', '4', '5'] as const)
    if (rpm(g) >= HEAVY_UP) gear = g;
  return {
    gear,
    spin: Math.max(TATA_1210.engine.idle, rpm(gear)) / RPM,
    wheel,
  };
}

/** The private bus set down on its springs over the ground under its wheels. */
function settledBus(
  x: number,
  z: number,
  heading: number,
  heightAt: (x: number, z: number) => number,
): ReturnType<typeof newBus> {
  const bus = newBus('private', x, z, heading);
  const { figures } = busBuild('private');
  const out = { ...bus, wheels: { ...bus.wheels } };
  settleAxles(figures, out, out.load, (w) => {
    const at = axleWheelPlace(figures.spec, out, w);
    return heightAt(at.x, at.z);
  });
  return out;
}

/**
 * The bot's model's sim, built where the bot is at its speed, running in its gear with its driver aboard; a four-wheeled
 * one set down on its springs on `ground` first (else they take the ground's whole height as a compression).
 */
export function toPhysical(
  bot: Bot,
  model: TrafficModel,
  ground: BigMapGround,
  substep?: number,
): Physical {
  const { heightAt } = ground;
  const speed = Math.max(0, bot.speed);
  const { x, z, heading } = bot;
  switch (model) {
    case 'bicycle': {
      const controls = { ...IDLE_BICYCLE };
      return physical({
        model,
        vehicle: { ...newBicycle(x, z, heading), standDown: false, speed },
        dt: substep ?? FINE,
        everySubstep: false,
        drive: (bike, plan, _bot, _seconds, _random, lamps) => {
          driveBicycle(bike, plan, controls, lamps);
          return bike;
        },
        advance: (bike, g, dt, wet, random) =>
          stepBicycle(bike, controls, bicycleWorld(g, bike, wet), dt, random)
            .bike,
        look: (bike) => ({
          steer: controls.steer,
          lean: -bike.lean,
          brake: controls.front > BRAKE_ON,
          lamps: bike.lamp > LIT,
        }),
      });
    }
    case 'bullet': {
      const state = newTwoWheelerDriver();
      const { gear, spin } = gearFor(BULLET_SHIFT, speed);
      const controls = { ...BULLET_IDLE, gear };
      const parked = { ...newBullet(x, z, heading), rider: true };
      return physical<Bullet>({
        model,
        vehicle: {
          ...setBulletStand(parked, 'up'),
          speed,
          wheelSpin: speed / BULLET.wheelRadius,
          engine: 'running' as const,
          engineSpin: spin,
          runningFor: RAN,
          stoppedFor: 0,
          head: WARM,
          gear,
          auto: engaged(speed),
        },
        dt: substep ?? FINE,
        everySubstep: false,
        drive: (bike, plan, _bot, seconds, random, lamps) =>
          driveBullet(bike, plan, state, controls, seconds, random, lamps),
        advance: (bike, g, dt, wet, random) =>
          stepBullet(bike, controls, dt, bulletWorld(g, bike, wet), random),
        look: (bike) => ({
          steer: controls.steer,
          lean: -bike.lean,
          brake: controls.front > BRAKE_ON,
          lamps: bike.light > LIT,
        }),
      });
    }
    case 'chetak': {
      const state = newTwoWheelerDriver();
      const { gear, spin } = gearFor(CHETAK_SHIFT, speed);
      const controls = { ...SCOOTER_IDLE, gear };
      const parked = { ...newScooter(x, z, heading), rider: true };
      return physical<Scooter>({
        model,
        vehicle: {
          ...setStand(parked, false),
          speed,
          wheelSpin: speed / CHETAK.wheelRadius,
          engine: 'running' as const,
          engineSpin: spin,
          runningFor: RAN,
          stoppedFor: 0,
          head: WARM,
          gear,
          auto: engaged(speed),
        },
        dt: substep ?? FINE,
        everySubstep: false,
        drive: (scooter, plan, _bot, seconds, random, lamps) =>
          driveScooter(scooter, plan, state, controls, seconds, random, lamps),
        advance: (scooter, g, dt, wet, random) =>
          stepScooter(
            scooter,
            controls,
            dt,
            scooterWorld(g, scooter, wet),
            random,
          ),
        look: (scooter) => ({
          steer: controls.steer,
          lean: -scooter.lean,
          brake: controls.front > BRAKE_ON,
          lamps: scooter.light > LIT,
        }),
      });
    }
    case 'auto': {
      const state = newAutoDriver();
      const { gear, spin } = gearFor(AUTO_SHIFT_SPEC, speed);
      const controls = { ...AUTO_IDLE, gear };
      return physical<Autorickshaw>({
        model,
        vehicle: {
          ...newAutorickshaw({ x, z, heading }, AIR),
          speed,
          wheelSpin: speed / AUTO.wheelRadius,
          engine: 'running' as const,
          engineSpin: spin,
          runningFor: RAN,
          stoppedFor: 0,
          head: WARM,
          gear,
          auto: engaged(speed),
        },
        dt: substep ?? FINE,
        everySubstep: false,
        drive: (auto, plan, _bot, seconds, random, lamps) =>
          driveAuto(auto, plan, state, controls, seconds, random, lamps),
        advance: (auto, g, dt, wet, random) =>
          stepAutorickshaw(auto, controls, dt, autoWorld(g, auto, wet), random),
        look: (auto) => ({
          steer: auto.steered,
          lean: 0,
          brake: controls.brake > BRAKE_ON,
          lamps: auto.light > LIT,
        }),
      });
    }
    case 'ambassador':
    case 'taxi': {
      const driver = newCarDriver();
      const { gear, spin } = gearFor(AMBASSADOR_SHIFT, speed);
      const input = { ...IDLE_INPUT };
      const parked = placeOnGround(newAmbassador({ x, z, heading }, AIR), {
        heightAt,
      });
      return physical<Ambassador>({
        model,
        vehicle: {
          ...parked,
          speed,
          wheelSpin: speed / AMBASSADOR_MK4.wheelRadius,
          power: {
            ...parked.power,
            phase: 'running',
            engineSpin: spin,
            runningFor: RAN,
            coolant: WARM,
            gear,
            auto: engaged(speed),
          },
        },
        dt: substep ?? FINE,
        everySubstep: false,
        drive: (car, plan, _bot, seconds, _random, lamps) => {
          driveAmbassador(car, plan, driver, input, seconds, lamps);
          return car;
        },
        advance: (car, g, dt, wet) =>
          stepAmbassador(car, input, dt, ambassadorWorld(g, wet)),
        look: (car) => ({
          steer: car.steered,
          lean: 0,
          brake: input.brake > BRAKE_ON,
          // Switched on, glowing by the system's volts (the battery's, lifted by the dynamo).
          lamps:
            input.loads.headlamps === true && lampGlow(car.power.volts) > LIT,
        }),
      });
    }
    case 'jeep': {
      const driver = newCarDriver();
      const { gear, spin } = gearFor(JEEP_SHIFT, speed);
      const controls = { ...JEEP_IDLE, gear };
      const parked = settleJeep(newJeep(x, z, heading), (w) => {
        const at = WHEEL_AT[w];
        const c = Math.cos(heading);
        const s = Math.sin(heading);
        return heightAt(
          x + c * at.along + s * at.across,
          z - s * at.along + c * at.across,
        );
      });
      const turning = speed / CJ500D.wheelRadius;
      const wheel = (w: (typeof parked.wheels)['FL']) => ({
        ...w,
        spin: turning,
      });
      return physical<Jeep>({
        model,
        vehicle: {
          ...parked,
          speed,
          wheels: {
            FL: wheel(parked.wheels.FL),
            FR: wheel(parked.wheels.FR),
            RL: wheel(parked.wheels.RL),
            RR: wheel(parked.wheels.RR),
          },
          engine: 'running' as const,
          engineSpin: spin,
          runningFor: RAN,
          stoppedFor: 0,
          coolant: WARM,
          gear,
          auto: engaged(speed),
        },
        dt: substep ?? FINE,
        everySubstep: false,
        drive: (jeep, plan, _bot, seconds, _random, lamps) => {
          driveJeep(jeep, plan, driver, controls, seconds, lamps);
          return jeep;
        },
        advance: (jeep, g, dt, wet) =>
          stepJeep(jeep, controls, dt, jeepWorld(g, jeep, wet)),
        look: (jeep) => ({
          steer: jeep.steered,
          lean: 0,
          brake: controls.brake > BRAKE_ON,
          lamps: controls.lights && jeep.charge > 0,
        }),
      });
    }
    case 'bus':
    case 'lorry': {
      const { gear, spin, wheel } = heavyGear(speed);
      const state = newHeavyDriver();
      const parked =
        model === 'bus'
          ? settledBus(x, z, heading, heightAt)
          : settleLorry(newLorry(x, z, heading), (w) => {
              const at = lorryWheelPlace({ x, z, heading }, w);
              return heightAt(at.x, at.z);
            });
      const turning = (w: (typeof parked.wheels)['FL']) => ({
        ...w,
        spin: wheel,
      });
      const warm = {
        speed,
        wheels: {
          FL: turning(parked.wheels.FL),
          FR: turning(parked.wheels.FR),
          RL: turning(parked.wheels.RL),
          RR: turning(parked.wheels.RR),
        },
        engine: 'running' as const,
        engineSpin: spin,
        runningFor: RAN,
        stoppedFor: 0,
        coolant: WARM,
        gear,
      };
      let primed = false;
      /** His line laid on the bot's route and his memory set to drive on where it is, in its gear. */
      const seat = (bot: Bot) => {
        primed = true;
        state.driver = {
          ...state.driver,
          near: Math.round(bot.along / 2),
          gear,
          inGear: 0,
        };
      };
      if (model === 'bus') {
        const bus = { ...parked, ...warm } as ReturnType<typeof newBus>;
        let controls = { ...BUS_IDLE };
        return physical({
          model,
          vehicle: bus,
          dt: substep ?? HEAVY,
          everySubstep: true,
          drive: (v, plan, bot, seconds, _random, lamps) => {
            if (!primed) {
              driveBus(state, v, bot, plan, 0);
              seat(bot);
            }
            controls = driveBus(state, v, bot, plan, seconds, lamps);
            return v;
          },
          advance: (v, g, dt, wet) =>
            stepBus(v, controls, dt, busWorld(g, v, wet, AIR)),
          look: (v) => ({
            steer: v.steered,
            lean: 0,
            brake: controls.brake > BRAKE_ON,
            lamps: controls.lights && v.charge > 0,
          }),
        });
      }
      const lorry = { ...parked, ...warm } as ReturnType<typeof newLorry>;
      let controls = { ...LORRY_IDLE };
      return physical({
        model,
        vehicle: lorry,
        dt: substep ?? HEAVY,
        everySubstep: true,
        drive: (v, plan, bot, seconds, _random, lamps) => {
          if (!primed) {
            driveLorry(state, v, bot, plan, 0);
            seat(bot);
          }
          controls = driveLorry(state, v, bot, plan, seconds, lamps);
          return v;
        },
        advance: (v, g, dt, wet) =>
          stepLorry(v, controls, dt, lorryWorld(g, v, wet, AIR)),
        look: (v) => ({
          steer: v.steered,
          lean: 0,
          brake: controls.brake > BRAKE_ON,
          lamps: controls.lights && v.charge > 0,
        }),
      });
    }
  }
}

/** The kit's bot set where the sim has the vehicle: place, heading, speed, and its spot on its route found again. */
export function toKit(physical: Physical, bot: Bot): void {
  const pose = physical.pose();
  bot.x = pose.x;
  bot.z = pose.z;
  bot.heading = pose.heading;
  bot.speed = Math.max(0, pose.speed);
  locate(bot);
}
