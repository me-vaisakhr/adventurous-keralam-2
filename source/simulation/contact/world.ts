import type { Collider, RigidBody, World } from '@dimforge/rapier3d-compat';
import type { Obstacle } from '../vehicle/obstacles.js';
import { footprintPlate, type Footprint } from './footprint.js';
import { rapierNow, type Rapier } from './rapier.js';

/**
 * The contact world (plan: docs/superpowers/plans/2026-10-31-vehicle-contacts-rapier.md): Rapier resolving the blows
 * between vehicles and the world's solid things, flat on the ground. Each vehicle is one dynamic body, its footprint's
 * convex outline standing as tall as its roof, with its laden mass and its yaw inertia; the walls, posts and trees are
 * fixed, rebuilt only when the obstacle list changes; people are not in it (their strike stays soft, kit/crash.ts).
 * Bodies move only in x and z and turn only about the vertical; there is no gravity.
 *
 * The vehicles' own simulation still moves them. Each frame a vehicle is set where the frame began, going the way its
 * simulation took it over the frame, and stepped through the frame in equal steps of at most 1/120 s. If it touches
 * nothing, the simulation's own end of the frame stands. If it touches something, Rapier's place for it stands, and
 * the change its contacts made to its velocity and spin is added to the simulation's; each thing it touched is
 * reported with the point, the push's direction and how fast it closed along it there. Another vehicle in the world
 * sits where its own last frame left it, going as it went; touched, it is put back, and the change to its velocity
 * and the blow wait for its own next frame. The same inputs give the same outputs.
 */

/** Where a vehicle is (m) and its heading (rad, from +x toward −z). */
export interface ContactPose {
  x: number;
  z: number;
  heading: number;
}

/** How a vehicle moves in its own frame: along its heading (m/s), sideways at its centre of mass (m/s, + left), its yaw (rad/s, + left). */
export interface ContactMotion {
  speed: number;
  side: number;
  yaw: number;
}

/** A vehicle's body for contacts: its footprint, its laden mass (kg), and how far its centre of mass sits ahead of its middle (m). */
export interface ContactShape {
  footprint: Footprint;
  mass: number;
  centreAhead?: number;
}

/** A frame of one vehicle's motion for the contact world. */
export interface ContactMove {
  /** Where it was as the frame began, and where its own simulation has it at the frame's end. */
  from: ContactPose;
  to: ContactPose;
  /** How it moves at the frame's end (its own simulation's). */
  motion: ContactMotion;
  /** The frame's length (s). */
  total: number;
  shape: ContactShape;
  /** The world's solid things (people are left out of the contact world). */
  obstacles: readonly Obstacle[];
}

/** What a vehicle met: one of the world's obstacles, or another vehicle (its id and laden mass, kg). */
export type ContactWith =
  | { kind: 'obstacle'; obstacle: Obstacle }
  | { kind: 'vehicle'; id: string; mass: number; at: ContactPose };

/** One thing touched in a frame: where (m), the push on the vehicle (a unit vector), how fast it closed there (m/s). */
export interface ContactHit {
  with: ContactWith;
  point: { x: number; z: number };
  normal: { nx: number; nz: number };
  into: number;
}

/** A frame's contacts: whether it touched anything, where it ends the frame, how it then moves, what it met. */
export interface ContactResult {
  touched: boolean;
  pose: ContactPose;
  motion: ContactMotion;
  hits: ContactHit[];
}

/** The steps' longest (s). */
export const CONTACT_STEP = 1 / 120;
/**
 * Steel on steel or on stone: it crumples, sliding along with some drag. The crumpled body gives nothing back, so a
 * wrecked car stays against what it hit (its stalled engine and its clutch out would let it roll back off it).
 */
const FRICTION = 0.3;
const RESTITUTION = 0;
/** Every collider's half height (m) and its middle's height: all of them overlap up the vertical. */
const OBSTACLE_HALF_HEIGHT = 5;
/** Past its reach and the frame's way, anything nearer than this (m) is stepped against. */
const NEAR = 0.5;
/** The solver's inner passes a step. */
const SOLVER_PASSES = 4;
/** A solver contact this close (m) or closer is touching (Rapier also keeps speculative ones a little apart). */
const TOUCHING = 0.01;

interface Vec {
  x: number;
  z: number;
}

/** A vehicle's body in the world, and what it last was: its pose and velocity, and what waits for its next frame. */
interface Entry {
  body: RigidBody;
  collider: Collider;
  footprint: Footprint;
  mass: number;
  centreAhead: number;
  pose: ContactPose;
  velocity: Vec;
  spin: number;
  pending: { velocity: Vec; spin: number; hits: ContactHit[] };
  /** What it touched at the last look (colliders' handles). */
  touching: Set<number>;
  /** The blows it is still against (by collider): the push's way and the most it may come off it at (m/s). */
  blows: Map<number, { normal: { nx: number; nz: number }; most: number }>;
  /** Its outline's furthest point from its middle (m). */
  reach: number;
}

type Owner =
  | { kind: 'obstacle'; obstacle: Obstacle }
  | { kind: 'vehicle'; id: string };

const rotationOf = (heading: number) => ({
  x: 0,
  y: Math.sin(heading / 2),
  z: 0,
  w: Math.cos(heading / 2),
});
const headingOf = (q: { y: number; w: number }) => 2 * Math.atan2(q.y, q.w);
/** A point of its frame (along, across to the right) in the world. */
const toWorld = (pose: ContactPose, along: number, across: number): Vec => {
  const c = Math.cos(pose.heading);
  const s = Math.sin(pose.heading);
  return {
    x: pose.x + along * c + across * s,
    z: pose.z - along * s + across * c,
  };
};
const velocityOf = (heading: number, motion: ContactMotion): Vec => {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return {
    x: motion.speed * c - motion.side * s,
    z: -motion.speed * s - motion.side * c,
  };
};
const motionOf = (
  heading: number,
  velocity: Vec,
  yaw: number,
): ContactMotion => {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return {
    speed: velocity.x * c - velocity.z * s,
    side: -(velocity.x * s + velocity.z * c),
    yaw,
  };
};
/** An angle's difference wrapped to −π..π. */
const turned = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** A point's velocity on a body turning at `spin` about the vertical (y up) through `centre`. */
const pointVelocity = (
  velocity: Vec,
  spin: number,
  centre: Vec,
  point: Vec,
): Vec => ({
  x: velocity.x + spin * (point.z - centre.z),
  z: velocity.z - spin * (point.x - centre.x),
});

const sameObstacle = (a: Obstacle, b: Obstacle) =>
  a.kind === b.kind &&
  a.x === b.x &&
  a.z === b.z &&
  a.radius === b.radius &&
  a.box?.minX === b.box?.minX &&
  a.box?.maxX === b.box?.maxX &&
  a.box?.minZ === b.box?.minZ &&
  a.box?.maxZ === b.box?.maxZ;

export class ContactWorld {
  private readonly world: World;
  private readonly vehicles = new Map<string, Entry>();
  private readonly owners = new Map<number, Owner>();
  private obstacles: readonly Obstacle[] = [];
  private fixed: Collider[] = [];

  constructor(private readonly rapier: Rapier) {
    this.world = new rapier.World({ x: 0, y: 0, z: 0 });
    // A few more of the solver's inner passes: with the default one, a square blow on a flat face comes back with a
    // sideways shove and a spin from the order its contacts are solved in.
    this.world.numInternalPgsIterations = SOLVER_PASSES;
  }

  /** A contact world if Rapier is ready (contact/rapier.ts), else nothing (vehicles strike with their circles). */
  static create(): ContactWorld | undefined {
    const rapier = rapierNow();
    return rapier ? new ContactWorld(rapier) : undefined;
  }

  /** The handle a vehicle moves through (its world's `contact`), by an id of its own in this world. */
  vehicle(id: string): ContactBody {
    return new ContactBody(this, id);
  }

  /** Takes a vehicle out of the world. */
  remove(id: string): void {
    const entry = this.vehicles.get(id);
    if (!entry) return;
    this.owners.delete(entry.collider.handle);
    this.world.removeRigidBody(entry.body);
    this.vehicles.delete(id);
  }

  /** Frees the world's memory (Rapier's WebAssembly); it cannot be used after. */
  free(): void {
    this.vehicles.clear();
    this.owners.clear();
    this.world.free();
  }

  /** One frame of a vehicle's motion against the world (see the module's comment). */
  move(id: string, move: ContactMove): ContactResult {
    this.syncObstacles(move.obstacles);
    const self = this.entry(id, move);
    const { pending } = self;
    self.pending = { velocity: { x: 0, z: 0 }, spin: 0, hits: [] };

    // The others where their last frames left them, going as they went.
    for (const [other, entry] of this.vehicles) {
      if (other === id) continue;
      this.place(entry, entry.pose, entry.velocity, entry.spin);
    }

    // It where the frame began, going as its own simulation took it over the frame (and as another's blow left it).
    const centre = (pose: ContactPose) => toWorld(pose, self.centreAhead, 0);
    const start = centre(move.from);
    const end = centre(move.to);
    const total = Math.max(move.total, 1e-6);
    const path = {
      x: (end.x - start.x) / total + pending.velocity.x,
      z: (end.z - start.z) / total + pending.velocity.z,
    };
    const pathSpin =
      turned(move.from.heading, move.to.heading) / total + pending.spin;
    this.place(self, move.from, path, pathSpin);

    // Nothing within reach over the frame, touching nothing and struck by nothing: its own simulation stands as it is.
    if (
      pending.hits.length === 0 &&
      self.touching.size === 0 &&
      !this.near(self, move, total)
    ) {
      const velocity = velocityOf(move.to.heading, move.motion);
      self.pose = move.to;
      self.velocity = {
        x: velocity.x + pending.velocity.x,
        z: velocity.z + pending.velocity.z,
      };
      self.spin = move.motion.yaw + pending.spin;
      this.place(self, self.pose, self.velocity, self.spin);
      return {
        touched: false,
        pose: self.pose,
        motion: motionOf(self.pose.heading, self.velocity, self.spin),
        hits: [],
      };
    }

    const steps = Math.max(1, Math.ceil(total / CONTACT_STEP - 1e-6));
    this.world.timestep = total / steps;
    // What it touches as each step begins (Rapier finds the contacts at a step's end, for the next step to solve).
    const contacted = new Set<number>();
    const touched = new Map<number, ContactHit>();
    this.touches(self, contacted, touched);
    for (let step = 0; step < steps; step += 1) {
      this.world.step();
      this.touches(self, contacted, touched);
    }

    const hits = [...pending.hits, ...touched.values()];
    let pose = move.to;
    let velocity = velocityOf(move.to.heading, move.motion);
    let spin = move.motion.yaw + pending.spin;
    velocity = {
      x: velocity.x + pending.velocity.x,
      z: velocity.z + pending.velocity.z,
    };
    if (contacted.size > 0) {
      const at = self.body.translation();
      pose = { x: at.x, z: at.z, heading: headingOf(self.body.rotation()) };
      const now = self.body.linvel();
      velocity = {
        x: velocity.x + now.x - path.x,
        z: velocity.z + now.z - path.z,
      };
      spin += self.body.angvel().y - pathSpin;
    }
    // Off a fixed thing it struck no faster than the crumpled body gives back: Rapier's push out of what it sank into
    // adds speed of its own (it rolled a wrecked car back off a wall at nearly 1 m/s), held to the blow's while it
    // touches. Another vehicle shares the blow's momentum instead (it is shoved off as it should be).
    for (const [handle, hit] of touched)
      if (hit.with.kind === 'obstacle')
        self.blows.set(handle, {
          normal: hit.normal,
          most: RESTITUTION * hit.into,
        });
    for (const handle of [...self.blows.keys()])
      if (!contacted.has(handle)) self.blows.delete(handle);
    for (const { normal, most } of self.blows.values()) {
      const away = velocity.x * normal.nx + velocity.z * normal.nz;
      if (away <= most) continue;
      velocity = {
        x: velocity.x - (away - most) * normal.nx,
        z: velocity.z - (away - most) * normal.nz,
      };
    }

    // The others it touched: the change to their velocity and the blow wait for their next frames; they go back.
    for (const [other, entry] of this.vehicles) {
      if (other === id) continue;
      const hit = touched.get(entry.collider.handle);
      if (contacted.has(entry.collider.handle)) {
        const now = entry.body.linvel();
        entry.pending.velocity.x += now.x - entry.velocity.x;
        entry.pending.velocity.z += now.z - entry.velocity.z;
        entry.pending.spin += entry.body.angvel().y - entry.spin;
        if (hit)
          entry.pending.hits.push({
            with: { kind: 'vehicle', id, mass: self.mass, at: pose },
            point: hit.point,
            normal: { nx: -hit.normal.nx, nz: -hit.normal.nz },
            into: hit.into,
          });
      }
      this.place(entry, entry.pose, entry.velocity, entry.spin);
    }

    self.pose = pose;
    self.velocity = velocity;
    self.spin = spin;
    this.place(self, pose, velocity, spin);
    return {
      touched: contacted.size > 0 || pending.hits.length > 0,
      pose,
      motion: motionOf(pose.heading, velocity, spin),
      hits,
    };
  }

  /**
   * Whether anything could be touched over the frame: an obstacle or another vehicle within its reach (its outline's
   * furthest point from its middle) of the frame's path, with a margin; another vehicle's own going counted too.
   */
  private near(self: Entry, move: ContactMove, total: number): boolean {
    const x = (move.from.x + move.to.x) / 2;
    const z = (move.from.z + move.to.z) / 2;
    const reach =
      self.reach +
      Math.hypot(move.to.x - move.from.x, move.to.z - move.from.z) / 2 +
      NEAR;
    for (const obstacle of this.obstacles) {
      if (obstacle.kind === 'person') continue;
      if (obstacle.box) {
        const { minX, maxX, minZ, maxZ } = obstacle.box;
        const dx = Math.max(minX - x, 0, x - maxX);
        const dz = Math.max(minZ - z, 0, z - maxZ);
        if (Math.hypot(dx, dz) <= reach) return true;
      } else if (
        obstacle.x !== undefined &&
        obstacle.z !== undefined &&
        Math.hypot(obstacle.x - x, obstacle.z - z) <=
          reach + (obstacle.radius ?? 0.2)
      )
        return true;
    }
    for (const entry of this.vehicles.values()) {
      if (entry === self) continue;
      const going = Math.hypot(entry.velocity.x, entry.velocity.z) * total;
      if (
        Math.hypot(entry.pose.x - x, entry.pose.z - z) <=
        reach + entry.reach + going
      )
        return true;
    }
    return false;
  }

  /** Its entry, made the first time and kept to its footprint and mass. */
  private entry(id: string, move: ContactMove): Entry {
    const centreAhead = move.shape.centreAhead ?? 0;
    let entry = this.vehicles.get(id);
    if (entry && entry.footprint !== move.shape.footprint) {
      this.remove(id);
      entry = undefined;
    }
    if (!entry) {
      const { rapier } = this;
      const body = this.world.createRigidBody(
        rapier.RigidBodyDesc.dynamic()
          .setTranslation(move.from.x, 0, move.from.z)
          .setRotation(rotationOf(move.from.heading))
          .enabledTranslations(true, false, true)
          .enabledRotations(false, true, false)
          .setCanSleep(false)
          .setCcdEnabled(true),
      );
      const collider = this.world.createCollider(
        this.hull(move.shape.footprint)
          .setDensity(0)
          .setFriction(FRICTION)
          .setRestitution(RESTITUTION),
        body,
      );
      entry = {
        body,
        collider,
        footprint: move.shape.footprint,
        mass: 0,
        centreAhead,
        pose: move.from,
        velocity: { x: 0, z: 0 },
        spin: 0,
        pending: { velocity: { x: 0, z: 0 }, spin: 0, hits: [] },
        touching: new Set(),
        blows: new Map(),
        reach: Math.max(
          ...move.shape.footprint.outline.map(([a, c]) => Math.hypot(a, c)),
        ),
      };
      this.vehicles.set(id, entry);
      this.owners.set(collider.handle, { kind: 'vehicle', id });
    }
    if (entry.mass !== move.shape.mass || entry.centreAhead !== centreAhead) {
      // Its yaw inertia as a uniform plate of its outline (rotations about the other axes are locked).
      const inertia =
        move.shape.mass * footprintPlate(move.shape.footprint).gyration2;
      entry.body.setAdditionalMassProperties(
        move.shape.mass,
        { x: centreAhead, y: 0, z: 0 },
        { x: inertia, y: inertia, z: inertia },
        { x: 0, y: 0, z: 0, w: 1 },
        true,
      );
      entry.mass = move.shape.mass;
      entry.centreAhead = centreAhead;
    }
    return entry;
  }

  /** Its footprint's outline from just off the ground to its roof, as a convex hull in its frame (x along, z across). */
  private hull(footprint: Footprint) {
    const points = new Float32Array(footprint.outline.length * 6);
    footprint.outline.forEach(([along, across], k) => {
      points.set(
        [along, 0.05, across, along, footprint.bands.roof, across],
        k * 6,
      );
    });
    const desc = this.rapier.ColliderDesc.convexHull(points);
    if (!desc) throw new Error('a footprint with no area');
    return desc;
  }

  /** The obstacles as fixed colliders, rebuilt only when the list changed; people left out. */
  private syncObstacles(obstacles: readonly Obstacle[]): void {
    if (
      obstacles === this.obstacles ||
      (obstacles.length === this.obstacles.length &&
        obstacles.every((each, k) => {
          const was = this.obstacles[k];
          return was !== undefined && sameObstacle(each, was);
        }))
    ) {
      this.obstacles = obstacles;
      return;
    }
    for (const collider of this.fixed) {
      this.owners.delete(collider.handle);
      this.world.removeCollider(collider, false);
    }
    this.fixed = [];
    this.obstacles = obstacles;
    const { ColliderDesc } = this.rapier;
    for (const obstacle of obstacles) {
      if (obstacle.kind === 'person') continue;
      let desc;
      if (obstacle.box) {
        const { minX, maxX, minZ, maxZ } = obstacle.box;
        desc = ColliderDesc.cuboid(
          (maxX - minX) / 2,
          OBSTACLE_HALF_HEIGHT,
          (maxZ - minZ) / 2,
        ).setTranslation(
          (minX + maxX) / 2,
          OBSTACLE_HALF_HEIGHT,
          (minZ + maxZ) / 2,
        );
      } else if (obstacle.x !== undefined && obstacle.z !== undefined) {
        desc = ColliderDesc.cylinder(
          OBSTACLE_HALF_HEIGHT,
          obstacle.radius ?? 0.2,
        ).setTranslation(obstacle.x, OBSTACLE_HALF_HEIGHT, obstacle.z);
      } else continue;
      const collider = this.world.createCollider(
        desc.setFriction(FRICTION).setRestitution(RESTITUTION),
      );
      this.fixed.push(collider);
      this.owners.set(collider.handle, { kind: 'obstacle', obstacle });
    }
  }

  /** A body set where it is and going as it goes (its velocity that of its centre of mass). */
  private place(
    entry: Entry,
    pose: ContactPose,
    velocity: Vec,
    spin: number,
  ): void {
    entry.body.setTranslation({ x: pose.x, y: 0, z: pose.z }, true);
    entry.body.setRotation(rotationOf(pose.heading), true);
    entry.body.setLinvel({ x: velocity.x, y: 0, z: velocity.z }, true);
    entry.body.setAngvel({ x: 0, y: spin, z: 0 }, true);
  }

  /** A vehicle's velocity, spin and centre of mass now. */
  private going(entry: Entry): { velocity: Vec; spin: number; centre: Vec } {
    const v = entry.body.linvel();
    const c = entry.body.worldCom();
    return {
      velocity: { x: v.x, z: v.z },
      spin: entry.body.angvel().y,
      centre: { x: c.x, z: c.z },
    };
  }

  /**
   * What `self` touches now (`contacted` gathers them over the frame); a touch not there at the last look is a new
   * one, kept in `touched` with how fast it is closing there now (before the step that solves it). Each vehicle keeps
   * what it touched at the last look, the other vehicle's side too, so one meeting is reported once.
   */
  private touches(
    self: Entry,
    contacted: Set<number>,
    touched: Map<number, ContactHit>,
  ): void {
    const mine = this.going(self);
    const now = new Set<number>();
    this.world.contactPairsWith(self.collider, (other) => {
      const handle = other.handle;
      const owner = this.owners.get(handle);
      if (!owner) return;
      this.world.contactPair(self.collider, other, (manifold, flipped) => {
        let x = 0;
        let z = 0;
        let count = 0;
        for (let k = 0; k < manifold.numSolverContacts(); k += 1) {
          if (manifold.solverContactDist(k) > TOUCHING) continue;
          const point = manifold.solverContactPoint(k);
          x += point.x;
          z += point.z;
          count += 1;
        }
        if (count === 0 || now.has(handle)) return;
        now.add(handle);
        contacted.add(handle);
        if (self.touching.has(handle) || touched.has(handle)) return;
        const point = { x: x / count, z: z / count };
        // The manifold's normal points from its first collider to its second: the push on `self` is away from the other.
        const n = manifold.normal();
        const sign = flipped ? 1 : -1;
        const length = Math.hypot(n.x, n.z) || 1;
        const normal = {
          nx: (sign * n.x) / length,
          nz: (sign * n.z) / length,
        };
        const own = pointVelocity(mine.velocity, mine.spin, mine.centre, point);
        let met: ContactWith;
        let their = { x: 0, z: 0 };
        if (owner.kind === 'obstacle')
          met = { kind: 'obstacle', obstacle: owner.obstacle };
        else {
          const entry = this.vehicles.get(owner.id);
          if (!entry) return;
          const theirs = this.going(entry);
          their = pointVelocity(
            theirs.velocity,
            theirs.spin,
            theirs.centre,
            point,
          );
          met = {
            kind: 'vehicle',
            id: owner.id,
            mass: entry.mass,
            at: entry.pose,
          };
        }
        const into = -(
          (own.x - their.x) * normal.nx +
          (own.z - their.z) * normal.nz
        );
        touched.set(handle, {
          with: met,
          point,
          normal,
          into: Math.max(0, into),
        });
      });
    });
    // The other vehicles' side of it.
    for (const entry of this.vehicles.values()) {
      if (entry === self) continue;
      if (now.has(entry.collider.handle))
        entry.touching.add(self.collider.handle);
      else entry.touching.delete(self.collider.handle);
    }
    self.touching = now;
  }
}

/** One vehicle's handle in a contact world: what its world's `contact` carries. */
export class ContactBody {
  constructor(
    readonly world: ContactWorld,
    readonly id: string,
  ) {}

  move(move: ContactMove): ContactResult {
    return this.world.move(this.id, move);
  }

  remove(): void {
    this.world.remove(this.id);
  }
}
