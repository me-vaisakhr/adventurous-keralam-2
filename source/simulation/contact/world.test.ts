import { beforeAll, describe, expect, it } from 'vitest';
import { AMBASSADOR_MK4_DEFINITION } from '../vehicle/ambassador-definition.js';
import type { Obstacle } from '../vehicle/obstacles.js';
import type { Rapier } from './rapier.js';
import { rapierForTests } from './rapier.test-support.js';
import {
  ContactWorld,
  type ContactMotion,
  type ContactResult,
  type ContactShape,
  type ContactPose,
} from './world.js';

let rapier: Rapier;
beforeAll(async () => {
  rapier = await rapierForTests();
});

const footprint = AMBASSADOR_MK4_DEFINITION.footprint;
if (!footprint) throw new Error('the Mark 4 has no footprint');
const CAR: ContactShape = { footprint, mass: 1200 };
/** A wall across the way at x = 10 (its face), running along z. */
const WALL: Obstacle = {
  kind: 'wall',
  box: { minX: 10, maxX: 10.4, minZ: -20, maxZ: 20 },
};
const FRAME = 1 / 60;

/** Its own simulation's frame with nothing to steer it: straight on as it goes, turning as it turns. */
const coast = (
  pose: ContactPose,
  motion: ContactMotion,
  dt: number,
): ContactPose => {
  const c = Math.cos(pose.heading);
  const s = Math.sin(pose.heading);
  return {
    x: pose.x + (motion.speed * c - motion.side * s) * dt,
    z: pose.z + (-motion.speed * s - motion.side * c) * dt,
    heading: pose.heading + motion.yaw * dt,
  };
};

/** Frames of coasting against `obstacles` from `pose` going `motion`: each frame's contacts. */
function drive(
  world: ContactWorld,
  pose: ContactPose,
  motion: ContactMotion,
  obstacles: readonly Obstacle[],
  frames: number,
): ContactResult[] {
  const results: ContactResult[] = [];
  let at = pose;
  let going = motion;
  for (let frame = 0; frame < frames; frame += 1) {
    const result = world.move('car', {
      from: at,
      to: coast(at, going, FRAME),
      motion: going,
      total: FRAME,
      shape: CAR,
      obstacles,
    });
    results.push(result);
    at = result.pose;
    going = result.motion;
  }
  return results;
}

const last = (results: readonly ContactResult[]) => {
  const result = results[results.length - 1];
  if (!result) throw new Error('no frames');
  return result;
};
const firstHit = (results: readonly ContactResult[]) =>
  results.flatMap((result) => result.hits)[0];

describe('the contact world', () => {
  it('a car into a wall square on stops against it: the crumpled body gives nothing back', () => {
    const world = new ContactWorld(rapier);
    // Its nose (2.01 m ahead of its middle) 2 m short of the wall at 10 m/s.
    const results = drive(
      world,
      { x: 6, z: 0, heading: 0 },
      { speed: 10, side: 0, yaw: 0 },
      [WALL],
      40,
    );
    const end = last(results);
    expect(Math.abs(end.motion.speed)).toBeLessThan(0.05);
    // Square on, nothing turns it or shoves it aside.
    expect(Math.abs(end.motion.yaw)).toBeLessThan(0.1);
    expect(Math.abs(end.motion.side)).toBeLessThan(0.2);
    // Never into the wall past a few centimetres.
    for (const result of results)
      expect(result.pose.x + 2.01).toBeLessThan(10.05);
    const hit = firstHit(results);
    expect(hit?.with.kind).toBe('obstacle');
    expect(hit?.into).toBeCloseTo(10, 0);
    expect(hit?.normal.nx).toBeCloseTo(-1, 2);
    world.free();
  });

  it('a 20° graze keeps most of its speed and turns along the wall', () => {
    const world = new ContactWorld(rapier);
    // Going along +z (heading −90°) turned 20° in toward the wall's face (x = 10).
    const heading = (-70 * Math.PI) / 180;
    const results = drive(
      world,
      { x: 7, z: 0, heading },
      { speed: 10, side: 0, yaw: 0 },
      [WALL],
      60,
    );
    const hit = firstHit(results);
    // Into it only at the angle's share of its speed.
    expect(hit?.into).toBeLessThan(10 * Math.sin((25 * Math.PI) / 180));
    expect(hit?.into).toBeGreaterThan(1);
    // Off the wall: about nine tenths of its speed kept, now going nearly along the wall (+z), its nose swung away.
    const after = results.findIndex((result) => result.touched);
    const off = results[after + 10];
    if (!off) throw new Error('no frames after the graze');
    const c = Math.cos(off.pose.heading);
    const s = Math.sin(off.pose.heading);
    const vx = off.motion.speed * c - off.motion.side * s;
    const vz = -off.motion.speed * s - off.motion.side * c;
    expect(Math.hypot(vx, vz)).toBeGreaterThan(8.5);
    expect(Math.atan2(vx, vz)).toBeLessThan((8 * Math.PI) / 180);
    expect(off.motion.yaw).toBeLessThan(0);
    world.free();
  });

  it('a hit on a post at one corner sets it spinning', () => {
    const world = new ContactWorld(rapier);
    // A post ahead of its left front corner (its left is −z).
    const post: Obstacle = { kind: 'post', x: 10, z: -0.7, radius: 0.15 };
    const results = drive(
      world,
      { x: 6, z: 0, heading: 0 },
      { speed: 8, side: 0, yaw: 0 },
      [post],
      30,
    );
    const end = last(results);
    // Struck at its left front, the nose is swung to the left (+ yaw).
    expect(end.motion.yaw).toBeGreaterThan(0.3);
    expect(firstHit(results)?.with).toEqual({
      kind: 'obstacle',
      obstacle: post,
    });
    world.free();
  });

  it('touching nothing, its own simulation stands', () => {
    const world = new ContactWorld(rapier);
    const from = { x: 0, z: 0, heading: 0.3 };
    const motion = { speed: 7, side: 0.4, yaw: 0.2 };
    const to = { x: 0.2, z: -0.05, heading: 0.31 };
    const result = world.move('car', {
      from,
      to,
      motion,
      total: FRAME,
      shape: CAR,
      obstacles: [WALL],
    });
    expect(result.touched).toBe(false);
    expect(result.pose).toEqual(to);
    expect(result.motion.speed).toBeCloseTo(motion.speed, 9);
    expect(result.motion.side).toBeCloseTo(motion.side, 9);
    expect(result.motion.yaw).toBeCloseTo(motion.yaw, 9);
    world.free();
  });

  it('the same inputs give the same outputs', () => {
    const run = () => {
      const world = new ContactWorld(rapier);
      const results = drive(
        world,
        { x: 6, z: 0.4, heading: -0.3 },
        { speed: 12, side: 0.5, yaw: 0.1 },
        [WALL, { kind: 'tree', x: 9, z: 2, radius: 0.35 }],
        50,
      );
      world.free();
      return results;
    };
    expect(run()).toEqual(run());
  });

  it('a person is not in it (their strike stays soft)', () => {
    const world = new ContactWorld(rapier);
    const results = drive(
      world,
      { x: 6, z: 0, heading: 0 },
      { speed: 5, side: 0, yaw: 0 },
      [{ kind: 'person', x: 9, z: 0, radius: 0.25 }],
      30,
    );
    expect(results.every((result) => !result.touched)).toBe(true);
    world.free();
  });
});
