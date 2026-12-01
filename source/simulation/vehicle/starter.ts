import { RPM } from './units.js';

/** An electric starter: its cranking speed on a good battery (rpm), its draw (A), and the solenoid's least voltage. */
export interface ElectricStarter {
  crankRpm: number;
  amps: number;
  minVolts: number;
}

/** The speed (rad/s) it cranks the engine at on `volts` (already sagged under its own draw). */
export function crankingSpeed(starter: ElectricStarter, volts: number): number {
  return Math.max(0, (starter.crankRpm * (volts - 9.4)) / 2.6 / RPM);
}
