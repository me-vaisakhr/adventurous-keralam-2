import { MAINS } from '../../electricity.js';
import { spinToward, stepWell, type WellWater } from '../../pumping.js';
import type { Feeder, PowerNetwork } from '../power/network.js';
import {
  feederNamed,
  feederOnAt,
  hourOf,
  lineVoltage,
} from '../power/supply.js';
import type { PumpKind } from './config.js';
import type { PlacedPump } from './compile.js';
import {
  DIESEL_SET,
  FIELD_FULL,
  PUMP_INLET,
  PUMP_MAX_SUCTION,
  PUMP_MOTOR,
  PUMP_HOURS,
  PUMP_REACH,
  PUMP_SPECS,
  SEEP_PER_DAY,
  type PumpSpec,
} from './rules.js';

/**
 * The pump sets at work: pure functions of their state, the game clock and the grid, so the server owns them and
 * every client draws the same. Speeds are shares of full speed; flows L/s; times game seconds.
 */

const SECONDS_PER_DAY = 86_400;

/**
 * Flow (L/s) at a share of full speed against a head (m): a centrifugal pump's curve (flow² + k·head constant)
 * through its rated point, scaled by the affinity laws. pumping.ts `pumpFlow` with the set's own curve.
 */
export function pumpSetFlow(spec: PumpSpec, speed: number, head: number) {
  const n = Math.max(0, Math.min(1, speed));
  const shutoff = spec.shutoffHead * n * n;
  if (n <= 0 || head >= shutoff) return 0;
  const full =
    spec.ratedFlow / Math.sqrt(1 - spec.ratedHead / spec.shutoffHead);
  return full * n * Math.sqrt(1 - Math.max(0, head) / shutoff);
}

/** Where an electric set takes its supply: the nearest fed LT pole in reach, and the conductor back to its transformer. */
export interface PumpSupply {
  feeder: Feeder;
  pole: number;
  /** Conductor length from the transformer to the motor (m): the pole's, plus the drop to the pump house. */
  fromSource: number;
}

export function pumpSupply(
  power: PowerNetwork,
  pump: Pick<PlacedPump, 'x' | 'z'>,
): PumpSupply | undefined {
  let best: PumpSupply | undefined;
  let gap = PUMP_REACH;
  power.poles.forEach((pole, i) => {
    const d = Math.hypot(pole.x - pump.x, pole.z - pump.z);
    if (d > gap) return;
    const line = power.lines.find((l) => l.id === pole.line);
    const feeder =
      line?.kind === 'lt' ? feederNamed(power, line.feeder) : undefined;
    if (!feeder) return;
    gap = d;
    best = { feeder, pole: i, fromSource: pole.fromSource + d };
  });
  return best;
}

/**
 * An electric set's states: off; running; tripped (its starter's no-volt release dropped out on a power cut, and it
 * stays off until someone presses start again); stalled (the motor hums and will not turn on too low a voltage).
 */
export type PumpMode = 'off' | 'running' | 'tripped' | 'stalled';
export type PumpCommand = 'start' | 'stop';

export interface ElectricPumpState {
  mode: PumpMode;
  /** The impeller's speed, a share of full: it runs up in a fraction of a second and down in a second or two. */
  speed: number;
  /** Whether the pump holds its prime (its foot valve does, until it runs dry). */
  primed: boolean;
  /** The well's water, for a set on a well. */
  well?: WellWater;
}

/** What the grid gives the motor now: whether its feeder is live, and the voltage when starting and when running (V). */
export interface MotorSupply {
  live: boolean;
  startVolts: number;
  runVolts: number;
}

/** A set on a well starts primed, the well's water at its rest level (the set's dry-season lift less its inlet). */
export function newElectricPump(pump: PlacedPump): ElectricPumpState {
  const state: ElectricPumpState = { mode: 'off', speed: 0, primed: true };
  if (pump.source.kind !== 'well') return state;
  const depth = Math.max(0, pump.ground - pump.water);
  // A 1.8 m shaft (2.5 m²), as the reference well.
  return { ...state, well: { depth, rest: depth, area: 2.5 } };
}

/** The supply at the motor at a game time: its feeder's schedule and the line's sag at that hour (power/supply.ts). */
export function motorSupply(
  supply: PumpSupply | undefined,
  gameSeconds: number,
): MotorSupply {
  if (!supply || !feederOnAt(supply.feeder, gameSeconds))
    return { live: false, startVolts: 0, runVolts: 0 };
  const hour = hourOf(gameSeconds);
  return {
    live: true,
    startVolts: lineVoltage(supply.fromSource, hour, PUMP_MOTOR.startAmps),
    runVolts: lineVoltage(supply.fromSource, hour, PUMP_MOTOR.runAmps),
  };
}

const enough = (volts: number) => volts / MAINS.volts >= PUMP_MOTOR.stallBelow;

/** The starter and motor's next mode on a command and the supply (DOL starter with a no-volt release). */
export function nextMode(
  mode: PumpMode,
  supply: MotorSupply,
  command?: PumpCommand,
): PumpMode {
  if (command === 'stop') return 'off';
  if (command === 'start' && mode !== 'running' && mode !== 'stalled')
    // No supply: the button moves and nothing latches.
    return supply.live
      ? enough(supply.startVolts)
        ? 'running'
        : 'stalled'
      : mode;
  if (mode === 'running' || mode === 'stalled') {
    if (!supply.live) return 'tripped';
    if (mode === 'running' && !enough(supply.runVolts)) return 'stalled';
    // A stalled motor draws its starting current; on a voltage that can start it, it pulls up to speed.
    if (mode === 'stalled' && enough(supply.startVolts)) return 'running';
  }
  return mode;
}

export interface PumpStep<S> {
  state: S;
  /** Water delivered (L/s) at the end of the step. */
  flow: number;
  /** A stalled motor hums. */
  humming: boolean;
}

/** One step of an electric set: its mode, the impeller's spin, the well drawn down (losing prime past the suction limit). */
export function stepElectricPump(
  pump: PlacedPump,
  state: ElectricPumpState,
  supply: MotorSupply,
  seconds: number,
  command?: PumpCommand,
): PumpStep<ElectricPumpState> {
  const mode = nextMode(state.mode, supply, command);
  const speed = spinToward(
    state.speed,
    mode === 'running' ? 1 : 0,
    'pump',
    seconds,
  );
  // A well drawn down lifts from deeper: its water's depth now, plus the inlet over the ground.
  const lift = state.well ? state.well.depth + PUMP_INLET : pump.lift;
  const primed = state.primed && !(speed > 0 && lift > PUMP_MAX_SUCTION);
  const head = pump.head - pump.lift + Math.max(0, lift);
  const flow = primed ? pumpSetFlow(PUMP_SPECS.electric, speed, head) : 0;
  const next: ElectricPumpState = { mode, speed, primed };
  if (state.well) next.well = stepWell(state.well, flow * seconds, seconds);
  return { state: next, flow, humming: mode === 'stalled' };
}

/** Priming: water poured in through the plug until it brims (the record's bucket); only a stopped pump. */
export function primeElectricPump(state: ElectricPumpState): ElectricPumpState {
  return state.speed > 0 ? state : { ...state, primed: true };
}

/** The diesel set: its engine running or not, the impeller's spin, its prime and the diesel in its tank (L). */
export interface DieselPumpState {
  running: boolean;
  speed: number;
  primed: boolean;
  fuel: number;
}

export type DieselCommand = PumpCommand | { refuel: number };

export const newDieselPump = (): DieselPumpState => ({
  running: false,
  speed: 0,
  primed: true,
  fuel: DIESEL_SET.tank,
});

/** One step of the diesel set: cranked to start (with diesel in it), it burns its tank down and stops when dry. */
export function stepDieselPump(
  pump: PlacedPump,
  state: DieselPumpState,
  seconds: number,
  command?: DieselCommand,
): PumpStep<DieselPumpState> {
  let { running, fuel, primed } = state;
  if (command === 'stop') running = false;
  else if (command === 'start') running = fuel > 0;
  else if (command !== undefined)
    fuel = Math.min(DIESEL_SET.tank, fuel + Math.max(0, command.refuel));
  if (running) fuel = Math.max(0, fuel - (DIESEL_SET.burn * seconds) / 3600);
  if (fuel <= 0) running = false;
  const speed = spinToward(state.speed, running ? 1 : 0, 'pump', seconds);
  primed = primed && !(speed > 0 && pump.lift > PUMP_MAX_SUCTION);
  const flow = primed ? pumpSetFlow(PUMP_SPECS.diesel, speed, pump.head) : 0;
  return { state: { running, speed, primed, fuel }, flow, humming: false };
}

/**
 * A field's standing water (m) after a step: what the pumps put in spread over its area, seeping away over a game
 * day, never deeper than its bunds hold (the rest spills over the far bund). Feeds paddy growth later.
 */
export function stepFieldWater(
  depth: number,
  inflow: number,
  area: number,
  seconds: number,
): number {
  const dt = Math.max(0, seconds);
  const added = area > 0 ? (Math.max(0, inflow) * dt) / 1000 / area : 0;
  const seeped = (SEEP_PER_DAY * dt) / SECONDS_PER_DAY;
  return Math.min(FIELD_FULL, Math.max(0, depth + added - seeped));
}

/**
 * What a bot farmer does to a set between two game times: start it when its morning hour comes round, stop it when
 * its stop hour does; nothing in the monsoon. Only the edges, so a player who stops it is not overruled.
 */
export function botPumpCommand(
  kind: PumpKind,
  fromSeconds: number,
  toSeconds: number,
  monsoon: boolean,
): PumpCommand | undefined {
  if (monsoon || toSeconds <= fromSeconds) return undefined;
  const crossed = (hour: number) => {
    const at = hour * 3600;
    const day = Math.floor((toSeconds - at) / SECONDS_PER_DAY);
    const edge = day * SECONDS_PER_DAY + at;
    return edge > fromSeconds && edge <= toSeconds;
  };
  const hours = PUMP_HOURS[kind];
  if (crossed(hours.stop)) return 'stop';
  if (crossed(hours.start)) return 'start';
  return undefined;
}
