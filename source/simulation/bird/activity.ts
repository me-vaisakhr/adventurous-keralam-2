/**
 * One step of a bird's life: it senses what is coming from its eyes and ears (seen through what is between, heard
 * through walls), picks the most pressing thing to do (flee, shelter from heavy rain, go to roost, watch, preen,
 * forage by its species' add-on) and does it with the shared parts (flight round and over things, walking that never
 * goes into a body or a wall), then every bird is eased out of every other's way. Plain state in, plain state out:
 * the server can step the same birds.
 */

import { dayPhase } from './day.js';
import { stepFlight } from './flight.js';
import { stepWalk } from './ground.js';
import { choosePerch } from './perch.js';
import { senseThreat } from './senses.js';
import { eyeOf, inView, visibility } from './sight.js';
import { bodyRadius, groundOpen, insideSomething, separate } from './space.js';
import { birdRandom, type Bird, type BirdSpec, type BirdSpot, type BirdWorld } from './types.js';

export const ACTIVITY = {
  /** How far it flees (m; less if the way is shut, down to `fleeShortest`) and how long its fear takes to fade (s). */
  fleeDistance: 25,
  fleeShortest: 5,
  calmSeconds: 30,
  /** Rain heavier than this is sheltered from. */
  heavyRain: 0.5,
  /** Its preening spell (s) and the chance a minute it stops to preen. */
  preenSeconds: 8,
  preenPerMinute: 0.15,
  /** Less of a thing than this showing, it is not seen. */
  glimpse: 0.3,
  /** Slower than this (m/s) a threat is standing still; watched this long (s), a still one is got used to. */
  still: 0.3,
  getUsed: 6,
} as const;

export function newBird(id: string, spec: BirdSpec, at: BirdSpot & { heading?: number }, seed: number): Bird {
  return {
    id,
    species: spec.id,
    x: at.x,
    y: 0,
    z: at.z,
    heading: at.heading ?? 0,
    speed: 0,
    climb: 0,
    mode: 'ground',
    activity: 'forage',
    pose: 'stand',
    phase: 0,
    until: 0,
    wingClock: 0,
    fear: 0,
    eaten: 0,
    avoid: 0,
    seed,
  };
}

function random(bird: Bird): number {
  const [value, next] = birdRandom(bird.seed);
  bird.seed = next;
  return value;
}

/** The nearest spot to `spot` it could stand on, searching rings 0.5 m apart out to `within` m; undefined if none. */
function clearSpot(spot: BirdSpot, spec: BirdSpec, world: BirdWorld, within = 10): BirdSpot | undefined {
  const r = bodyRadius(spec);
  const ok = (x: number, z: number) => world.open(x, z) && world.water(x, z) <= spec.ground.wades && !insideSomething(x, 0.05, z, r, world);
  if (ok(spot.x, spot.z)) return spot;
  for (let ring = 0.5; ring <= within; ring += 0.5)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const x = spot.x + Math.cos(a) * ring;
      const z = spot.z + Math.sin(a) * ring;
      if (ok(x, z)) return { x, z };
    }
  return undefined;
}

/** Steps every bird, then eases them out of each other's way. `specs` maps a bird's `species` to its definition. */
export function stepBirds(
  birds: readonly Bird[],
  specs: ReadonlyMap<string, BirdSpec>,
  world: BirdWorld,
  dt: number,
): void {
  const taken = new Set<string>();
  for (const bird of birds) if (bird.perch) taken.add(bird.perch);
  for (const bird of birds) {
    const spec = specs.get(bird.species);
    if (spec) stepBird(bird, spec, world, taken, dt);
  }
  separate(birds, specs, world);
}

function stepBird(bird: Bird, spec: BirdSpec, world: BirdWorld, taken: Set<string>, dt: number): void {
  bird.fear = Math.max(0, bird.fear - dt / ACTIVITY.calmSeconds);
  const eye = eyeOf(bird, spec);
  const sensed = senseThreat(eye, spec.senses, world.threats, world.objects);
  const groundAt = (x: number, z: number) => world.ground?.(x, z) ?? 0;
  const fly = (target: { x: number; y: number; z: number }, onPerch: boolean, ignore?: string) =>
    stepFlight(bird, spec, target, onPerch, dt, world.objects, ignore, groundAt);
  const sees = (point: { x: number; y: number; z: number }) =>
    inView(eye, spec.senses.fov, point.x, point.z) && visibility(eye, point, world.objects) >= ACTIVITY.glimpse;

  // Already fleeing: fly on to where it chose.
  if (bird.activity === 'flee' && bird.target) {
    if (fly(bird.target, false)) {
      bird.activity = 'forage';
      bird.target = undefined;
    }
    return;
  }
  if (sensed.state === 'flush' && sensed.threat) {
    const threat = sensed.threat;
    const away = Math.atan2(-(bird.z - threat.z), bird.x - threat.x);
    bird.activity = 'flee';
    bird.watching = threat.id;
    bird.fear = 1;
    if (bird.perch) taken.delete(bird.perch);
    bird.perch = undefined;
    bird.riding = undefined;
    // As far as it can go that way, up to its flight distance, onto ground it can stand on (not off the edge of the
    // world or into the wall); straight up and back down where it was if nothing that way will do.
    let spot: BirdSpot = { x: bird.x, z: bird.z };
    for (let d = ACTIVITY.fleeDistance; d >= ACTIVITY.fleeShortest; d -= 2.5) {
      const tried = clearSpot({ x: bird.x + Math.cos(away) * d, z: bird.z - Math.sin(away) * d }, spec, world, 2);
      if (tried) {
        spot = tried;
        break;
      }
    }
    bird.target = { x: spot.x, y: groundAt(spot.x, spot.z), z: spot.z };
    fly(bird.target, false);
    return;
  }

  // Roosting time: to the roost (remembered, not looked for), and asleep there.
  if (dayPhase(spec, world.hour) === 'roost') {
    bird.activity = 'roost';
    if (bird.mode === 'perched' && bird.perch && bird.riding === undefined) {
      bird.pose = 'sleep';
      bird.speed = 0;
      return;
    }
    bird.riding = undefined;
    const roost =
      (bird.perch ? world.perches.find((p) => p.id === bird.perch && p.kind === 'roost') : undefined) ??
      choosePerch(bird, spec, world.perches, taken, ['roost']);
    if (!roost) {
      bird.pose = 'sleep';
      return;
    }
    bird.perch = roost.id;
    taken.add(roost.id);
    bird.target = { x: roost.x, y: roost.y, z: roost.z };
    if (fly(bird.target, true, roost.object)) bird.target = undefined;
    return;
  }
  // Morning: down off the roost.
  if (bird.activity === 'roost') {
    if (bird.perch) taken.delete(bird.perch);
    bird.perch = undefined;
    const grazer = world.grazers[0];
    const near = grazer ? { x: grazer.x + 2, z: grazer.z } : { x: bird.x + 3, z: bird.z };
    const spot = clearSpot(near, spec, world) ?? { x: bird.x, z: bird.z };
    bird.target = { x: spot.x, y: groundAt(spot.x, spot.z), z: spot.z };
    bird.activity = 'travel';
  }
  if (bird.activity === 'travel' && bird.target) {
    if (fly(bird.target, false)) {
      bird.activity = 'forage';
      bird.target = undefined;
    }
    return;
  }

  // Heavy rain: hunched where it stands, or under cover it can see.
  if (world.rain > ACTIVITY.heavyRain && bird.mode !== 'air') {
    bird.activity = 'shelter';
    bird.speed = 0;
    if (spec.day.rain === 'hunch') {
      bird.pose = 'hunch';
      return;
    }
    const seen = world.perches.filter((p) => sees(p));
    const cover = choosePerch(bird, spec, seen, taken, ['branch']);
    if (cover && bird.perch !== cover.id) {
      bird.perch = cover.id;
      taken.add(cover.id);
    }
    if (cover && bird.mode !== 'perched') fly({ x: cover.x, y: cover.y, z: cover.z }, true, cover.object);
    else bird.pose = 'hunch';
    return;
  }

  // Watching something seen, or listening toward something heard; a still one it gets used to after a while.
  const still = sensed.threat ? Math.hypot(sensed.threat.vx, sensed.threat.vz) < ACTIVITY.still : false;
  if (sensed.threat && sensed.threat.id === bird.calmWith && !still) bird.calmWith = undefined;
  const usedTo = sensed.threat !== undefined && sensed.threat.id === bird.calmWith && still;
  if (sensed.state === 'alert' && sensed.threat && !usedTo) {
    if (bird.watching !== sensed.threat.id || bird.activity !== 'alert') bird.watchFrom = world.clock;
    if (still && world.clock - (bird.watchFrom ?? world.clock) > ACTIVITY.getUsed) bird.calmWith = sensed.threat.id;
    bird.activity = 'alert';
    bird.watching = sensed.threat.id;
    if (bird.riding === undefined) bird.speed = 0;
    bird.pose = 'alert';
    bird.heading = Math.atan2(-(sensed.threat.z - bird.z), sensed.threat.x - bird.x);
    return;
  }
  bird.watching = undefined;

  // A preening spell now and then.
  if (bird.activity === 'preen' && world.clock < bird.until) {
    bird.pose = 'preen';
    bird.speed = 0;
    return;
  }
  if (bird.activity !== 'preen' && bird.riding === undefined && random(bird) < (ACTIVITY.preenPerMinute * dt) / 60) {
    bird.activity = 'preen';
    bird.until = world.clock + ACTIVITY.preenSeconds;
    bird.pose = 'preen';
    return;
  }

  bird.activity = 'forage';
  const open = groundOpen(spec, world);
  spec.addon.forage({
    bird,
    spec,
    world,
    dt,
    walkTo: (spot, pace) => stepWalk(bird, spec, spot, pace, open, dt, groundAt),
    flyTo: (spot, perch) =>
      perch
        ? fly({ x: perch.x, y: perch.y, z: perch.z }, true, perch.object)
        : fly(clearLanding(spot, open, groundAt), false),
    sees,
    seesAround: (point) => visibility(eye, point, world.objects) >= ACTIVITY.glimpse,
    random: () => random(bird),
  });
}

/** Where it comes down for a spot on the ground: the spot, or (a hen, a dog, a wall there) the nearest clear ground
 * round it, out to 1.5 m; the spot itself if there is none (it walks clear once down). */
function clearLanding(
  spot: BirdSpot,
  open: (x: number, z: number) => boolean,
  groundAt: (x: number, z: number) => number,
): { x: number; y: number; z: number } {
  if (open(spot.x, spot.z)) return { x: spot.x, y: groundAt(spot.x, spot.z), z: spot.z };
  for (let d = 0.15; d <= 1.5; d += 0.15)
    for (let k = 0; k < 12; k++) {
      const x = spot.x + Math.cos((k / 12) * Math.PI * 2) * d;
      const z = spot.z + Math.sin((k / 12) * Math.PI * 2) * d;
      if (open(x, z)) return { x, y: groundAt(x, z), z };
    }
  return { x: spot.x, y: groundAt(spot.x, spot.z), z: spot.z };
}
