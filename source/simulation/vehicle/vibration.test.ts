import { describe, expect, it } from 'vitest';
import {
  advanceShakePhase,
  engineShake,
  type MountSpec,
  type VibrationInput,
} from './vibration.js';

const MOUNTS: MountSpec = {
  stiffness: 3000,
  transmit: 0.02,
  cylinders: 4,
  strokes: 4,
};
const idling: VibrationInput = {
  phase: 'running',
  rpm: 750,
  runningFor: 10,
  stoppedFor: 0,
  netTorque: 0,
  roughness: 0.2,
  misfire: 0,
};
const TAU = 2 * Math.PI;
/** The largest rock (rad) over two engine cycles of the shake's phase, sampled finely. */
const peak = (input: VibrationInput) => {
  let most = 0;
  for (let phase = 0; phase < TAU * MOUNTS.cylinders * 2; phase += 0.005)
    most = Math.max(most, Math.abs(engineShake(MOUNTS, input, phase).rock));
  return most;
};
/** The largest wave (rad) within each firing of one engine cycle. */
const firingPeaks = (input: VibrationInput) => {
  const peaks: number[] = [];
  for (let firing = 0; firing < MOUNTS.cylinders; firing += 1) {
    let most = 0;
    for (let phase = TAU * firing; phase < TAU * (firing + 1); phase += 0.005)
      most = Math.max(most, Math.abs(engineShake(MOUNTS, input, phase).rock));
    peaks.push(most);
  }
  return peaks;
};

describe('engine vibration', () => {
  it('shakes at the firing rate', () => {
    expect(engineShake(MOUNTS, idling, 0).hz).toBeCloseTo(25, 0);
    expect(engineShake(MOUNTS, { ...idling, rpm: 3000 }, 0).hz).toBeCloseTo(
      100,
      0,
    );
  });

  it('is still when stopped long enough', () => {
    const still = {
      ...idling,
      phase: 'stopped' as const,
      rpm: 0,
      stoppedFor: 5,
    };
    expect(peak(still)).toBe(0);
    expect(engineShake(MOUNTS, still, 1).hz).toBe(0);
  });

  it('shakes rougher when cold or misfiring', () => {
    expect(peak({ ...idling, roughness: 1 })).toBeGreaterThan(
      peak(idling) * 1.5,
    );
  });

  it('thumps once a cycle misfiring, evenly otherwise', () => {
    const even = firingPeaks(idling);
    expect(Math.max(...even) / Math.min(...even)).toBeLessThan(1.05);
    const lumpy = firingPeaks({ ...idling, misfire: 0.6 });
    expect(Math.max(...lumpy) / Math.min(...lumpy)).toBeGreaterThan(1.5);
  });

  it('shudders as it catches, and judders as it stops', () => {
    expect(peak({ ...idling, runningFor: 0.1 })).toBeGreaterThan(
      peak(idling) * 2,
    );
    const stopping = {
      ...idling,
      phase: 'stopped' as const,
      rpm: 200,
      stoppedFor: 0.1,
    };
    expect(peak(stopping)).toBeGreaterThan(peak(idling));
  });

  it('eases into its judder from the idle shake it follows, with no step', () => {
    const idle = engineShake(MOUNTS, idling, 1).amplitude;
    const justOff = engineShake(
      MOUNTS,
      { ...idling, phase: 'stopped', stoppedFor: 0 },
      1,
    ).amplitude;
    expect(Math.abs(justOff - idle)).toBeLessThan(idle * 0.05);
    let last = justOff;
    for (let t = 1 / 240; t < 0.5; t += 1 / 240) {
      const now = engineShake(
        MOUNTS,
        {
          ...idling,
          phase: 'stopped',
          rpm: 750 * (1 - t / 0.5),
          stoppedFor: t,
        },
        1,
      ).amplitude;
      expect(Math.abs(now - last)).toBeLessThan(0.0005);
      last = now;
    }
  });

  it('stays continuous frame by frame as the revs climb and the hz changes', () => {
    let phase = 0;
    let rock = engineShake(MOUNTS, idling, phase).rock;
    const dt = 1 / 2400;
    for (let t = 0; t < 2; t += dt) {
      const input = { ...idling, rpm: 750 + 2250 * Math.min(1, t) };
      const shake = engineShake(MOUNTS, input, phase);
      phase = advanceShakePhase(phase, shake.hz, dt);
      const next = engineShake(MOUNTS, input, phase).rock;
      // No more than one substep's turn of its own wave (plus a hair for the amplitude easing with the revs).
      expect(Math.abs(next - rock)).toBeLessThan(
        shake.amplitude * TAU * shake.hz * dt * 1.1 + 1e-6,
      );
      rock = next;
    }
  });

  it('advances its phase by 2π·hz·s, wrapped over whole engine cycles', () => {
    expect(advanceShakePhase(0, 25, 0.01)).toBeCloseTo(TAU * 0.25, 9);
    expect(advanceShakePhase(1, 0, 5)).toBe(1);
    // Wrapped, the phase stays small, and every sub-harmonic of up to eight cylinders keeps its place.
    const long = advanceShakePhase(0, 100, 1000);
    expect(long).toBeGreaterThanOrEqual(0);
    expect(long).toBeLessThan(TAU * 840);
    for (const cylinders of [1, 2, 3, 4, 6, 8])
      expect(Math.sin(long / cylinders)).toBeCloseTo(
        Math.sin((TAU * 100 * 1000) / cylinders),
        6,
      );
  });

  it('chugs while cranking, every other compression hardest', () => {
    const cranking = {
      ...idling,
      phase: 'cranking' as const,
      rpm: 240,
      runningFor: 0,
    };
    expect(peak(cranking)).toBeGreaterThan(0.004);
    expect(engineShake(MOUNTS, cranking, 0).hz).toBeCloseTo(8, 0);
    expect(engineShake(MOUNTS, cranking, Math.PI).amplitude).toBeGreaterThan(
      engineShake(MOUNTS, cranking, 3 * Math.PI).amplitude * 1.5,
    );
    expect(engineShake(MOUNTS, cranking, 5 * Math.PI).amplitude).toBeCloseTo(
      engineShake(MOUNTS, cranking, Math.PI).amplitude,
      9,
    );
  });

  it('leans on its mounts against its torque, and the body follows a little', () => {
    const pulling = engineShake(MOUNTS, { ...idling, netTorque: 90 }, 0);
    expect(pulling.rock).toBeGreaterThan(0.025);
    expect(Math.abs(engineShake(MOUNTS, idling, 1.5).body)).toBeLessThan(0.001);
  });
});
