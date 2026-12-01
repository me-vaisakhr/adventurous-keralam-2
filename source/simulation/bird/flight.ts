/**
 * A bird's flight between two places: up off the ground, out at its cruising height and speed, flapping (and, for
 * the species that do, gliding between bouts of flapping), then down and slowing to land on the spot or the perch.
 * Kinematic: speeds, climb and turn are capped, not solved from lift and drag; enough for a village bird's flights
 * of tens of metres.
 */

import type { Bird, BirdObject, BirdSpec } from './types.js';

export const FLIGHT = {
  /** Climb off the ground (m/s) and the time to reach cruise speed (s). */
  climb: 1.5,
  spinUp: 0.6,
  /** Fastest turn (rad/s). */
  turn: 2.5,
  /** Within this (m, along the ground) it comes down; within `flare` it flares to land. */
  descend: 6,
  flare: 1.5,
  /** Landing speed (m/s). */
  landSpeed: 2,
  /** A gliding species' flap and glide spells (s). */
  flapSpell: 1.2,
  glideSpell: 0.8,
  /** How far it looks ahead (m, at least; or a second's flight), how high it will climb to clear something (m), and by how much. */
  look: 3,
  climbOver: 4,
  clearance: 0.8,
  /** An object within this below its bottom (m) is in its way. */
  span: 0.3,
  /** How finely it looks along its way (m). */
  probe: 0.25,
} as const;

/** Whether (x, z) is within an object's footprint. */
function within(object: BirdObject, x: number, z: number): boolean {
  if ('radius' in object.shape) return Math.hypot(x - object.x, z - object.z) < object.shape.radius;
  return Math.abs(x - object.x) < object.shape.halfX && Math.abs(z - object.z) < object.shape.halfZ;
}

/**
 * The first object on its way ahead, at its height: what to climb over or turn from. The way is sampled every
 * `FLIGHT.probe` m (a line ending inside a wall still meets it). An object stays in its way until it is above its top
 * by the clearance, so it does not drop back onto what it is crossing.
 */
function inTheWay(bird: Bird, objects: readonly BirdObject[], ignore: string | undefined): BirdObject | undefined {
  const reach = Math.max(FLIGHT.look, bird.speed);
  const cx = Math.cos(bird.heading);
  const cz = -Math.sin(bird.heading);
  for (let d = 0; d <= reach; d += FLIGHT.probe) {
    const x = bird.x + cx * d;
    const z = bird.z + cz * d;
    for (const object of objects) {
      if (object.id === ignore) continue;
      if (bird.y < object.bottom - FLIGHT.span || bird.y >= object.top + FLIGHT.clearance) continue;
      if (within(object, x, z)) return object;
    }
  }
  return undefined;
}

/** One step toward `target`; true when it has landed (`mode` ground, or perched when `onPerch`). */
export function stepFlight(
  bird: Bird,
  spec: BirdSpec,
  target: { x: number; y: number; z: number },
  onPerch: boolean,
  dt: number,
  objects: readonly BirdObject[] = [],
  ignore?: string,
  ground: (x: number, z: number) => number = () => 0,
): boolean {
  if (bird.mode !== 'air') {
    bird.mode = 'air';
    bird.pose = 'takeoff';
    bird.phase = 0;
  }
  const dx = target.x - bird.x;
  const dz = target.z - bird.z;
  const along = Math.hypot(dx, dz);
  // Turn toward it, at most FLIGHT.turn rad/s.
  const want = Math.atan2(-dz, dx);
  const off = Math.atan2(Math.sin(want - bird.heading), Math.cos(want - bird.heading));
  const turn = FLIGHT.turn * dt;
  // Something in the way: over it if it can climb that high, round it if not.
  const blocking = inTheWay(bird, objects, ignore);
  let over = 0;
  if (blocking && blocking.top - bird.y <= FLIGHT.climbOver) over = blocking.top + FLIGHT.clearance;
  else if (blocking) {
    // Round it, keeping to the side it chose (so a thing dead ahead is not dithered at): away from its centre.
    if (bird.avoid === 0) {
      const toCentre = Math.atan2(-(blocking.z - bird.z), blocking.x - bird.x);
      bird.avoid = Math.sin(toCentre - bird.heading) >= 0 ? -1 : 1;
    }
    bird.heading += bird.avoid * turn;
  }
  if (!blocking) bird.avoid = 0;
  if (!blocking || over > 0) bird.heading += Math.max(-turn, Math.min(turn, off));
  // Speed: up to cruise, down to landing speed near the target.
  const near = along < FLIGHT.descend;
  const wantSpeed = near ? Math.max(FLIGHT.landSpeed, spec.flight.cruise * (along / FLIGHT.descend)) : spec.flight.cruise;
  const accel = spec.flight.cruise / FLIGHT.spinUp;
  bird.speed += Math.max(-accel * dt, Math.min(accel * dt, wantSpeed - bird.speed));
  // Height: cruising height (over the target's if that is higher), down to the target's near it.
  const cruiseY = Math.max(spec.flight.cruiseHeight, target.y + 1);
  const wantY = Math.max(
    over,
    near ? target.y + (cruiseY - target.y) * Math.max(0, (along - FLIGHT.flare) / FLIGHT.descend) : cruiseY,
  );
  const climbMax = FLIGHT.climb * 2;
  // Off the ground it climbs at the takeoff rate; once clear of it (or climbing over something) it goes up at twice
  // that (a steep flap up), so it reaches its cruising height within a short flight.
  const up = over > 0 || bird.y >= 1 ? FLIGHT.climb * 2 : FLIGHT.climb;
  bird.climb = Math.max(-climbMax, Math.min(up, (wantY - bird.y) / Math.max(dt, 0.25)));
  // Never below the ground under it.
  bird.y = Math.max(ground(bird.x, bird.z), bird.y + bird.climb * dt);
  // Held back while it climbs to clear what is just ahead, or turns from what it cannot clear.
  const slow = blocking ? (over > bird.y ? 0.3 : 0.5) : 1;
  const step = Math.min(along, bird.speed * dt * slow);
  const nx = bird.x + Math.cos(bird.heading) * step;
  const nz = bird.z - Math.sin(bird.heading) * step;
  // Never into anything: a step that would end inside an object at its height is not taken (it turns where it is).
  const into = objects.some((o) => o.id !== ignore && bird.y >= o.bottom && bird.y < o.top && within(o, nx, nz));
  if (!into) {
    bird.x = nx;
    bird.z = nz;
  }
  // The wings: flap, glide spells for gliders, the flare to land.
  bird.phase = (bird.phase + spec.flight.wingbeatHz * dt) % 1;
  const left = Math.hypot(target.x - bird.x, target.z - bird.z);
  if (left < FLIGHT.flare) bird.pose = 'land';
  else if (bird.pose === 'takeoff' && bird.y < 1) bird.pose = 'takeoff';
  else if (spec.flight.glides && !near) {
    const cycle = FLIGHT.flapSpell + FLIGHT.glideSpell;
    const into = (bird.wingClock + dt) % cycle;
    bird.wingClock = into;
    bird.pose = into < FLIGHT.flapSpell ? 'flap' : 'glide';
  } else bird.pose = 'flap';
  // Down.
  if (left < 0.3 && Math.abs(bird.y - target.y) < 0.1) {
    bird.x = target.x;
    bird.z = target.z;
    bird.y = target.y;
    bird.speed = 0;
    bird.climb = 0;
    bird.mode = onPerch ? 'perched' : 'ground';
    bird.pose = 'stand';
    return true;
  }
  return false;
}
