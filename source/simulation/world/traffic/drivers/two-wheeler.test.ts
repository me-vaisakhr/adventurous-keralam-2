import { describe, expect, it } from 'vitest';
import { BULLET_IDLE, newBullet, stepBullet } from '../../../motorcycle.js';
import { newScooter, SCOOTER_IDLE, stepScooter } from '../../../scooter.js';
import { bigMapGround } from '../ground.js';
import { course, offLine, planFrom } from './drive.test-support.js';
import {
  bulletWorld,
  driveBullet,
  driveScooter,
  newTwoWheelerDriver,
  scooterWorld,
} from './two-wheeler.js';

/** A repeatable random (mulberry32), so the kicks catch the same way each run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Ride {
  startedBy: number;
  /** The worst gap to the plan's pace once cruising on the straights (m/s). */
  paceGap: number;
  /** The gear at 8 m/s and above, and the highest reached. */
  gearAt8: string;
  topGear: string;
  /** The most lean (rad, + left) in the bend, the worst off the line after 10 s (m), any fall. */
  bendLean: number;
  worstOff: number;
  fell: boolean;
  /** How far (m) it stood from the route's end, and its speed then. */
  shortOfEnd: number;
  endSpeed: number;
}

const SUB = 12;
const PLANS = 450;

/** A machine under test: its pose, a plan's driving (0.1 s), one sim substep. */
interface Machine {
  pose(): {
    x: number;
    z: number;
    heading: number;
    speed: number;
    lean: number;
    gear: string;
    engine: string;
    fallen: boolean;
  };
  drive(plan: ReturnType<typeof planFrom>): void;
  step(seconds: number): void;
}

function machine(
  kind: 'bullet' | 'chetak',
  at: { x: number; z: number; heading: number },
  ground: ReturnType<typeof bigMapGround>,
  random: () => number,
): Machine {
  const state = newTwoWheelerDriver();
  if (kind === 'bullet') {
    let bike = { ...newBullet(at.x, at.z, at.heading), rider: true };
    const controls = { ...BULLET_IDLE };
    return {
      pose: () => bike,
      drive: (plan) => {
        bike = driveBullet(bike, plan, state, controls, 0.1, random);
      },
      step: (seconds) => {
        bike = stepBullet(
          bike,
          controls,
          seconds,
          bulletWorld(ground, bike, 0),
          random,
        );
      },
    };
  }
  let bike = { ...newScooter(at.x, at.z, at.heading), rider: true };
  const controls = { ...SCOOTER_IDLE };
  return {
    pose: () => bike,
    drive: (plan) => {
      bike = driveScooter(bike, plan, state, controls, 0.1, random);
    },
    step: (seconds) => {
      bike = stepScooter(
        bike,
        controls,
        seconds,
        scooterWorld(ground, bike, 0),
        random,
      );
    },
  };
}

/** Rides the course 45 s from parked, engine off: the plan every 0.1 s, the sim at 1/120 s. */
export function ride(kind: 'bullet' | 'chetak'): Ride {
  const { network, bot } = course();
  const rider = bot('motorbike');
  const ground = bigMapGround(network);
  const it = machine(kind, rider, ground, seeded(7));
  const out: Ride = {
    startedBy: -1,
    paceGap: 0,
    gearAt8: '',
    topGear: '',
    bendLean: 0,
    worstOff: 0,
    fell: false,
    shortOfEnd: 0,
    endSpeed: 0,
  };
  for (let k = 0; k < PLANS; k += 1) {
    const plan = planFrom(network, rider, it.pose());
    // Off its line where the plan found it (before the step carries it on).
    if (k > 100 && rider.along < rider.route.length - 10)
      out.worstOff = Math.max(out.worstOff, offLine(rider, it.pose()));
    it.drive(plan);
    for (let i = 0; i < SUB; i += 1) {
      it.step(0.1 / SUB);
      if (it.pose().fallen) out.fell = true;
    }
    const bike = it.pose();
    if (out.startedBy < 0 && bike.engine === 'running') out.startedBy = k / 10;
    if (bike.gear !== 'N' && bike.gear > out.topGear) out.topGear = bike.gear;
    if (out.gearAt8 === '' && bike.speed >= 8) out.gearAt8 = bike.gear;
    // Cruising: late on each straight, up to speed and before braking for the corner or the end.
    if (
      (rider.along > 95 && rider.along < 115) ||
      (rider.along > 240 && rider.along < 260)
    )
      out.paceGap = Math.max(out.paceGap, Math.abs(bike.speed - plan.speed));
    // Round the corner at 150 m, where the road bends 45° to the left.
    if (rider.along > 135 && rider.along < 170)
      out.bendLean = Math.max(out.bendLean, bike.lean);
  }
  const end = it.pose();
  planFrom(network, rider, end);
  out.shortOfEnd = rider.route.length - rider.along;
  out.endSpeed = end.speed;
  return out;
}

describe.each(['bullet', 'chetak'] as const)(
  'a bot riding the %s through its real simulation',
  (kind) => {
    const run = ride(kind);

    it('starts it from parked with the engine off', () => {
      expect(run.startedBy).toBeGreaterThanOrEqual(0);
      expect(run.startedBy).toBeLessThan(10);
    });

    it('rides at the plan’s pace, changing up out of first by 8 m/s', () => {
      expect(run.paceGap).toBeLessThan(1.5);
      expect(run.gearAt8 > '1').toBe(true);
      expect(run.topGear >= '3').toBe(true);
    });

    it('leans left into the left bend and keeps its line, never falling', () => {
      expect(run.bendLean).toBeGreaterThan(0.05);
      expect(run.worstOff).toBeLessThan(1);
      expect(run.fell).toBe(false);
    });

    it('stops within a few metres of the road’s end when the plan asks for 0', () => {
      expect(run.endSpeed).toBeLessThan(0.3);
      expect(run.shortOfEnd).toBeLessThan(6);
      expect(run.shortOfEnd).toBeGreaterThan(-1);
    });
  },
);
