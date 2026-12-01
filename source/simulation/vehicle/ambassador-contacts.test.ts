import { beforeAll, describe, expect, it } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../contact/rapier.test-support.js';
import type { ContactBody } from '../contact/world.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
} from './ambassador.js';
import type { Obstacle } from './obstacles.js';
import { AMBASSADOR_MK4 } from './specs/ambassador-mk4.js';

/**
 * The Mark 4's blows through the contact world (contact/world.ts, kit/crash.ts): it glances off a wall it grazes, spins
 * off a post struck at a corner, and without a contact world it still strikes by its circles.
 */

beforeAll(rapierForTests);

/** A wall along x, its face at z = −3 (to the car's left going +x). */
const WALL: Obstacle = {
  kind: 'wall',
  box: { minX: -50, maxX: 50, minZ: -3.5, maxZ: -3 },
};

/** Coasting in third from `from` at `kmh`, the foot off: each frame. */
function coast(
  from: { x: number; z: number; heading: number },
  kmh: number,
  obstacles: readonly Obstacle[],
  contact: ContactBody | undefined,
  seconds: number,
): Ambassador[] {
  const base = newAmbassador(from);
  const speed = kmh / 3.6;
  let car: Ambassador = {
    ...base,
    speed,
    wheelSpin: speed / AMBASSADOR_MK4.wheelRadius,
    power: {
      ...base.power,
      phase: 'running',
      engineSpin: 230,
      runningFor: 1,
      gear: '3',
    },
  };
  const input: AmbassadorInput = { ...IDLE_INPUT, key: 'on', handbrake: false };
  const world = {
    groundAt: () => 'tar' as const,
    wetness: 0,
    rain: 0,
    air: 28,
    obstacles,
    contact,
  };
  const frames: Ambassador[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    car = stepAmbassador(car, input, 1 / 60, world);
    frames.push(car);
  }
  return frames;
}

const lastOf = (frames: readonly Ambassador[]) => {
  const last = frames[frames.length - 1];
  if (!last) throw new Error('no frames');
  return last;
};

describe('the Mark 4 against the contact world', () => {
  it('glances off a wall it grazes at 20°, going on along it', () => {
    // Going +x, turned 20° toward the wall on its left (+ heading turns it left, toward −z).
    const frames = coast(
      { x: 0, z: 0, heading: (20 * Math.PI) / 180 },
      40,
      [WALL],
      contactForTests('car'),
      2,
    );
    const struck = frames.find((car) => car.crash);
    // A light blow: only the angle's share of its speed went into the wall.
    expect(struck?.crash?.kmh).toBeLessThan(
      40 * Math.sin((25 * Math.PI) / 180),
    );
    const end = lastOf(frames);
    // Not stopped dead: its nose knocked off the wall, it goes on beside it, turned nearly along it.
    expect(end.speed * 3.6).toBeGreaterThan(25);
    expect(Math.abs(end.heading)).toBeLessThan((15 * Math.PI) / 180);
    // Beside the wall (its face at z = −3, the car 0.86 m to its side of its middle), never into it.
    expect(end.z).toBeGreaterThan(-3 + 0.8);
  });

  it('square into a wall at 50 km/h it stays against it: no roll back off it', () => {
    const wall: Obstacle = {
      kind: 'wall',
      box: { minX: 10, maxX: 10.5, minZ: -10, maxZ: 10 },
    };
    const frames = coast(
      { x: 0, z: 0, heading: 0 },
      50,
      [wall],
      contactForTests('car'),
      4,
    );
    const at = frames.findIndex((car) => car.crash);
    const struck = frames[at];
    expect(struck?.crash?.with).toBe('wall');
    // Within a few centimetres of where it struck, three seconds on.
    expect(Math.abs(lastOf(frames).x - (struck?.x ?? 0))).toBeLessThan(0.05);
  });

  it('keeps its dents where it was struck: the front in a wall, as deep as the blow was hard', () => {
    const wall: Obstacle = {
      kind: 'wall',
      box: { minX: 10, maxX: 10.5, minZ: -10, maxZ: 10 },
    };
    const dentOf = (kmh: number) => {
      const frames = coast(
        { x: 0, z: 0, heading: 0 },
        kmh,
        [wall],
        contactForTests('car'),
        2,
      );
      return lastOf(frames).body.dents[0];
    };
    const hard = dentOf(50);
    const soft = dentOf(15);
    // At its bumper's face (2.0 m ahead of its middle), at the bumper's height.
    expect(hard?.along).toBeGreaterThan(1.8);
    expect(hard?.height).toBeCloseTo(0.6, 5);
    expect(hard?.depth ?? 0).toBeGreaterThan(soft?.depth ?? 0);
  });

  it('spins off a post struck at its front corner', () => {
    // A post ahead of its left front corner (its left is −z).
    const post: Obstacle = { kind: 'post', x: 8, z: -0.65, radius: 0.15 };
    const frames = coast(
      { x: 0, z: 0, heading: 0 },
      30,
      [post],
      contactForTests('car'),
      1.5,
    );
    const at = frames.findIndex((car) => car.crash);
    expect(at).toBeGreaterThan(0);
    expect(frames[at]?.crash?.with).toBe('post');
    // Struck at its left front, its nose is swung to the left.
    const after = frames[at + 1];
    expect(after?.yawRate).toBeGreaterThan(0.3);
    expect(lastOf(frames).heading).toBeGreaterThan(0.1);
  });

  it('with a contact world, a person is still met by its circles: a soft strike, no body in the contact world', () => {
    const person: Obstacle = { kind: 'person', x: 6, z: 0, radius: 0.25 };
    const frames = coast(
      { x: 0, z: 0, heading: 0 },
      20,
      [person],
      contactForTests('car'),
      1.5,
    );
    const struck = frames.find((car) => car.crash);
    expect(struck?.crash?.with).toBe('person');
    expect(struck?.events.some((event) => event.startsWith('hit-person'))).toBe(
      true,
    );
  });

  it('without a contact world, it strikes by its circles and stops short at a graze', () => {
    const frames = coast(
      { x: 0, z: 0, heading: (20 * Math.PI) / 180 },
      40,
      [WALL],
      undefined,
      2,
    );
    expect(frames.some((car) => car.crash)).toBe(true);
    expect(Math.abs(lastOf(frames).speed)).toBeLessThan(1);
  });
});
