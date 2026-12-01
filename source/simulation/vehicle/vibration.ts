import { clamp } from './units.js';

/**
 * An engine shaking on its rubber mounts, worked out each frame from what it is doing and the shake's phase: the only
 * thing kept, a running angle the caller advances by 2π·hz·dt with `advanceShakePhase`, so the wave stays continuous
 * as the revs, and with them its frequency, change. It shakes at its firing rate (a four-stroke fires each cylinder
 * every other turn), more the rougher it runs (cold, on choke, misfiring, worn, worn mounts), most at idle; a
 * misfiring cylinder makes it lumpy, a thump once an engine cycle; the starter chugs it unevenly; catching, it
 * shudders; stopping, its last turns judder, eased in from the idle shake it follows; under load it leans on its mounts
 * against its own torque. The body feels a small share of it. Amplitudes in radians of engine roll; order-of-magnitude,
 * unverified.
 *
 * The firing shake runs at 25–100 Hz, which aliases at 60 frames a second: the client should draw it at a lower
 * stand-in frequency, with the amplitude and hz given here, rather than sample `rock` once a frame.
 */
export interface MountSpec {
  /** The mounts' stiffness against the engine's roll (N·m/rad), and the body's shake per radian of engine rock (m). */
  stiffness: number;
  transmit: number;
  cylinders: number;
  strokes: 2 | 4;
}

export interface VibrationInput {
  phase: 'stopped' | 'cranking' | 'running' | 'seized';
  rpm: number;
  /** Since it caught, and since it stopped (s). */
  runningFor: number;
  stoppedFor: number;
  /** The torque it is making net of friction (N·m): it leans on its mounts against it. */
  netTorque: number;
  /** How rough it runs, 0 smooth – 1 very rough (cold, choke, misfire, wear, mounts): the shake's overall size. */
  roughness: number;
  /** How badly a cylinder misfires, 0–1: the shake's lumpiness, once an engine cycle. */
  misfire: number;
}

export interface Shake {
  /** The engine's roll on its mounts now (rad), and the body's vertical shake now (m). */
  rock: number;
  body: number;
  /** The shake's frequency (Hz) and its amplitude now (rad). */
  hz: number;
  amplitude: number;
}

const SHAKE = {
  /** Idle shake (rad) at roughness 0, and how much roughness adds. */
  idle: 0.003,
  rough: 2,
  /** The catch's shudder (rad) over its time (s); the stop's judder (rad) over its time (s) and its frequency (Hz). */
  catch: 0.02,
  catchFor: 0.6,
  judder: 0.012,
  judderFor: 0.5,
  judderHz: 6,
  /** How long (s) the judder takes to grow out of the idle shake it follows. */
  judderEase: 0.1,
  /** The starter's chugging (rad). */
  crank: 0.008,
  /** How much a full misfire swells and shrinks the firings over a cycle. */
  lump: 0.8,
} as const;

const TAU = 2 * Math.PI;
/**
 * The phase wraps over 840 firings: a whole number of engine cycles (one cycle is a firing per cylinder) for any
 * engine of one to eight cylinders, so the misfire's once-a-cycle thump keeps its place across the wrap.
 */
export const SHAKE_PHASE_WRAP = TAU * 840;
const PHASE_WRAP = SHAKE_PHASE_WRAP;

/** The stop's judder: how long it lasts (s) and how long it takes to grow out of the running shake (s). */
export const JUDDER = {
  lasts: SHAKE.judderFor,
  grows: SHAKE.judderEase,
} as const;

/**
 * The starter's chugging at phase `phase` as a share of its hardest: the compression strokes against it are uneven,
 * every other one hardest. The engine's shake and the body's rock (body-rock.ts) both chug by it.
 */
export const crankChug = (phase: number): number =>
  Math.floor(phase / TAU) % 2 === 0 ? 1 : 0.6;

const firing = (spec: MountSpec, rpm: number) =>
  ((Math.max(0, rpm) / 60) * spec.cylinders) / (spec.strokes === 4 ? 2 : 1);

/** The shake's phase `seconds` on at `hz` (rad), wrapped over whole engine cycles. */
export function advanceShakePhase(
  phase: number,
  hz: number,
  seconds: number,
): number {
  const next =
    (phase + TAU * Math.max(0, hz) * Math.max(0, seconds)) % PHASE_WRAP;
  return next < 0 ? next + PHASE_WRAP : next;
}

/** The shake's frequency (Hz): the firing rate turning, the judder's just stopped, otherwise none (it is still). */
export function shakeHz(
  spec: MountSpec,
  input: Pick<VibrationInput, 'phase' | 'rpm' | 'stoppedFor'>,
): number {
  if (input.phase === 'running' || input.phase === 'cranking')
    return firing(spec, input.rpm);
  if (input.phase === 'stopped' && input.stoppedFor < SHAKE.judderFor)
    return SHAKE.judderHz;
  return 0;
}

/** The running shake's size (rad) at these revs and this roughness, before the catch's shudder. */
const runningAmplitude = (input: VibrationInput) => {
  // Strongest near idle, where each firing stroke is felt alone.
  const nearIdle = clamp(1200 / Math.max(300, input.rpm), 0.5, 2);
  return (
    SHAKE.idle * (1 + SHAKE.rough * clamp(input.roughness, 0, 1)) * nearIdle
  );
};

/**
 * The shake at phase `phase` (rad, advanced by the caller): pure, so the same state and phase give the same shake.
 * Stopping, the judder grows over its first tenth of a second out of the running shake at the revs it is running down
 * through, so key-off does not jump. Its lean on the mounts drops at once: a static offset, and the mounts' own spring
 * would settle it within a frame or two.
 */
export function engineShake(
  spec: MountSpec,
  input: VibrationInput,
  phase: number,
): Shake {
  const hz = shakeHz(spec, input);
  let amplitude = 0;
  let lump = 1;
  if (input.phase === 'running') {
    amplitude = runningAmplitude(input);
    if (input.runningFor < SHAKE.catchFor)
      amplitude += SHAKE.catch * (1 - input.runningFor / SHAKE.catchFor);
    // A dropping cylinder: the firings swell and shrink once a cycle.
    lump =
      1 +
      clamp(input.misfire, 0, 1) *
        SHAKE.lump *
        Math.sin(phase / spec.cylinders);
  } else if (input.phase === 'cranking') {
    // Compression strokes against the starter: uneven, every other one hardest.
    amplitude = SHAKE.crank * crankChug(phase);
  } else if (input.phase === 'stopped' && input.stoppedFor < SHAKE.judderFor) {
    const grown = Math.min(1, input.stoppedFor / SHAKE.judderEase);
    const judder = SHAKE.judder * (1 - input.stoppedFor / SHAKE.judderFor);
    amplitude = (1 - grown) * runningAmplitude(input) + grown * judder;
  }
  const wave = amplitude * lump * Math.sin(phase);
  const lean = input.phase === 'running' ? input.netTorque / spec.stiffness : 0;
  return { rock: lean + wave, body: spec.transmit * wave, hz, amplitude };
}
