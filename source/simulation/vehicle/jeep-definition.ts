import {
  canCrank,
  chambersHot,
  compressionHold,
  crankedFast,
  dieselFed,
  dieselFriction,
  dieselTorque,
  dieselVolts,
  governorRack,
  starterTorque,
  stepGlow,
  turningFriction,
} from './diesel.js';
import { fuelBurn } from './engine.js';
import { jeepOverturned, jeepStrike } from './jeep-crash.js';
import type {
  KitInput,
  VehicleDefinition,
  VehicleHook,
} from './kit/definition.js';
import {
  edgeSampler,
  steeringPull,
  stepWheelTyres,
  tyreLoadKg,
  tyresFromCrash,
  type SteeringPullSpec,
} from './kit/four-wheel.js';
import {
  AXLE_WHEELS,
  axleFigures,
  axleTyreSag,
  axleWater,
  axleWheelPlace,
  fourWheelDriveBody,
  type AxleLoad,
  type AxleWheel,
  type FourWheelDriveEngine,
  type FourWheelDriveReport,
  type FourWheelDriveSetup,
  type FourWheelDriveTypes,
} from './kit/four-wheel-drive.js';
import { autoClutchPedal, riderShift } from './kit/rider.js';
import {
  gaugesStage,
  shakeStage,
  wadingStage,
  wetBrakesStage,
} from './kit/stages.js';
import {
  CJ500D,
  JEEP_BODY,
  JEEP_DIESEL as DIESEL,
  JEEP_ENGINE,
  JEEP_FOOTPRINT,
  JEEP_MOUNTS,
  JEEP_WADING,
  type JeepGear,
} from './specs/jeep.js';
import { GRAVITY } from '../plants.js';
import { RPM, clamp } from './units.js';
import type { Jeep, JeepControls, JeepWorld } from '../jeep.js';

/**
 * The Mahindra CJ 500 D as a definition on the vehicle kit (kit/definition.ts; migrations plan phase 5): the
 * four-wheel-drive body (kit/four-wheel-drive.ts) worked by its own engine half, the diesel add-on (diesel.ts: the glow
 * plugs on the key's heat position, catching hot enough, the stop knob cutting its fuel, the governor, its compression
 * holding it) with the shared engine's friction and burn (engine.ts), the shared automatic clutch unless the driver
 * works the pedal (kit/rider.ts), and its own cooling and battery. The stages it lists: `shift` (the driver's gear,
 * dipping the automatic clutch through a change), `wade` (the shared wading, its air cleaner's mouth at 0.55 m), `brakes` (wet drums), `tyres` (the shared tyre
 * stepping: leaks, heat, the edges it meets, ruin driven flat, wear), `gauges` (its electric gauges), `crash` (its strike,
 * jeep-crash.ts, a blow at a wheel bursting its tyre) and `shake`. Its own hooks: the transfer case (2H, 4H, N, 4L: which
 * axles are driven and at what overall ratio) and the hubs (free, nothing drives the front), both before the body; the
 * trailer on its hitch after it. `stepJeep` (jeep.ts) is the kit's pipeline over this definition. Only types come from
 * jeep.ts (erased), so there is no import cycle with it.
 */

/** The driver's hands and feet and what it carries, as the kit's pipeline takes them. */
export interface JeepInput extends JeepControls, KitInput {
  /** Its weight and where it acts with all it carries (jeep-load.ts); what it tows (kg). */
  load: AxleLoad;
  towed: number;
}

export interface JeepTypes extends FourWheelDriveTypes {
  vehicle: Jeep;
  input: JeepInput;
  world: JeepWorld;
  setup: FourWheelDriveSetup;
  body: FourWheelDriveReport;
}

/** Fast substeps a second; the longest frame stepped at once (s): a longer one is clamped to it. */
export const JEEP_STEPS = 600;
export const JEEP_MAX_FRAME = 0.1;
/** Just caught, it picks up to idle before it can stall (s). */
const SETTLE = 0.5;
/**
 * The automatic clutch slips it away from about this (rpm), as a driver feeding the pedal out on a diesel's low-down
 * pull does; its clutch pedal the driver's with Shift (kit/rider.ts `autoClutchPedal`).
 */
const LAUNCH_RPM = 1300;
const CLUTCH = autoClutchPedal(CJ500D.engine.idle, LAUNCH_RPM);
/** The alternator charges above this (rpm). */
const CHARGES_ABOVE = 1200;
/** The lights' draw (A·h/s). */
const LIGHTS_DRAW = 0.003;
/** A torn filler neck leaks its diesel (L/s). */
const FILLER_LEAK = 0.01;
/**
 * Its cooling: the thermostat shut below 80 °C (the radiator barely used), opening wider above: about 89 °C flat out;
 * the radiator's loss to the air by the speed; a holed one keeps a little of it; past 120 °C it seizes.
 */
const COOLING = {
  opens: 80,
  shut: 0.3,
  opening: 0.8,
  still: 0.004,
  perSpeed: 0.0004,
  holed: 0.12,
  heat: 0.00018,
  stopped: 0.3,
  soak: 0.001,
  seizes: 120,
} as const;
/**
 * A crash's bent wheels and linkage pull its steering, and a flat tyre (below 60 kPa) its way, a front one more, as the
 * Mark 4's (kit/four-wheel.ts `steeringPull`). Its wheels are never off and their nuts never loose.
 */
const PULLS: SteeringPullSpec = {
  bentSteering: 0.05,
  bentWheel: 0.035,
  flat: 0.03,
  rearFlat: 0.01,
  flatBelow: 60,
  flatPullSpeed: 6,
  wheelOff: 0,
  looseNuts: 0,
};
const ON = {
  'front-left': true,
  'front-right': true,
  'rear-left': true,
  'rear-right': true,
} as const;
const TIGHT = {
  'front-left': 1,
  'front-right': 1,
  'rear-left': 1,
  'rear-right': 1,
} as const;

/** Its body's figures (the springs' rest, the tyre's stiffness), worked out once. */
const FIGURES = axleFigures(JEEP_BODY);
/** The edges each wheel meets along a frame's path: the ground's height under each wheel. */
const TYRE_EDGES = edgeSampler<AxleWheel>(AXLE_WHEELS, (pose, world, out) => {
  for (const wheel of AXLE_WHEELS) {
    const at = axleWheelPlace(JEEP_BODY, pose, wheel);
    out[wheel] = world.heightAt?.(at.x, at.z) ?? 0;
  }
});
const EDGES: Record<AxleWheel, number> = { FL: 0, FR: 0, RL: 0, RR: 0 };

/** The overall ratio, engine turns per wheel turn, through the gearbox, the transfer and the axle (0 if none). */
export function jeepRatio(gear: JeepGear, transfer: Jeep['transfer']): number {
  if (transfer === 'N') return 0;
  const box = CJ500D.gears[gear];
  return (
    box *
    (transfer === '4L' ? CJ500D.transfer.low : CJ500D.transfer.high) *
    CJ500D.axle
  );
}

/**
 * Its engine half for the four-wheel-drive body: the key and the glow plugs, the starter on the battery's volts,
 * catching when cranked fast and hot enough, stopped by the stop knob, the key, running dry or rolling over; the
 * governor's rack and the torque it makes, its friction and compression; a stall; then the diesel burnt, its heat, the
 * battery charged and drawn, a seizure, a torn filler leaking; water at the air cleaner hydrolocking it; over on its
 * side, its crash glue.
 */
const JEEP_ENGINE_HALF: FourWheelDriveEngine<JeepTypes> = {
  torque({ next, input, setup }, rpm, dt, out) {
    // The key, the glow plugs, the starter.
    next.glow = stepGlow(DIESEL, next.glow, input.key === 'heat', dt);
    const volts = dieselVolts(DIESEL, next.charge);
    const cranking =
      input.key === 'start' &&
      next.engine !== 'running' &&
      next.engine !== 'seized' &&
      canCrank(DIESEL, volts);
    if (cranking) {
      next.charge = Math.max(0, next.charge - DIESEL.starter.draw * dt);
      if (next.engine === 'stopped') next.engine = 'cranking';
    } else if (next.engine === 'cranking') next.engine = 'stopped';
    // It fires once cranked fast enough with the chambers hot enough: the glow plugs cold, or a warm engine.
    if (
      next.engine === 'cranking' &&
      crankedFast(DIESEL, rpm) &&
      chambersHot(DIESEL, next.glow, next.coolant) &&
      dieselFed(next.fuel, next.airlocked) &&
      !input.stop
    ) {
      next.engine = 'running';
      next.runningFor = 0;
      next.events.push('caught');
    }
    // The stop knob cuts its fuel (a diesel has no ignition to cut); dry, keyed off or rolled over, it stops too.
    if (
      next.engine === 'running' &&
      (input.stop || next.fuel <= 0 || input.key === 'off' || next.rolled !== 0)
    ) {
      next.engine = 'stopped';
      // Run dry, it draws air into the injection pump: it will not fire again until bled.
      if (next.fuel <= 0) next.airlocked = true;
      next.events.push(next.fuel <= 0 ? 'out-of-fuel' : 'stopped');
    }
    const running = next.engine === 'running';
    // The governor: holds idle, gives what the pedal asks, cuts off over the top.
    const rack = running ? governorRack(DIESEL, rpm, input.throttle) : 0;
    out.running = running;
    out.cranking = next.engine === 'cranking';
    out.made = running ? dieselTorque(JEEP_ENGINE, rpm, rack, next.wear) : 0;
    out.starter = cranking ? starterTorque(DIESEL, volts, rpm) : 0;
    // Stopped, its compression holds it (in gear on a hill); turning, that is mostly given back each turn.
    const holding = running ? 0 : compressionHold(DIESEL, next.wear);
    out.resistance = dieselFriction(JEEP_ENGINE, rpm) + holding;
    out.friction = turningFriction(
      JEEP_ENGINE,
      rpm,
      holding,
      next.engineSpin > 0,
    );
    out.inertia = JEEP_ENGINE.inertia;
    // The clutch pedal: the driver's own, or the shared automatic clutch's, by what the driven wheels would turn it at.
    const { ratio, driven } = setup;
    const wheels = next.wheels;
    const carrier =
      driven === 'all'
        ? (wheels.FL.spin + wheels.FR.spin + wheels.RL.spin + wheels.RR.spin) /
          4
        : (wheels.RL.spin + wheels.RR.spin) / 2;
    out.clutch = CLUTCH(
      next,
      input,
      rpm,
      carrier * ratio * RPM,
      ratio === 0,
      dt,
    );
  },
  turned({ next }, out, dt) {
    if (out.running) next.runningFor += dt;
    if (
      out.running &&
      next.runningFor > SETTLE &&
      next.engineSpin * RPM < JEEP_ENGINE.stall
    ) {
      next.engine = 'stopped';
      next.events.push('stalled');
    }
  },
  after({ next, input, world }, out, rpm, dt) {
    const running = out.running;
    // Fuel, heat, the battery.
    const watts = running ? Math.max(0, out.made * next.engineSpin) : 0;
    next.fuel = Math.max(
      0,
      next.fuel - fuelBurn(JEEP_ENGINE, watts, running) * dt,
    );
    const thermostat =
      next.coolant < COOLING.opens
        ? COOLING.shut
        : 1 + (next.coolant - COOLING.opens) * COOLING.opening;
    const cooling =
      (next.coolant - world.air) *
      (COOLING.still + COOLING.perSpeed * Math.abs(next.speed)) *
      thermostat *
      (next.broken.includes('radiator') ? COOLING.holed : 1);
    next.coolant +=
      (watts * COOLING.heat - cooling) * dt * (running ? 1 : COOLING.stopped);
    if (!running)
      next.coolant -= (next.coolant - world.air) * COOLING.soak * dt;
    if (running && rpm > CHARGES_ABOVE)
      next.charge = Math.min(
        CJ500D.battery.capacity,
        next.charge + CJ500D.battery.charge * dt,
      );
    if (input.lights) next.charge = Math.max(0, next.charge - LIGHTS_DRAW * dt);
    if (running && next.coolant > COOLING.seizes) {
      next.engine = 'seized';
      next.events.push('seized');
    }
    if (next.broken.includes('fuel-filler'))
      next.fuel = Math.max(0, next.fuel - FILLER_LEAK * dt);
    next.stoppedFor = next.engine === 'running' ? 0 : next.stoppedFor + dt;
  },
  // Over the air cleaner's mouth: water drawn into the cylinders, and it stops dead (hydrolocked).
  drowned({ next }) {
    if (next.engine !== 'running') return;
    next.engine = 'seized';
    next.events.push('drowned');
  },
  overturned: ({ next, setup }, side) =>
    jeepOverturned(next, side, setup.load.height),
};

/** The transfer lever: neutral drives nothing; 2H the rear; 4H and 4L all four (low range multiplying the torque). */
const TRANSFER: VehicleHook<JeepTypes> = {
  id: 'transfer',
  at: 'setup',
  run({ car, input, setup }) {
    setup.ratio = jeepRatio(input.gear, car.transfer);
    setup.driven =
      car.transfer === '4H' || car.transfer === '4L' ? 'all' : 'rear';
  },
};

/** The front hubs: free, the front wheels roll free whatever the transfer asks; locked, the front axle can drive. */
const HUBS: VehicleHook<JeepTypes> = {
  id: 'hubs',
  at: 'setup',
  run({ car, setup }) {
    if (car.hubs === 'free') setup.driven = 'rear';
  },
};

/** The trailer follows its hitch; reversed too sharply it folds against the jeep. */
const TRAILER: VehicleHook<JeepTypes> = {
  id: 'trailer',
  at: 'body',
  run({ next, total }) {
    if (!next.trailer) return;
    const length = CJ500D.trailer.length;
    const offset = CJ500D.wheelbase / 2 + CJ500D.trailer.hitch;
    const bend = next.heading - next.trailer.heading;
    const rate =
      (next.speed / length) * Math.sin(bend) -
      ((offset * next.yawRate) / length) * Math.cos(bend);
    const heading = next.trailer.heading + rate * total;
    next.trailer = { ...next.trailer, heading };
    const folded = Math.abs(
      Math.atan2(
        Math.sin(next.heading - heading),
        Math.cos(next.heading - heading),
      ),
    );
    if (folded > 1.1 && !next.jackknifed) {
      next.jackknifed = true;
      next.events.push('jackknifed');
      next.speed = 0;
    }
  },
};

export const JEEP_DEFINITION: VehicleDefinition<JeepTypes> = {
  id: 'jeep',
  body: fourWheelDriveBody<JeepTypes>(JEEP_BODY, JEEP_ENGINE_HALF),
  fastSteps: JEEP_STEPS,
  maxFrame: JEEP_MAX_FRAME,
  begin: (jeep) => ({
    ...jeep,
    wheels: {
      FL: { ...jeep.wheels.FL },
      FR: { ...jeep.wheels.FR },
      RL: { ...jeep.wheels.RL },
      RR: { ...jeep.wheels.RR },
    },
    events: [],
    crash: undefined,
  }),
  mass: (input) => input.load.mass,
  setup: (jeep, input) => {
    // A bent steering gets only half its lock; a wheel bent in a crash pulls toward its side (its toe knocked out).
    const bent = (id: string) => jeep.broken.includes(id);
    const lock = bent('steering') ? CJ500D.lock / 2 : CJ500D.lock;
    const { pull } = steeringPull(
      PULLS,
      {
        bent: {
          'front-left': bent('wheel-FL'),
          'front-right': bent('wheel-FR'),
          steering: bent('steering'),
        },
        wheels: ON,
        nuts: TIGHT,
      },
      {
        'front-left': jeep.wheels.FL,
        'front-right': jeep.wheels.FR,
        'rear-left': jeep.wheels.RL,
        'rear-right': jeep.wheels.RR,
      },
      jeep.speed,
    );
    return {
      load: input.load,
      towed: input.towed,
      // The transfer case and the hubs set these (their hooks).
      driven: 'rear',
      ratio: 0,
      brake: input.brake,
      handbrake: input.handbrake,
      steer: clamp(input.steer + pull, -lock, lock),
      drag:
        CJ500D.drag[jeep.top] +
        (jeep.windscreen === 'folded' ? CJ500D.drag.folded : 0),
      bent: {
        FL: bent('wheel-FL'),
        FR: bent('wheel-FR'),
        RL: bent('wheel-RL'),
        RR: bent('wheel-RR'),
      },
    };
  },
  before: {
    // The driver's gear recorded; a change with the automatic clutch dips it.
    shift: riderShift<JeepGear, JeepTypes>('N'),
    wade: wadingStage<AxleWheel, JeepTypes>(JEEP_WADING, axleWater(JEEP_BODY)),
  },
  after: {
    brakes: wetBrakesStage<JeepTypes>(JEEP_WADING.drums),
    // Leaks, heat, the edges and corners that fail them, ruin and chewing driven flat, wear (kit/four-wheel.ts).
    tyres: ({ car, next, world, total }) => {
      TYRE_EDGES.edgesMet(car, next, world, EDGES);
      const moving = Math.abs(next.speed) > 1;
      stepWheelTyres<AxleWheel>(
        AXLE_WHEELS,
        JEEP_BODY.tyre,
        next.wheels,
        EDGES,
        {
          seconds: total,
          speed: next.speed,
          sideways: Math.abs(next.yawRate * next.speed),
          air: world.air,
          odometer: next.odometer,
          crashes: next.crashes,
          events: next.events,
        },
        {
          fitted: () => true,
          ground: (wheel) => {
            const at = axleWheelPlace(JEEP_BODY, car, wheel);
            return world.groundAt(at.x, at.z);
          },
          // The load it carried as the frame began: what it meets an edge with.
          loadKg: (wheel) => tyreLoadKg(JEEP_BODY.tyre, car.wheels[wheel].load),
          locked: (wheel) => moving && next.wheels[wheel].spin === 0,
          drop: (wheel) =>
            axleTyreSag(
              FIGURES,
              next.wheels[wheel].kPa,
              next.wheels[wheel].load,
            ),
        },
      );
    },
    // Its electric gauges live only with the key on and the battery; the oil lamp out with the engine running.
    gauges: gaugesStage<JeepTypes>(({ next, input }) => ({
      ignition: input.key !== 'off' && next.charge > 1,
      speedKmh: next.speed * 3.6,
      fuelShare: next.fuel / CJ500D.tank,
      coolant: next.coolant,
      charging:
        next.engine === 'running' && next.engineSpin * RPM > CHARGES_ABOVE,
      oilPressure: next.engine === 'running',
      slosh: next.accel / GRAVITY,
      odometerKm: next.odometer / 1000,
    })),
    // Against walls, trees and people (jeep-crash.ts); a blow at a wheel bursts or cuts its tyre.
    crash: ({ car, next, world, total }) => {
      jeepStrike(next, world, { from: car, total });
      tyresFromCrash<AxleWheel>(
        AXLE_WHEELS,
        next.wheels,
        next.crash,
        (wheel) => `wheel-${wheel}`,
        next.events,
      );
    },
    shake: shakeStage<JeepTypes>(JEEP_MOUNTS, (jeep) => ({
      phase: jeep.engine,
      rpm: jeep.engineSpin * RPM,
      stoppedFor: jeep.stoppedFor,
    })),
  },
  hooks: [TRANSFER, HUBS, TRAILER],
  describe: {
    seats: CJ500D.seats,
    wheels: AXLE_WHEELS,
    tyre: 'jeep',
    parts: [],
    openings: ['bonnet', 'tailgate'],
    panes: ['windscreen', 'mirror-left', 'mirror-right'],
  },
  footprint: JEEP_FOOTPRINT,
};
