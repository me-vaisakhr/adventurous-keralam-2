import { DEVICES, houseVoltage, runAt } from '../../electricity.js';
import { supplyOnAt } from '../../power.js';
import type { Feeder, Lamp, PowerNetwork } from './network.js';
import { LAMP_HOURS, LINE_OHMS, SERVICE_REACH } from './rules.js';

/**
 * Who has power when: pure functions of game time and each feeder's seed, so every client and the server agree.
 * A feeder's cut darkens everything on it (its transformers' lamps and wired buildings); the other feeders stay lit.
 */

const SECONDS_PER_HOUR = 3600;

/** The game clock's hour (0–24) at a game time. */
export const hourOf = (gameSeconds: number) =>
  (((gameSeconds / SECONDS_PER_HOUR) % 24) + 24) % 24;

/** Whether a feeder is live: its own outage schedule (power.ts, by its seed). */
export const feederOnAt = (feeder: Feeder, gameSeconds: number) =>
  supplyOnAt(gameSeconds, feeder.seed);

export const feederNamed = (power: PowerNetwork, id: string | undefined) =>
  id === undefined ? undefined : power.feeders.find((f) => f.id === id);

/** The feeder of the LT pole nearest a point within a service drop's reach, if any. */
export function feederAt(
  power: PowerNetwork,
  x: number,
  z: number,
): Feeder | undefined {
  let best: string | undefined;
  let gap = SERVICE_REACH;
  for (const pole of power.poles) {
    const d = Math.hypot(pole.x - x, pole.z - z);
    if (d > gap) continue;
    const line = power.lines.find((l) => l.id === pole.line);
    if (line?.kind !== 'lt') continue;
    gap = d;
    best = line.feeder;
  }
  return feederNamed(power, best);
}

/** The feeder supplying a wired plot through its service drop, if it has one. */
export function plotFeeder(
  power: PowerNetwork,
  plot: string,
): Feeder | undefined {
  const drop = power.drops.find((d) => d.plot === plot);
  const pole = drop ? power.poles[drop.pole] : undefined;
  return feederNamed(
    power,
    power.lines.find((l) => l.id === pole?.line)?.feeder,
  );
}

/** Whether a wired plot has power at a game time (unwired or unfed: never). */
export function plotLiveAt(
  power: PowerNetwork,
  plot: string,
  gameSeconds: number,
): boolean {
  const feeder = plotFeeder(power, plot);
  return feeder !== undefined && feederOnAt(feeder, gameSeconds);
}

/** The voltage at a point this much LT conductor from its transformer, at an hour, drawing `ownAmps` (V). */
export function lineVoltage(
  fromSource: number,
  hour: number,
  ownAmps = 0,
): number {
  return houseVoltage(hour, ownAmps, {
    peakAmps: 110,
    ohms: LINE_OHMS.base + LINE_OHMS.perMetre * Math.max(0, fromSource),
  });
}

/** Whether the clock says street lamps are switched on (dusk to dawn, by the game clock). */
export const lampHours = (hour: number) =>
  hour >= LAMP_HOURS.on || hour < LAMP_HOURS.off;

export interface LampState {
  lit: boolean;
  /** A tube on too low a voltage flickers at its ends and gives no light. */
  flickering: boolean;
  volts: number;
  lumens: number;
}

/** A street lamp at a game time: switched on at dusk, live only while its feeder is; a tube flickers under 185 V. */
export function lampAt(
  power: PowerNetwork,
  lamp: Lamp,
  gameSeconds: number,
): LampState {
  const hour = hourOf(gameSeconds);
  const feeder = feederNamed(power, lamp.feeder);
  const off = { lit: false, flickering: false, volts: 0, lumens: 0 };
  if (!lampHours(hour) || !feeder || !feederOnAt(feeder, gameSeconds))
    return off;
  const volts = lineVoltage(lamp.fromSource, hour);
  const run = runAt(
    lamp.fitting === 'tube' ? DEVICES.tube : DEVICES.bulb40,
    volts,
  );
  return {
    lit: run.lumens > 0,
    flickering: run.flickering,
    volts,
    lumens: run.lumens,
  };
}
