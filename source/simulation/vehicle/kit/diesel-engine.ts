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
  type DieselKey,
  type DieselSpec,
} from '../diesel.js';
import { fuelBurn, type EngineFigures } from '../engine.js';
import { RPM } from '../units.js';
import type { FrameStart, KitInput } from './definition.js';
import type {
  FourWheelDriveEngine,
  FourWheelDriveTypes,
  FourWheelDriveVehicle,
} from './four-wheel-drive.js';
import { autoClutchPedal, type AutoClutched } from './rider.js';

/**
 * A diesel's engine half for the four-wheel-drive body (the jeep's, kit/four-wheel-drive.ts's `FourWheelDriveEngine`,
 * made a factory over its figures; for the lorry now, the bus and the jeep later): the key and the glow plugs, the
 * starter on the battery's volts, catching when cranked fast and hot enough, stopped by the stop knob, the key, running
 * dry or rolling over; the governor's rack and its torque, friction and compression; a stall; the diesel burnt, its
 * heat, the battery charged and drawn, a seizure, a torn filler leaking; water at the intake hydrolocking it. Its
 * overturning is the vehicle's own crash glue.
 */

/** Its cooling: thermostat shut below `opens` °C, wider above; the radiator's loss by speed; holed; seizing past `seizes`. */
export interface DieselCooling {
  opens: number;
  shut: number;
  opening: number;
  still: number;
  perSpeed: number;
  holed: number;
  heat: number;
  stopped: number;
  soak: number;
  seizes: number;
}

export interface DieselEngineSpec {
  engine: EngineFigures;
  diesel: DieselSpec;
  /** The battery's capacity (A·h) and the dynamo's charge (A·h/s), charging above `chargesAbove` rpm; the lights' draw (A·h/s). */
  battery: { capacity: number; charge: number };
  chargesAbove: number;
  lightsDraw: number;
  /** A torn filler neck's leak (L/s). */
  fillerLeak: number;
  cooling: DieselCooling;
  /** The automatic clutch slips it away from this (rpm). Just caught, it picks up for `settle` s before it can stall. */
  launch: number;
  settle: number;
}

/** What a diesel vehicle's state has for its engine half. */
export interface DieselWorked extends FourWheelDriveVehicle, AutoClutched {
  engine: 'stopped' | 'cranking' | 'running' | 'seized';
  runningFor: number;
  stoppedFor: number;
  glow: number;
  coolant: number;
  fuel: number;
  charge: number;
  wear: number;
  airlocked: boolean;
  broken: string[];
}

/** The driver's hands for it. */
export interface DieselHands extends KitInput {
  key: DieselKey;
  stop: boolean;
  throttle: number;
  lights: boolean;
  manualClutch: boolean;
  clutch: number;
}

export function dieselAxleEngine<
  T extends FourWheelDriveTypes & { vehicle: DieselWorked; input: DieselHands },
>(
  spec: DieselEngineSpec,
  overturned: (frame: FrameStart<T>, side: number) => void,
): FourWheelDriveEngine<T> {
  const { engine: figures, diesel, cooling } = spec;
  const clutch = autoClutchPedal(figures.idle, spec.launch);
  // The engine's spin as the substep began (rad/s): it stalls only while slowing (vehicles step one at a time).
  let spinBefore = 0;
  return {
    torque({ next, input, setup }, rpm, dt, out) {
      spinBefore = next.engineSpin;
      // The key, the glow plugs, the starter.
      next.glow = stepGlow(diesel, next.glow, input.key === 'heat', dt);
      const volts = dieselVolts(diesel, next.charge);
      const cranking =
        input.key === 'start' &&
        next.engine !== 'running' &&
        next.engine !== 'seized' &&
        canCrank(diesel, volts);
      if (cranking) {
        next.charge = Math.max(0, next.charge - diesel.starter.draw * dt);
        if (next.engine === 'stopped') next.engine = 'cranking';
      } else if (next.engine === 'cranking') next.engine = 'stopped';
      // It fires once cranked fast enough with the chambers hot enough: the glow plugs cold, or a warm engine.
      if (
        next.engine === 'cranking' &&
        crankedFast(diesel, rpm) &&
        chambersHot(diesel, next.glow, next.coolant) &&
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
        (input.stop ||
          next.fuel <= 0 ||
          input.key === 'off' ||
          next.rolled !== 0)
      ) {
        next.engine = 'stopped';
        // Run dry, it draws air into the injection pump: it will not fire again until bled.
        if (next.fuel <= 0) next.airlocked = true;
        next.events.push(next.fuel <= 0 ? 'out-of-fuel' : 'stopped');
      }
      const running = next.engine === 'running';
      // The governor: holds idle, gives what the pedal asks, cuts off over the top.
      const rack = running ? governorRack(diesel, rpm, input.throttle) : 0;
      out.running = running;
      out.cranking = next.engine === 'cranking';
      out.made = running ? dieselTorque(figures, rpm, rack, next.wear) : 0;
      out.starter = cranking ? starterTorque(diesel, volts, rpm) : 0;
      // Stopped, its compression holds it (in gear on a hill); turning, that is mostly given back each turn.
      const holding = running ? 0 : compressionHold(diesel, next.wear);
      out.resistance = dieselFriction(figures, rpm) + holding;
      out.friction = turningFriction(
        figures,
        rpm,
        holding,
        next.engineSpin > 0,
      );
      out.inertia = figures.inertia;
      // The clutch pedal: the driver's own, or the shared automatic clutch's, by what the driven wheels would turn
      // it at.
      const { ratio, driven } = setup;
      const w = next.wheels;
      const carrier =
        driven === 'all'
          ? (w.FL.spin + w.FR.spin + w.RL.spin + w.RR.spin) / 4
          : (w.RL.spin + w.RR.spin) / 2;
      out.clutch = clutch(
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
      // Below its stall speed it dies only while it is being dragged down: just caught and still picking up (a
      // heavy flywheel climbing from the starter's speed), it is not stalling.
      if (
        out.running &&
        next.runningFor > spec.settle &&
        next.engineSpin * RPM < figures.stall &&
        next.engineSpin < spinBefore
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
        next.fuel - fuelBurn(figures, watts, running) * dt,
      );
      const thermostat =
        next.coolant < cooling.opens
          ? cooling.shut
          : 1 + (next.coolant - cooling.opens) * cooling.opening;
      const loss =
        (next.coolant - world.air) *
        (cooling.still + cooling.perSpeed * Math.abs(next.speed)) *
        thermostat *
        (next.broken.includes('radiator') ? cooling.holed : 1);
      next.coolant +=
        (watts * cooling.heat - loss) * dt * (running ? 1 : cooling.stopped);
      if (!running)
        next.coolant -= (next.coolant - world.air) * cooling.soak * dt;
      if (running && rpm > spec.chargesAbove)
        next.charge = Math.min(
          spec.battery.capacity,
          next.charge + spec.battery.charge * dt,
        );
      if (input.lights)
        next.charge = Math.max(0, next.charge - spec.lightsDraw * dt);
      if (running && next.coolant > cooling.seizes) {
        next.engine = 'seized';
        next.events.push('seized');
      }
      if (next.broken.includes('fuel-filler'))
        next.fuel = Math.max(0, next.fuel - spec.fillerLeak * dt);
      next.stoppedFor = next.engine === 'running' ? 0 : next.stoppedFor + dt;
    },
    // Over the air cleaner's mouth: water drawn into the cylinders, and it stops dead (hydrolocked).
    drowned({ next }) {
      if (next.engine !== 'running') return;
      next.engine = 'seized';
      next.events.push('drowned');
    },
    overturned,
  };
}
