import {
  collide,
  crashRandom,
  impactOf,
  recordCrash,
  struckOnFoot,
  type Collision,
  type CrashBody,
  type CrashOutcome,
  type CrashRecord,
  type CrashSeat,
} from '../../crash.js';
import type { Footprint } from '../../contact/footprint.js';
import type {
  ContactBody,
  ContactHit,
  ContactPose,
} from '../../contact/world.js';
import { strikeBody, type BodyDamage } from '../../dents.js';
import { touching, type Obstacle } from '../obstacles.js';

/**
 * Any vehicle against the world's walls, trees, posts and people (the strike half of every vehicle's `crash` stage:
 * the Mark 4's, the two-wheelers', the autorickshaw's and the jeep's were four copies, moved here unchanged).
 *
 * With a contact world (its world's `contact`, contact/world.ts) and a footprint, Rapier resolves the contact: the
 * vehicle ends the frame where Rapier puts it, its speed, sideways speed and yaw changed by the contact (a glance slides
 * on, a corner hit spins it, square on it comes back a little), and each new touch faster than a glance is a blow.
 * Without one (Rapier not read yet, or a test without it) each of its circles is tested against each obstacle, pushed
 * out of it, and it stops short against what it hit with a little rebound. People are always met by the circles: a
 * soft strike, no body in the contact world.
 *
 * A blow is worked out where it landed (crash.ts): dented there (a vehicle that keeps the shared dents record), the
 * parts it breaks and those aboard hurt or thrown, kept on its crash record; then what is the vehicle's own (its lamps,
 * its parts list, its glass, a stall, its crush) and the `hit-<kind>:<km/h>` event. Each vehicle gives its circles, its
 * footprint, the blow's height, its crash body and seats, its own after-blow glue and its rebound.
 */

/** A circle round part of a vehicle for knocks (m): its end, the middle's being its sides. */
export interface StrikeCircle {
  x: number;
  z: number;
  r: number;
  end: 'front' | 'middle' | 'rear';
}

/** What a strike reads and changes of a vehicle: its sideways speed (+ left) and yaw rate when it keeps them. */
export interface Striking extends CrashRecord {
  events: string[];
  x: number;
  z: number;
  heading: number;
  speed: number;
  odometer: number;
  sideSpeed?: number;
  yawRate?: number;
}

/** One blow as it lands, for the vehicle's own glue: the end of it struck (the middle's: its sides). */
export interface StrikeHit {
  end: StrikeCircle['end'];
  obstacle: Obstacle;
  /** How fast it went into the thing (m/s); the blow (crash.ts); the frame's seeded chances. */
  into: number;
  blow: Collision;
  random: () => number;
  /** Those aboard as the blow landed, and their seats' indices. */
  people: { seats: CrashSeat[]; index: number[] };
}

export interface StrikeSpec<V extends Striking, C> {
  /** Its circles for knocks, where it is now (people, and everything when there is no contact world). */
  circles(vehicle: V): readonly StrikeCircle[];
  /**
   * Its shape in the contact world as it is now (its definition's; a two-wheeler's down on its side), and how far its
   * centre of mass sits ahead of its middle (m).
   */
  footprint?(vehicle: V): Footprint;
  centreAhead?(vehicle: V, context: C): number;
  /** The blow's height on its body (m) against a person, and against anything else. */
  height: { person: number; other: number };
  /** It keeps the shared dents record (dents.ts, its `body`): dent it where it struck. */
  dents?: (vehicle: V) => { body: BodyDamage };
  /** Its crash body (crash.ts) and those aboard now (the thrown gone) with their seats' indices. */
  body(vehicle: V, context: C): CrashBody;
  seats(vehicle: V, context: C): { seats: CrashSeat[]; index: number[] };
  /** The blow's outcome, already on its crash record: what is its own (lamps, parts, glass, a stall, its crush, the `crash` event). */
  struck(vehicle: V, outcome: CrashOutcome, hit: StrikeHit, context: C): void;
  /** After the hit's event: what follows the blow (a rider thrown off throws a two-wheeler over). */
  knocked?(vehicle: V, outcome: CrashOutcome, hit: StrikeHit): void;
  /** Its rebound off what it hit by its circles: at most this (m/s), a tenth of its speed. */
  rebound: number;
  /** Its wheels turned with its speed after a contact or the rebound (each wheel's spin from the speed). */
  rolled(vehicle: V): void;
}

/** What a strike reads of the world: its solid things and people, and the vehicle's body in a contact world. */
export interface StrikeWorld {
  damageContacts?: Set<string> | undefined;
  obstacles: readonly Obstacle[];
  /** Its body in a contact world (contact/world.ts): Rapier resolves its blows; by its circles when absent. */
  contact?: ContactBody | undefined;
}

/** The frame a strike is in, for the contact world: its handle there, where the vehicle began the frame, its length (s). */
export interface StrikeFrame {
  damageContacts?: Set<string> | undefined;
  contact: ContactBody | undefined;
  from: ContactPose;
  total: number;
}

/** Slower than this (m/s) into something it only pushes off it. */
const GLANCE = 0.3;

/**
 * `next` against the obstacles (mutates `next`): through the contact world when the frame has one and the vehicle a
 * footprint, else by its circles.
 */
export function strikeObstacles<V extends Striking, C>(
  spec: StrikeSpec<V, C>,
  next: V,
  obstacles: readonly Obstacle[],
  context: C,
  frame?: StrikeFrame,
): void {
  if (frame?.contact && spec.footprint) {
    strikeContacts(spec, spec.footprint(next), next, obstacles, context, {
      ...frame,
      contact: frame.contact,
    });
    strikeCircles(spec, next, obstacles.filter(isPerson), context);
  } else strikeCircles(spec, next, obstacles, context, frame?.damageContacts);
}

const isPerson = (obstacle: Obstacle) => obstacle.kind === 'person';

/** The frame through the contact world (contact/world.ts): Rapier's place and motion, then each new touch's blow. */
function strikeContacts<V extends Striking, C>(
  spec: StrikeSpec<V, C>,
  footprint: Footprint,
  next: V,
  obstacles: readonly Obstacle[],
  context: C,
  frame: StrikeFrame & { contact: ContactBody },
): void {
  const result = frame.contact.move({
    from: frame.from,
    to: { x: next.x, z: next.z, heading: next.heading },
    motion: {
      speed: next.speed,
      side: next.sideSpeed ?? 0,
      yaw: next.yawRate ?? 0,
    },
    total: frame.total,
    shape: {
      footprint,
      mass: spec.body(next, context).mass,
      ...(spec.centreAhead
        ? { centreAhead: spec.centreAhead(next, context) }
        : {}),
    },
    obstacles: obstacles.filter((obstacle) => !isPerson(obstacle)),
  });
  if (!result.touched) return;
  next.x = result.pose.x;
  next.z = result.pose.z;
  next.heading = result.pose.heading;
  next.speed = result.motion.speed;
  if (next.sideSpeed !== undefined) next.sideSpeed = result.motion.side;
  if (next.yawRate !== undefined) next.yawRate = result.motion.yaw;
  for (const hit of result.hits) {
    if (hit.into <= GLANCE) continue;
    const met = hit.with;
    land(spec, next, context, {
      obstacle:
        met.kind === 'obstacle'
          ? met.obstacle
          : { kind: 'vehicle', x: met.at.x, z: met.at.z },
      // Another vehicle gives as it is struck, by its mass against this one's (crash.ts `collide`).
      ...(met.kind === 'vehicle' ? { otherMass: met.mass } : {}),
      point: hit.point,
      push: hit.normal,
      into: hit.into,
      end: endOf(footprint, next, hit),
    });
  }
  spec.rolled(next);
}

/** Which end of it a touch is at: its front or rear third along its outline, else its middle (its sides). */
function endOf(
  footprint: Footprint,
  vehicle: { x: number; z: number; heading: number },
  hit: Pick<ContactHit, 'point'>,
): StrikeCircle['end'] {
  const along =
    (hit.point.x - vehicle.x) * Math.cos(vehicle.heading) -
    (hit.point.z - vehicle.z) * Math.sin(vehicle.heading);
  const ends = footprint.outline.map(([a]) => a);
  const front = Math.max(...ends);
  const rear = Math.min(...ends);
  const third = (front - rear) / 3;
  return along > front - third
    ? 'front'
    : along < rear + third
      ? 'rear'
      : 'middle';
}

/** Every circle of `next` against every obstacle: pushed out, a blow, and it stops short with a little rebound. */
function strikeCircles<V extends Striking, C>(
  spec: StrikeSpec<V, C>,
  next: V,
  obstacles: readonly Obstacle[],
  context: C,
  damageContacts?: Set<string>,
): void {
  for (let index=0;index<spec.circles(next).length;index++) {
    for (const obstacle of obstacles) {
      const circle=spec.circles(next)[index];
      const hit = touching(circle, obstacle);
      if (!hit) continue;
      const { nx, nz, depth } = hit;
      // Its velocity into the obstacle.
      const c=Math.cos(next.heading),s=Math.sin(next.heading),side=next.sideSpeed??0,yaw=next.yawRate??0;
      const vx=c*next.speed-s*side+yaw*(circle.z-next.z);
      const vz=-s*next.speed-c*side-yaw*(circle.x-next.x);
      const into = -(vx * nx + vz * nz);
      next.x += nx * depth;
      next.z += nz * depth;
      if (into <= GLANCE) continue;
      // Where on the body: the circle's edge toward the thing.
      const key=obstacle.contactKey;
      if (!key || !damageContacts?.has(key)) {
        if (key) damageContacts?.add(key);
        land(spec, next, context, {
          obstacle,
          point: { x: circle.x+nx*depth - nx*circle.r, z: circle.z+nz*depth - nz*circle.r },
          push: { nx, nz },
          into,
          end: circle.end,
        });
      }
      // It stops short against what it hit, a little rebound.
      if(next.sideSpeed!==undefined){
        const impulse=into+Math.min(spec.rebound,into*.1);
        const outX=c*next.speed-s*next.sideSpeed+nx*impulse;
        const outZ=-s*next.speed-c*next.sideSpeed+nz*impulse;
        next.speed=outX*c-outZ*s;next.sideSpeed=-(outX*s+outZ*c);
        if(next.yawRate!==undefined)next.yawRate*=.4;
      }else next.speed=-Math.sign(next.speed)*Math.min(spec.rebound,Math.abs(next.speed)*.1);
      spec.rolled(next);
    }
  }
}

/**
 * One blow landing on `next` (`into` m/s faster than a glance, at `point`, pushed along `push`; another vehicle's mass
 * when it met one): dented there, the blow's outcome kept on its crash record, its own glue, the event, what follows.
 */
function land<V extends Striking, C>(
  spec: StrikeSpec<V, C>,
  next: V,
  context: C,
  at: {
    obstacle: Obstacle;
    otherMass?: number;
    point: { x: number; z: number };
    push: { nx: number; nz: number };
    into: number;
    end: StrikeCircle['end'];
  },
): void {
  const { obstacle, into, end } = at;
  // Where on the body, in its own frame; at the blow's height.
  const blow = {
    ...impactOf(
      next,
      at.point,
      at.push,
      into,
      obstacle.kind,
      obstacle.kind === 'person' ? spec.height.person : spec.height.other,
    ),
    ...(at.otherMass === undefined ? {} : { otherMass: at.otherMass }),
  };
  if (spec.dents) {
    const dented = spec.dents(next);
    dented.body = strikeBody(dented.body, {
      speed: into,
      along: blow.along,
      across: blow.across,
      height: blow.height,
      into: {...blow.into,up:0},
      end: end === 'middle' ? 'sides' : end,
      what:
        obstacle.kind === 'person' || obstacle.kind === 'tree'
          ? obstacle.kind
          : 'wall',
    });
  }
  // What the blow does (crash.ts): the parts broken, those aboard hurt or thrown.
  const random = crashRandom(
    next.crashes * 7919 + Math.round(next.odometer * 97),
  );
  const people = spec.seats(next, context);
  const outcome = collide(spec.body(next, context), blow, people.seats, random);
  recordCrash(next, outcome, {
    with: obstacle.kind,
    ...(obstacle.obstacleId && { obstacleId: obstacle.obstacleId }),
    ...(obstacle.owner && { owner: obstacle.owner }),
    contact: {x:at.point.x,z:at.point.z,height:blow.height},
    normal: {x:at.push.nx,z:at.push.nz},
    kmh: into * 3.6,
    into: blow.into,
    seats: people.index,
    ...(obstacle.kind === 'person'
      ? { struck: struckOnFoot(into, random) }
      : {}),
  });
  const struck: StrikeHit = { end, obstacle, into, blow, random, people };
  spec.struck(next, outcome, struck, context);
  next.events.push(`hit-${obstacle.kind}:${(into * 3.6).toFixed(0)}`);
  spec.knocked?.(next, outcome, struck);
}
