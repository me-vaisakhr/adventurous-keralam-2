import {
  stepAutoClutch,
  type AutoClutch,
  type AutoClutchInput,
} from './auto-clutch.js';
import {
  clutchGrip,
  clutchTorque,
  clutchTorqueAgainstFixed,
  type ClutchSolve,
} from './clutch.js';
import { boilingPoint, stepCooling, type CoolingSpec } from './cooling.js';
import {
  batteryVolts,
  chargingAmps,
  loadAmps,
  sparks,
  stepCharge,
  systemVolts,
  type ElectricsSpec,
  type Load,
} from './electrics.js';
import {
  catchOpening,
  crankingNeeded,
  engineFriction,
  engineTorque,
  fuelBurn,
  throttleOpening,
  type EngineSpec,
} from './engine.js';
import {
  fuelQuality,
  litresOf,
  pickupUncovered,
  stepFuelLine,
  weatherTank,
  type Tank,
  type TankSpec,
  type Tap,
} from './fuel.js';
import type { GearboxSpec } from './gearbox.js';
import { crankingSpeed } from './starter.js';
import { clamp, pushOnce, RPM } from './units.js';

/**
 * A vehicle's powertrain, its parts worked together: the key and battery crank the engine through the starter; it
 * catches with spark, fuel and a mixture right for its warmth; it makes torque against its friction and spins its
 * flywheel; the clutch (the player's, with Shift held, or the automatic one) passes torque through the gearbox and
 * final drive to the driven wheels; dragged too slow it stalls; turned fast enough by the wheels with the key on it
 * fires (a bump start); switched off hot, a carburettor engine may run on a moment; seized, it is a fixed shaft the
 * clutch holds the wheels against and the starter cannot turn. The fast step (thousands a second) does the stiff parts;
 * the slow step (60 a second) the fuel line, battery and cooling. Both mutate the state they are given, the vehicle
 * step's own copy for the frame, so the hot loop allocates nothing.
 */

export type EnginePhase = 'stopped' | 'cranking' | 'running' | 'seized';
export type KeyPosition = 'off' | 'on' | 'start';

export interface PowertrainSpec<G extends string> {
  engine: EngineSpec;
  electrics: ElectricsSpec;
  gearbox: GearboxSpec<G>;
  finalDrive: number;
  efficiency: number;
  clutch: { grip: number };
  /** The driven wheels' and half-shafts' inertia (kg·m²). */
  wheelInertia: number;
  tank: TankSpec;
  cooling: CoolingSpec;
  /** Turned over this fast (rpm) by the wheels, a stopped engine with the key on fires. */
  bumpStart: number;
  /** Switched off with the coolant above this (°C), it runs on this long (s). */
  runOn: { above: number; seconds: number };
}

export interface PowertrainState<G extends string> {
  engineSpin: number;
  phase: EnginePhase;
  /** How long the starter has turned it this go, how long it has run since it caught, run-on left (s). */
  cranked: number;
  runningFor: number;
  runOn: number;
  wear: number;
  coolant: number;
  water: number;
  charge: number;
  tank: Tank;
  gear: G;
  auto: AutoClutch;
  /** The automatic clutch's last reason (its notification is given once per change; cleared while it is not working). */
  autoReason: string;
  /** The clutch pedal as it is now (0 up – 1 down): the player's or the automatic one's. */
  clutch: number;
  /** Work done (J) since the slow step last burnt fuel for it. */
  work: number;
  /** Fuel burnt at the last slow step (L/s): the heat going into the coolant and down the exhaust. */
  burn: number;
  starved: boolean;
  fuelRuns: boolean;
  misfire: number;
  /** Seconds since the engine stopped running or cranking (0 while it turns under its own power or the starter). */
  stoppedFor: number;
  /** The dynamo's or alternator's current at the last slow step (A). */
  charging: number;
  /**
   * The system's volts at the last slow step (V), what the lamps and gauges see: the battery's under its loads, lifted
   * towards 14 V as the dynamo charges; 0 with the battery out.
   */
  volts: number;
  /** The throttle pedal last substep (to catch a sharp lift-off). */
  lastThrottle: number;
  /** Gearbox wear 0–1 (run dry it grinds itself up), and whether it has seized. */
  gearboxWear: number;
  gearboxSeized: boolean;
  /** The misfire from the fuel alone (set by the slow step); `misfire` adds dead cylinders and a clogged filter to it. */
  fuelMisfire: number;
  /**
   * Clutch slip work (J): |clutch torque × slip speed| summed over the fast substeps, for the plate's wear. The
   * powertrain only adds to it: the vehicle reads it and resets it to 0 each frame.
   */
  slipWork: number;
}

/**
 * What the vehicle's parts leave the powertrain to work with, worked out once a frame by the vehicle from its parts list
 * (none of it is a health bar: each field is one real thing). Absent, everything is sound.
 */
export interface PowertrainHealth {
  /** The battery is in (out: no volts at all, so no starter and no coil spark; the dynamo has nothing to charge). */
  battery: boolean;
  /** The fan belt drives the dynamo, the water pump and the fan. */
  fanBelt: boolean;
  /** The radiator cap holds pressure (off: it boils over sooner and loses water faster). */
  radiatorCap: boolean;
  /** Water lost through a holed radiator (L/min). */
  radiatorLeak: number;
  /** The distributor cap and coil make a spark at all. */
  spark: boolean;
  /** The share of cylinders firing (a lead off: 3 of 4 = 0.75). */
  firing: number;
  /** The air filter's condition (0 when missing; low when clogged), and whether one is fitted at all. */
  airFilter: number;
  airFilterFitted: boolean;
  /** Engine oil level, 0 empty – 1 full. */
  oil: number;
  /** The clutch cable is whole (broken: the pedal does nothing, the clutch stays engaged). */
  clutchCable: boolean;
  /** The clutch plate's condition 0–1 (worn: it slips under load). */
  clutchPlate: number;
  /** The prop shaft and both half-shafts are whole (any broken: no drive reaches the wheels). */
  driveline: boolean;
  /** Gearbox oil level, 0 empty – 1 full. */
  gearboxOil: number;
  /**
   * Fuel can reach the carburettor: the tank, the fuel line and the carburettor are there (default true). Without, the
   * float bowl is not refilled and the engine runs only until it is empty.
   */
  fuelFeed?: boolean;
}

/** Every part fitted and sound, every fluid full. */
export const SOUND: Readonly<PowertrainHealth> = {
  battery: true,
  fanBelt: true,
  radiatorCap: true,
  radiatorLeak: 0,
  spark: true,
  firing: 1,
  airFilter: 1,
  airFilterFitted: true,
  oil: 1,
  clutchCable: true,
  clutchPlate: 1,
  driveline: true,
  gearboxOil: 1,
};

export interface PowertrainInput {
  /** Whether someone sits in the driver's seat: without them the pedals and wheel are left alone. */
  driver: boolean;
  throttle: number;
  /** The player's clutch pedal 0–1, used only with `manualClutch` (Shift held). */
  clutch: number;
  manualClutch: boolean;
  key: KeyPosition;
  choke: boolean;
  tap: Tap;
  loads: Partial<Record<Load, boolean>>;
  /** What the parts leave it (default `SOUND`). */
  health?: PowertrainHealth;
}

export interface DrivenWheel {
  /** The driven wheels' turning (rad/s), and the road's torque against them (traction × radius). */
  spin: number;
  roadTorque: number;
}

export interface PowertrainEnvironment {
  /** Air through the radiator from road speed (m/s), air temperature (°C), rain 0–1, horizontal acceleration (g). */
  airSpeed: number;
  air: number;
  rain: number;
  g: number;
}

/** Just caught, it picks up to idle before it can stall (s). */
const SETTLE = 0.6;
/** The choke burns this much more fuel. */
const CHOKE_BURN = 1.25;
/** Lifting off from above `from` to below `to` above `rpm`, running rich, it backfires. */
const BACKFIRE = { from: 0.5, to: 0.1, rpm: 3000, misfire: 0.3 } as const;
/**
 * Engine wear: its base rate per second of running at 3000 rpm, multiplied without an air filter; with the oil below
 * `oilLow` it wears by the starvation over `starvedSeize` seconds at 3000 rpm to seizure (turning no slower than
 * `starvedFloor` of that rate, so idling dry is only a little kinder than revving); knocking above `knockAt` wear.
 */
const WEAR = {
  base: 0.0005 / 3600,
  noFilter: 3,
  oilLow: 0.25,
  starvedSeize: 120,
  starvedFloor: 0.6,
  knockAt: 0.7,
} as const;
/** A clogged filter (condition below this) runs rich: misfire added, power lost. */
const CLOGGED = { below: 0.3, misfire: 0.15, power: 0.92 } as const;
/**
 * Run with its oil below `oilLow`, the gearbox grinds itself to seizure in `seizeAfter` seconds of turning in gear
 * (about ten minutes' driving dry).
 */
const GEARBOX = { oilLow: 0.2, seizeAfter: 600 } as const;
/** In gear with the throttle past this and the driveline broken, it tells the player nothing reaches the wheels. */
const NO_DRIVE_THROTTLE = 0.05;
/**
 * Near empty it coughs: with the pickup sucking air in a bend, or with the tank under `nearlyDry` litres and the float
 * bowl below `bowl` of its fill.
 */
const COUGH = { nearlyDry: 1.2, bowl: 0.6 } as const;

/**
 * Scratch for the fast step's clutch solves, filled afresh each substep (vehicles step one at a time), so the hot loop
 * allocates nothing for them.
 */
const AUTO_INPUT: AutoClutchInput = {
  throttle: 0,
  rpm: 0,
  lockedRpm: 0,
  idle: 0,
  launch: 0,
  neutral: true,
};
const SOLVE: ClutchSolve = {
  grip: 0,
  engineSpin: 0,
  shaftSpin: 0,
  ratio: 0,
  engineNet: 0,
  engineInertia: 1,
  roadTorque: 0,
  wheelInertia: 1,
  efficiency: 1,
  seconds: 0,
};

export function newPowertrain<G extends string>(
  spec: PowertrainSpec<G>,
  fuel: number,
  air = 28,
): PowertrainState<G> {
  return {
    engineSpin: 0,
    phase: 'stopped',
    cranked: 0,
    runningFor: 0,
    runOn: 0,
    wear: 0,
    coolant: air,
    water: spec.cooling.litres,
    charge: spec.electrics.battery.ah * 0.9,
    tank: {
      load: {
        petrol: spec.engine.fuel === 'diesel' ? 0 : fuel,
        oil: 0,
        diesel: spec.engine.fuel === 'diesel' ? fuel : 0,
        water: 0,
      },
      bowl: spec.tank.bowl,
      capOpen: false,
    },
    gear: spec.gearbox.neutral,
    auto: { dip: 0, engaged: false, moving: 0, reason: undefined },
    autoReason: '',
    clutch: 0,
    work: 0,
    burn: 0,
    starved: false,
    fuelRuns: true,
    misfire: 0,
    stoppedFor: 0,
    charging: 0,
    volts: batteryVolts(
      spec.electrics.battery.ah,
      spec.electrics.battery.ah * 0.9,
      0,
    ),
    lastThrottle: 0,
    gearboxWear: 0,
    gearboxSeized: false,
    fuelMisfire: 0,
    slipWork: 0,
  };
}

/** The frame's own copy, for the steps to mutate. */
export function copyPowertrain<G extends string>(
  s: PowertrainState<G>,
): PowertrainState<G> {
  return {
    ...s,
    tank: { ...s.tank, load: { ...s.tank.load } },
    auto: { ...s.auto },
  };
}

/** The overall ratio engine to wheel in the current gear. */
export const overallRatio = <G extends string>(
  spec: PowertrainSpec<G>,
  s: PowertrainState<G>,
): number => spec.gearbox.ratios[s.gear] * spec.finalDrive;

/** One fast substep: returns the drive torque (N·m) at the driven wheels. Mutates `s`. */
export function stepPowertrainFast<G extends string>(
  spec: PowertrainSpec<G>,
  s: PowertrainState<G>,
  input: PowertrainInput,
  wheel: DrivenWheel,
  dt: number,
  events: string[],
): number {
  const { engine, electrics } = spec;
  const health = input.health ?? SOUND;
  const rpm = s.engineSpin * RPM;
  const ignition = input.key !== 'off';
  const seized = s.phase === 'seized';
  const starting = input.key === 'start' && s.phase !== 'running' && !seized;
  // With the battery out there are no volts at all: no starter, not even the solenoid's click, and no coil spark.
  const volts = health.battery
    ? batteryVolts(
        electrics.battery.ah,
        s.charge,
        starting ? electrics.starter.amps : 0,
      )
    : 0;
  const spark = ignition && health.spark && sparks(electrics, volts, rpm);
  const fuelled = !s.starved && s.fuelRuns;
  // Dead cylinders and a clogged filter misfire on top of the fuel's own misfire (kept in `misfire` for the effects).
  const clogged = health.airFilterFitted && health.airFilter < CLOGGED.below;
  s.misfire = Math.min(
    1,
    s.fuelMisfire +
      (1 - clamp(health.firing, 0, 1)) +
      (clogged ? CLOGGED.misfire : 0),
  );

  // Seized, it does not turn, and the starter cannot turn it: it only clunks against the locked engine (not the flat
  // battery's click).
  if (seized) {
    s.engineSpin = 0;
    if (input.key === 'start' && health.battery)
      pushOnce(events, 'seized-crank');
  }
  // The starter cranks it off the battery while the key is held at start; a weak battery only clicks the solenoid.
  if (starting) {
    if (!health.battery) {
      s.phase = 'stopped';
    } else if (volts < electrics.starter.minVolts) {
      pushOnce(events, 'click');
      s.phase = 'stopped';
    } else {
      s.phase = 'cranking';
      pushOnce(events, 'cranking');
      const crank = crankingSpeed(electrics.starter, volts);
      s.engineSpin += (crank - s.engineSpin) * Math.min(1, dt * 12);
      s.cranked += dt;
      s.charge = stepCharge(
        electrics.battery.ah,
        s.charge,
        -electrics.starter.amps,
        dt,
      );
      if (
        fuelled &&
        spark &&
        health.firing > 0 &&
        rpm > 120 &&
        s.cranked > crankingNeeded(engine, s.coolant, input.choke, s.wear)
      ) {
        s.phase = 'running';
        s.runningFor = 0;
        pushOnce(events, 'caught');
      }
    }
  } else if (s.phase === 'cranking') {
    s.phase = 'stopped';
  }
  if (input.key !== 'start') s.cranked = 0;

  // Switched off, out of fuel or spark, it stops; hot, a carburettor engine runs on a moment first (while it has fuel).
  // A diesel has no spark to cut: it is stopped by its stop knob (an add-on arriving with the jeep), so key-off leaves it
  // running by design.
  if (s.phase === 'running') {
    if (!ignition && engine.fuel !== 'diesel') {
      if (s.runOn > 0 && !fuelled) {
        s.runOn = 0;
        s.phase = 'stopped';
        pushOnce(events, 'out-of-fuel');
      } else if (s.runOn > 0) {
        s.runOn -= dt;
        if (s.runOn <= 0) {
          s.runOn = 0;
          s.phase = 'stopped';
          pushOnce(events, 'switched-off');
        }
      } else if (s.coolant > spec.runOn.above) {
        s.runOn = spec.runOn.seconds;
        pushOnce(events, 'run-on');
      } else {
        s.phase = 'stopped';
        pushOnce(events, 'switched-off');
      }
    } else if (!fuelled) {
      s.phase = 'stopped';
      pushOnce(events, 'out-of-fuel');
    } else if (ignition && !spark) {
      s.phase = 'stopped';
      pushOnce(events, 'no-spark');
    }
  }
  if (ignition) s.runOn = 0;

  const running = s.phase === 'running';
  const cranking = s.phase === 'cranking';
  const pedal = input.driver && s.runOn <= 0 ? input.throttle : 0;
  const opening = running
    ? catchOpening(
        engine,
        throttleOpening(engine, pedal, input.choke),
        s.runningFor,
      )
    : throttleOpening(engine, pedal, input.choke);
  // Running out, it sputters: unfed (a dry tank, or the pickup uncovered in a bend) its torque fades as the float bowl
  // empties. Fed, the slow step keeps the bowl full, so this is 1.
  const dry = litresOf(s.tank.load) <= 1e-9;
  const sputter =
    spec.tank.bowl > 0
      ? clamp(s.tank.bowl / spec.tank.bowl, 0, 1)
      : dry
        ? 0
        : 1;
  // Dead cylinders make nothing; a clogged filter chokes the rest a little.
  const made = running
    ? engineTorque(engine, rpm, opening, s.wear) *
      (1 - 0.5 * s.misfire) *
      sputter *
      clamp(health.firing, 0, 1) *
      (clogged ? CLOGGED.power : 1)
    : 0;
  const friction =
    cranking || s.engineSpin <= 0 ? 0 : engineFriction(engine, rpm, opening);

  // The clutch: the player's with Shift held, else the automatic one (only with a driver: alone, the foot is off it).
  // With the driveline broken the gearbox turns nothing: the engine runs free in gear, as in neutral. A seized gearbox's
  // shaft is held still: in gear, the clutch holds the engine against it.
  const inGear = overallRatio(spec, s) !== 0;
  const ratio = health.driveline ? overallRatio(spec, s) : 0;
  const shaftSpin = s.gearboxSeized ? 0 : wheel.spin;
  if (
    !health.driveline &&
    inGear &&
    input.driver &&
    input.throttle > NO_DRIVE_THROTTLE
  )
    pushOnce(events, 'no-drive');
  let pedalDown = 0;
  if (!health.clutchCable) {
    // The cable is the only link: whatever the foot (or the automatic clutch) does, the clutch stays in.
    s.autoReason = '';
  } else if (!input.driver || input.manualClutch) {
    if (input.driver) pedalDown = input.clutch;
    // Not the automatic clutch's doing: its next action is notified afresh.
    s.autoReason = '';
  } else {
    AUTO_INPUT.throttle = input.throttle;
    AUTO_INPUT.rpm = rpm;
    AUTO_INPUT.lockedRpm = shaftSpin * ratio * RPM;
    AUTO_INPUT.idle = engine.idle;
    AUTO_INPUT.launch = engine.launch;
    AUTO_INPUT.neutral = ratio === 0;
    pedalDown = stepAutoClutch(s.auto, AUTO_INPUT, dt);
    // Each new reason once ('stopping' comes only when it was moving: not after a change at a standstill).
    const reason = s.auto.reason ?? '';
    if (reason !== s.autoReason && reason !== '')
      pushOnce(events, `auto-clutch:${reason}`);
    s.autoReason = reason;
  }
  s.clutch = pedalDown;
  // A worn plate grips less, down to 40 % of new; one that is missing grips nothing.
  const plateShare = clamp(health.clutchPlate, 0, 1);
  const plateGrip =
    plateShare <= 0 ? 0 : spec.clutch.grip * (0.4 + 0.6 * plateShare);
  const grip = ratio !== 0 ? clutchGrip(plateGrip, pedalDown) : 0;
  SOLVE.grip = grip;
  SOLVE.engineSpin = s.engineSpin;
  SOLVE.shaftSpin = shaftSpin;
  SOLVE.ratio = ratio;
  SOLVE.engineNet = cranking ? 0 : made - friction;
  SOLVE.engineInertia = engine.inertia;
  SOLVE.roadTorque = wheel.roadTorque;
  SOLVE.wheelInertia = spec.wheelInertia;
  SOLVE.efficiency = spec.efficiency;
  SOLVE.seconds = dt;
  // Seized, the engine is a fixed shaft: the clutch holds the wheels against it up to its grip. A seized gearbox is a
  // fixed shaft on the other side: the clutch holds the engine against it (the torque that would stop the engine this
  // substep, held to the grip), and nothing reaches the wheels (the vehicle locks them).
  let coupled: number;
  if (s.gearboxSeized) {
    coupled =
      seized || cranking || grip <= 0 || dt <= 0
        ? 0
        : clamp(
            (s.engineSpin / dt) * engine.inertia + (made - friction),
            -grip,
            grip,
          );
  } else {
    coupled = seized ? clutchTorqueAgainstFixed(SOLVE) : clutchTorque(SOLVE);
  }
  s.slipWork += Math.abs(coupled * (s.engineSpin - shaftSpin * ratio)) * dt;

  if (!cranking && !seized) {
    s.engineSpin = Math.max(
      0,
      s.engineSpin + ((made - friction - coupled) / engine.inertia) * dt,
    );
  }
  // Bump-started: turned fast enough by the wheels through the clutch, key on, it catches.
  const turnedOver = s.engineSpin * RPM;
  if (
    s.phase === 'stopped' &&
    ignition &&
    fuelled &&
    health.spark &&
    health.firing > 0 &&
    sparks(electrics, volts, turnedOver) &&
    turnedOver > spec.bumpStart &&
    (s.coolant >= engine.catchAfter.coldBelow || input.choke)
  ) {
    s.phase = 'running';
    s.runningFor = 0;
    pushOnce(events, 'caught');
  }
  if (s.phase === 'running') wearEngine(s, health, rpm, dt, events);
  if (s.phase === 'running') s.runningFor += dt;
  else s.runningFor = 0;
  if (s.phase === 'running' && s.runningFor > SETTLE && rpm < engine.stall) {
    s.phase = 'stopped';
    // Dying unfed (the fade above: a dry tank, or the pickup uncovered) is running out, not a stall.
    pushOnce(events, dry || sputter < 0.9 ? 'out-of-fuel' : 'stalled');
  }
  if (s.phase === 'stopped') {
    // Off, it runs down against its friction and pumping: half as much again on top of the step above (1.5 ×).
    s.engineSpin = Math.max(
      0,
      s.engineSpin -
        (engineFriction(engine, rpm, opening) / engine.inertia) * dt * 0.5,
    );
  }
  // A sharp lift-off at high revs with a rich mixture pops unburnt fuel in the exhaust.
  const pedalNow = input.driver ? input.throttle : 0;
  if (
    s.phase === 'running' &&
    rpm > BACKFIRE.rpm &&
    s.lastThrottle > BACKFIRE.from &&
    pedalNow < BACKFIRE.to &&
    (input.choke || s.misfire > BACKFIRE.misfire)
  )
    pushOnce(events, 'backfire');
  s.lastThrottle = pedalNow;
  if (s.phase === 'running' || s.phase === 'cranking') s.stoppedFor = 0;
  else s.stoppedFor += dt;
  s.work += running ? Math.max(0, made * s.engineSpin) * dt : 0;
  return s.gearboxSeized ? 0 : coupled * ratio * spec.efficiency;
}

/**
 * The engine's wear over one substep of running at `rpm`: slowly with use (faster without an air filter), and fast
 * with its oil low, starved bearings knocking past `WEAR.knockAt` until it seizes. Mutates `s`; allocates nothing.
 */
function wearEngine<G extends string>(
  s: PowertrainState<G>,
  health: PowertrainHealth,
  rpm: number,
  dt: number,
  events: string[],
): void {
  const turns = rpm / 3000;
  const starved = clamp((WEAR.oilLow - health.oil) / WEAR.oilLow, 0, 1);
  // Starved bearings wear by the load and heat, not only the turns: even at idle they grind at 60 % of the 3000 rpm rate.
  s.wear = Math.min(
    1,
    s.wear +
      dt *
        (turns * WEAR.base * (health.airFilterFitted ? 1 : WEAR.noFilter) +
          (Math.max(turns, WEAR.starvedFloor) * starved) / WEAR.starvedSeize),
  );
  if (starved > 0 && s.wear > WEAR.knockAt) pushOnce(events, 'knocking');
  if (s.wear >= 1) {
    s.phase = 'seized';
    s.engineSpin = 0;
    pushOnce(events, 'seized');
  }
}

/** One slow step of `seconds`: fuel line and burn, battery, cooling. Mutates `s`. */
export function stepPowertrainSlow<G extends string>(
  spec: PowertrainSpec<G>,
  s: PowertrainState<G>,
  input: PowertrainInput,
  env: PowertrainEnvironment,
  seconds: number,
  events: string[],
): void {
  const health = input.health ?? SOUND;
  const running = s.phase === 'running';
  const watts = seconds > 0 ? s.work / seconds : 0;
  s.work = 0;
  const burn =
    fuelBurn(spec.engine, watts, running) * (input.choke ? CHOKE_BURN : 1);
  s.burn = burn;
  const uncovered = pickupUncovered(s.tank.load, env.g);
  // With the line or the carburettor gone nothing refills the float bowl, as with the pickup uncovered.
  const line = stepFuelLine(
    spec.tank,
    s.tank,
    input.tap,
    burn * seconds,
    seconds,
    uncovered || health.fuelFeed === false,
  );
  s.tank = weatherTank(line.tank, env.rain, seconds);
  s.starved = line.starved;
  const quality = fuelQuality(spec.engine.fuel, s.tank.load);
  // A dry tank runs on what is left in the float bowl (until `starved`); bad fuel refills the bowl, so it does not.
  const dry = litresOf(s.tank.load) <= 1e-9;
  s.fuelRuns = quality.runs || (dry && s.tank.bowl > 0);
  s.fuelMisfire = quality.misfire;
  // Near empty it coughs (its torque already fading with the bowl in the fast step) before it runs out.
  if (
    running &&
    !s.starved &&
    (uncovered ||
      (litresOf(s.tank.load) < COUGH.nearlyDry &&
        s.tank.bowl < COUGH.bowl * spec.tank.bowl))
  )
    pushOnce(events, 'coughing');

  const rpm = s.engineSpin * RPM;
  const ignitionAmps =
    input.key !== 'off' && spec.electrics.ignition.kind === 'coil'
      ? spec.electrics.ignition.amps
      : 0;
  // The fan belt drives the dynamo; with the battery out it has nothing to charge, and nothing draws on a battery
  // that is not there.
  const charging =
    running && health.fanBelt && health.battery
      ? chargingAmps(spec.electrics, rpm)
      : 0;
  const drawn = ignitionAmps + loadAmps(spec.electrics, input.loads);
  if (health.battery)
    s.charge = stepCharge(
      spec.electrics.battery.ah,
      s.charge,
      charging - drawn,
      seconds,
    );
  s.charging = charging;
  s.volts = health.battery
    ? systemVolts(
        spec.electrics.battery.ah,
        s.charge,
        drawn,
        charging,
        spec.electrics.charger,
      )
    : 0;

  const cooled = stepCooling(
    spec.cooling,
    s.coolant,
    s.water,
    {
      burnLps: burn,
      airSpeed: env.airSpeed,
      running,
      air: env.air,
      leak: health.radiatorLeak,
      pump: health.fanBelt,
      capOff: !health.radiatorCap,
    },
    seconds,
  );
  // Said once, as it crosses the point it boils at (100 °C with the cap off, not the rated point).
  if (
    cooled.boiling &&
    s.coolant <= boilingPoint(spec.cooling, !health.radiatorCap)
  )
    pushOnce(events, 'boiling');
  s.coolant = cooled.coolant;
  s.water = cooled.water;
  if (running && s.coolant > spec.cooling.seizes) {
    s.phase = 'seized';
    s.engineSpin = 0;
    pushOnce(events, 'seized');
  }

  // Run low on its oil, a gearbox turning in gear grinds itself up, whining, until it seizes.
  if (
    running &&
    !s.gearboxSeized &&
    health.gearboxOil < GEARBOX.oilLow &&
    s.engineSpin > 0 &&
    overallRatio(spec, s) !== 0
  ) {
    // Only the gears turning under load grind: with the clutch down (held at the lights) the gearbox turns nothing.
    const worn = s.gearboxWear;
    s.gearboxWear = Math.min(
      1,
      worn + (seconds * (1 - clamp(s.clutch, 0, 1))) / GEARBOX.seizeAfter,
    );
    if (s.gearboxWear > worn) pushOnce(events, 'gearbox-whine');
    if (s.gearboxWear >= 1) {
      s.gearboxSeized = true;
      pushOnce(events, 'gearbox-seized');
    }
  }
}
