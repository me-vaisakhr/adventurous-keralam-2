import { bodyHealth } from './ambassador-parts.js';
import { engineFriction, engineTorque, throttleOpening } from './engine.js';
import { exhaustOf, type Exhaust } from './exhaust.js';
import {
  AMBASSADOR_MK4 as SPEC,
  AMBASSADOR_MK4_MOUNTS,
} from './specs/ambassador-mk4.js';
import { RPM } from './units.js';
import { engineShake, type MountSpec, type Shake } from './vibration.js';
import type { Ambassador } from './ambassador.js';

/**
 * What the client shows of the Ambassador's engine: its shake on the mounts and the smoke from its tailpipe, worked
 * out from the car's state, with what its parts change: a loud exhaust without the silencer, worn mounts shaking the
 * body more, and rain inside with a door, a lid or a pane missing. Only a type comes from ambassador.ts (erased), so
 * there is no import cycle with it.
 */

/** Mounts worn below `below` of their share shake rougher by `roughness` and pass `transmit` times the shake on. */
const WORN = { below: 0.5, roughness: 0.3, transmit: 3 } as const;
/** The worn mounts, built once. */
const WORN_MOUNTS: MountSpec = {
  ...AMBASSADOR_MK4_MOUNTS,
  transmit: AMBASSADOR_MK4_MOUNTS.transmit * WORN.transmit,
};

/**
 * What the client shows of the engine now: the shake on its mounts at the car's shake phase (which `stepAmbassador`
 * advances), and the smoke from the tailpipe (or steam from the bonnet). Pure; worked out from the car's state each
 * frame, nothing stored. The throttle is the pedal the car last stepped with (`power.lastThrottle`, already zero
 * without a driver in the driver's seat); the choke is the one thing the state does not keep, so it comes in as
 * `choke`, the lever as the driver holds it now. The shut-off judder plays for a while after the engine stops turning
 * by any road, a failed crank among them (cranking to stopped restarts `stoppedFor` too): the engine does stop turning
 * then, so it judders as it would switched off. Without the silencer the exhaust is `loud`; it rains inside when
 * `air.rain` (0–1, absent none) falls and a door, the bonnet, the boot lid or a glass pane is missing.
 */
export function ambassadorEffects(
  car: Ambassador,
  choke: boolean,
  air: { air: number; humidity: number; rain?: number },
): { shake: Shake; exhaust: Exhaust & { loud: boolean }; rainInside: boolean } {
  const { engine, cooling } = SPEC.power;
  const power = car.power;
  const rpm = power.engineSpin * RPM;
  const opening = throttleOpening(engine, power.lastThrottle, choke);
  const running = power.phase === 'running';
  const body = bodyHealth(car);
  const worn = body.mounts < WORN.below;
  const net = running
    ? engineTorque(engine, rpm, opening, power.wear) -
      engineFriction(engine, rpm, opening)
    : 0;
  // Rough when cold, on the choke, misfiring or worn; never quite smooth.
  const cold = power.coolant < engine.catchAfter.coldBelow;
  const roughness = Math.min(
    1,
    0.15 +
      power.misfire * 0.8 +
      (cold ? 0.3 : 0) +
      (choke ? 0.2 : 0) +
      power.wear * 0.4 +
      (worn ? WORN.roughness : 0),
  );
  return {
    shake: engineShake(
      worn ? WORN_MOUNTS : AMBASSADOR_MK4_MOUNTS,
      {
        phase: power.phase,
        rpm,
        runningFor: power.runningFor,
        stoppedFor: power.stoppedFor,
        netTorque: net,
        roughness,
        misfire: power.misfire,
      },
      car.shakePhase,
    ),
    exhaust: {
      ...exhaustOf({
        phase: power.phase,
        rpm,
        opening,
        choke,
        coolant: power.coolant,
        coldBelow: engine.catchAfter.coldBelow,
        air: air.air,
        humidity: air.humidity,
        wear: power.wear,
        misfire: power.misfire,
        runningFor: power.runningFor,
        boiling: power.coolant > cooling.boils,
      }),
      loud: body.loud,
    },
    rainInside: body.open && (air.rain ?? 0) > 0,
  };
}
