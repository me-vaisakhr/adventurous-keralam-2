// packages/simulation/src/bus/bus-driver.ts
import { BUS_IDLE, type Bus, type BusControls } from '../bus.js';
import type { BusChassis, BusGear } from '../vehicle/specs/bus.js';
import { BUS_VARIANTS } from '../vehicle/specs/bus.js';
import { busChassis } from '../vehicle/specs/bus-models.js';
import { RPM, clamp } from '../vehicle/units.js';
import { aheadOf, alongOf, roadEnd, type RouteMap } from './route.js';
import { WINDOW } from './service.js';

/**
 * The bus's driver at the wheel (design §2): he starts it (the key held until it picks up), follows the road at a
 * steady pace, slows for the bends, picks his gear for the pace the road ahead wants and holds it, the clutch his own
 * (no automatic clutch: a bus driver works his pedal), and waits with the handbrake on when told. Pure: his state in,
 * his state and the controls out. Told where to stop (metres along the road, the service's word), he eases in and
 * rests there as he waits; past it beyond the stop's window he drives on (he does not back up). With nowhere to stop
 * on an open road he stops at its end and waits.
 */

export interface BusRoute {
  /** The road's line (m, the world's x and z), in driving order; `loop` joins the last to the first. */
  points: readonly { x: number; z: number }[];
  loop: boolean;
  /** His pace on the straight (km/h). */
  cruise: number;
}

export interface BusDriver {
  /** Waiting (stopped, handbrake on, engine idling). */
  wait: boolean;
  /**
   * The point of the route he is nearest (a hint for the search), the gear he has in, a change under way (s left), how
   * long since his last change (s).
   */
  near: number;
  /** The road's leg he was last found on (`alongOf`'s hint), kept every frame he has the road's map. */
  leg: number;
  gear: BusGear;
  shifting: number;
  inGear: number;
}

export const newBusDriver = (): BusDriver => ({
  wait: false,
  near: 0,
  leg: 0,
  gear: 'N',
  shifting: 0,
  inGear: 0,
});

/** How far ahead he looks to steer (m), at least and per m/s. */
const LOOK = { least: 5, perSpeed: 0.5 };
/** A change takes him this long (s): clutch down, lever across, clutch up. */
const SHIFT = 0.9;
/** He lets the starter go once the engine turns at this share of its idle (caught at a crawl, it would die again). */
const CAUGHT = 0.75;
/** His foot on the accelerator as he holds the key: enough that, just caught, it picks up before it can stall. */
const START_THROTTLE = 0.5;
/**
 * His gears, by the revs the road turns the engine at (not the engine's own, which sag with the clutch down): up once
 * the next gear would turn it past `up` at the pace he wants, down once this one turns it under `down` there (a band
 * between, so a change never hunts him back), and down only if the lower gear turns it under `downMost` × redline now.
 * He holds a gear `hold` s, unless it is about to stall (under `stall` × idle) or over-rev (past `rev` × redline).
 */
const GEARING = {
  up: 1300,
  down: 1200,
  downMost: 0.85,
  hold: 3,
  stall: 1.2,
  rev: 0.95,
} as const;
/** The road he chooses his gear for: the pace wanted over the next this many metres, looked at every `every` m. */
const GEAR_LOOK = { metres: 30, every: 10 } as const;
/** He slows for a bend to keep its sideways pull under this (m/s²). */
const BEND_PULL = 1.6;
const ORDER: readonly BusGear[] = ['1', '2', '3', '4', '5'];
/**
 * Coming to a stop: he eases in at `ease` m/s² (real drivers do; the passengers stand), and is there within `rest` m
 * (or once past it, or at rest within `close` m), when he brakes to rest and waits. His brake pedal stops the bus at
 * about `pedal` m/s² a unit; within `margin` m/s under the pace that stops him there he coasts (no hopping between
 * the pedals).
 */
const STOPPING = {
  ease: 1,
  rest: 0.15,
  close: 0.4,
  pedal: 6,
  margin: 1.5,
} as const;

/** The nearest point of the route to (x, z), searching about the last one. */
function nearest(route: BusRoute, x: number, z: number, from: number): number {
  const n = route.points.length;
  let best = from;
  let bestD = Infinity;
  for (let k = -20; k <= 40; k += 1) {
    const i = route.loop
      ? (((from + k) % n) + n) % n
      : clamp(from + k, 0, n - 1);
    const p = route.points[i];
    if (!p) continue;
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** How far (m) `at` is from the segment a to b. */
function segmentGap(
  a: { x: number; z: number },
  b: { x: number; z: number },
  at: { x: number; z: number },
): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const s = clamp(
    ((at.x - a.x) * dx + (at.z - a.z) * dz) / Math.max(dx * dx + dz * dz, 1e-9),
    0,
    1,
  );
  return Math.hypot(a.x + dx * s - at.x, a.z + dz * s - at.z);
}

/** The point `metres` on along the route from point `i`. */
function ahead(
  route: BusRoute,
  i: number,
  metres: number,
): { x: number; z: number } {
  const n = route.points.length;
  let left = metres;
  let k = i;
  let at = route.points[i] ?? { x: 0, z: 0 };
  while (left > 0) {
    const j = route.loop ? (k + 1) % n : Math.min(k + 1, n - 1);
    const next = route.points[j];
    if (!next || j === k) break;
    const step = Math.hypot(next.x - at.x, next.z - at.z);
    if (step >= left) {
      const s = left / step;
      return { x: at.x + (next.x - at.x) * s, z: at.z + (next.z - at.z) * s };
    }
    left -= step;
    at = next;
    k = j;
  }
  return at;
}

/** The index of the route's point about `metres` on from point `i`. */
function indexAhead(route: BusRoute, i: number, metres: number): number {
  const n = route.points.length;
  let left = metres;
  let k = i;
  while (left > 0) {
    const j = route.loop ? (k + 1) % n : Math.min(k + 1, n - 1);
    const a = route.points[k];
    const b = route.points[j];
    if (!a || !b || j === k) break;
    left -= Math.hypot(b.x - a.x, b.z - a.z);
    k = j;
  }
  return k;
}

/** How far (m) (x, z) is from the route's leg i to i + 1 (none past an open road's ends). */
function legGap(
  route: BusRoute,
  i: number,
  at: { x: number; z: number },
): number {
  const n = route.points.length;
  const a = route.points[route.loop ? (i + n) % n : i];
  const b = route.points[route.loop ? (i + 1 + n) % n : i + 1];
  return a && b ? segmentGap(a, b, at) : Infinity;
}

/** The bend's curvature (1/m) over the next stretch: the turn between two chords. */
function bendAhead(route: BusRoute, i: number, metres: number): number {
  const a = route.points[i] ?? { x: 0, z: 0 };
  const b = ahead(route, i, metres / 2);
  const c = ahead(route, i, metres);
  const h1 = Math.atan2(b.z - a.z, b.x - a.x);
  const h2 = Math.atan2(c.z - b.z, c.x - b.x);
  const turn = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
  return turn / Math.max(1, metres / 2);
}

/** His pace at point `i` (m/s): the cruise, less for the bend there (v² κ ≤ BEND_PULL). */
function paceAt(route: BusRoute, i: number): number {
  const bend = bendAhead(route, i, 25);
  return Math.min(
    route.cruise / 3.6,
    Math.sqrt(BEND_PULL / Math.max(bend, 1e-4)),
  );
}

export function driveRoute(
  driver: BusDriver,
  bus: Bus,
  route: BusRoute,
  seconds: number,
  service?: { map: RouteMap; along: number | undefined },
): { driver: BusDriver; controls: BusControls; offLine: number } {
  return driveHeavyRoute(
    driver,
    bus,
    {
      chassis: busChassis(bus.model),
      wheelbase: BUS_VARIANTS[bus.model].wheelbase,
    },
    route,
    seconds,
    service,
  );
}

/** What of a heavy diesel's figures he drives by: its drivetrain and lock, and its wheelbase (m). */
export interface HeavyBuild {
  chassis: Pick<
    BusChassis,
    'engine' | 'curve' | 'gears' | 'axle' | 'tyre' | 'lock'
  >;
  wheelbase: number;
}

/**
 * The same driver at the wheel of any heavy diesel with the bus's gears (the bus on its chassis; the lorry on the
 * Tata 1210 the private bus shares): `driveRoute` for that build.
 */
export function driveHeavyRoute(
  driver: BusDriver,
  bus: Pick<Bus, 'x' | 'z' | 'heading' | 'speed' | 'engine' | 'engineSpin'>,
  build: HeavyBuild,
  route: BusRoute,
  seconds: number,
  service?: { map: RouteMap; along: number | undefined },
): { driver: BusDriver; controls: BusControls; offLine: number } {
  const { chassis, wheelbase } = build;
  const near = nearest(route, bus.x, bus.z, driver.near);
  const p = route.points[near] ?? { x: bus.x, z: bus.z };
  const offLine = Math.min(
    legGap(route, near - 1, bus),
    legGap(route, near, bus),
    Math.hypot(p.x - bus.x, p.z - bus.z),
  );
  // Where he is to stop, how far on (m; negative once past): the service's place, unless past it beyond the stop's
  // window on an open road (on a loop, past it further is a lap on), when an open road's end; nowhere, Infinity.
  const found = service && alongOf(service.map, bus.x, bus.z, driver.leg);
  let left = Infinity;
  if (service && found) {
    const { map } = service;
    const ahead =
      service.along === undefined
        ? -Infinity
        : aheadOf(map, found.along, service.along);
    const toStop =
      map.route.loop && ahead > map.length - WINDOW.past
        ? ahead - map.length
        : ahead;
    const end = roadEnd(map);
    if (toStop >= -WINDOW.past) left = toStop;
    else if (end !== undefined) left = end - found.along;
  }
  const there =
    left < STOPPING.rest ||
    (left < STOPPING.close && Math.abs(bus.speed) < 0.05);
  const next: BusDriver = {
    ...driver,
    near,
    leg: found ? found.leg : driver.leg,
    shifting: Math.max(0, driver.shifting - seconds),
    inGear: driver.inGear + seconds,
  };
  const rpm = bus.engineSpin * RPM;
  // Not running, or just caught and not yet picked up: the key held to start, his foot a little on the accelerator
  // (and nothing else). Let go at a crawl (about 200 rpm), the 1210 dies again.
  if (bus.engine !== 'running' || rpm < CAUGHT * chassis.engine.idle) {
    const seized = bus.engine === 'seized';
    return {
      driver: { ...next, gear: 'N' },
      controls: {
        ...BUS_IDLE,
        key: seized ? 'off' : 'start',
        throttle: seized ? 0 : START_THROTTLE,
      },
      offLine,
    };
  }
  // Steering: pure pursuit on a point ahead (the bicycle model: turn = atan(2 L sin α / d)), from the rear axle. There
  // the bus goes the way it heads, and an arc to a point on the line keeps to the line round a bend. From the
  // wheelbase's middle (`bus.x`, `bus.z`), which in a bend goes a little outward of the way it heads, he steered into
  // every bend by that much more and ran his middle about 0.8 m inside its line: at a stop on a bend, the bus's side
  // came over the kerb where the hailers stand.
  const look = LOOK.least + LOOK.perSpeed * Math.abs(bus.speed);
  // Heading 0 along +x, + toward -z (bus.ts's frame): forward is (cos, −sin).
  const rear = {
    x: bus.x - (Math.cos(bus.heading) * wheelbase) / 2,
    z: bus.z + (Math.sin(bus.heading) * wheelbase) / 2,
  };
  const aim = ahead(
    route,
    nearest(route, rear.x, rear.z, near),
    look + wheelbase / 2,
  );
  const bearing = Math.atan2(-(aim.z - rear.z), aim.x - rear.x);
  const alpha = Math.atan2(
    Math.sin(bearing - bus.heading),
    Math.cos(bearing - bus.heading),
  );
  const steer = clamp(
    Math.atan(
      (2 * wheelbase * Math.sin(alpha)) /
        Math.max(Math.hypot(aim.x - rear.x, aim.z - rear.z), 1),
    ),
    -chassis.lock,
    chassis.lock,
  );
  // Pace: the bend's here, or the stop's (none while waiting); for his gear, the slowest the road wants over the next
  // stretch.
  const waiting = next.wait || there;
  const ease = Math.sqrt(2 * STOPPING.ease * Math.max(0, left - STOPPING.rest));
  const bendPace = paceAt(route, near);
  const want = waiting ? 0 : Math.min(bendPace, ease);
  // Easing in to the stop: the stop's pace governs and he is at it or over (off the accelerator, he brakes for just the
  // slowing it needs; the margin keeps his foot from hopping between the pedals).
  const easing =
    !waiting && ease < bendPace && bus.speed > ease - STOPPING.margin;
  let coming = want;
  // The pace at each point looked at, worked out once a point (on long legs they are the same point).
  let looked = near;
  let lookedPace = bendPace;
  for (let d = GEAR_LOOK.every; d <= GEAR_LOOK.metres; d += GEAR_LOOK.every) {
    const i = indexAhead(route, near, d);
    if (i !== looked) {
      looked = i;
      lookedPace = paceAt(route, i);
    }
    coming = Math.min(coming, lookedPace);
  }
  // Gears: first from rest; then by the revs at that pace, held through a bend; neutral while waiting.
  let gear = next.gear === 'N' && want > 0 ? '1' : next.gear;
  if (waiting && Math.abs(bus.speed) < 0.3) gear = 'N';
  const k = ORDER.indexOf(gear);
  if (next.shifting === 0 && k >= 0) {
    const radius = chassis.tyre.diameter / 2;
    const revs = (g: BusGear | undefined, v: number) =>
      g ? (Math.abs(v) / radius) * chassis.gears[g] * chassis.axle * RPM : 0;
    const up = ORDER[k + 1];
    const down = ORDER[k - 1];
    const { idle } = chassis.engine;
    const { redline } = chassis.curve;
    const pace = Math.min(bus.speed, coming);
    const now = revs(gear, bus.speed);
    const free = next.inGear >= GEARING.hold;
    if (up && now > GEARING.rev * redline) gear = up;
    else if (down && now < GEARING.stall * idle) gear = down;
    else if (free && up && revs(up, pace) >= GEARING.up) gear = up;
    else if (
      free &&
      down &&
      revs(gear, pace) < GEARING.down &&
      revs(down, bus.speed) < GEARING.downMost * redline
    )
      gear = down;
  }
  if (gear !== next.gear) {
    next.shifting = SHIFT;
    next.inGear = 0;
  }
  next.gear = gear;
  const shifting = next.shifting > 0;
  const short = want - bus.speed;
  const throttle =
    shifting || easing || gear === 'N' ? 0 : clamp(short * 0.6, 0, 1);
  const needed =
    (bus.speed * bus.speed) / (2 * Math.max(left - STOPPING.rest, 0.05));
  const brake = easing
    ? bus.speed > ease
      ? clamp(needed / STOPPING.pedal, 0, 1)
      : 0
    : short < -0.8 || (waiting && bus.speed > 0.05)
      ? clamp(-short * 0.25 + (waiting ? 0.3 : 0), 0, 1)
      : 0;
  // His clutch: down through a change, and slipped up from rest in first; down as he comes to rest at a stop.
  const settling = Number.isFinite(left) && (easing || there) && bus.speed < 3;
  const pullingAway = gear === '1' && bus.speed < 2 && !settling;
  const clutch =
    shifting || settling
      ? 1
      : pullingAway
        ? clamp(1 - (rpm - chassis.engine.idle) / 500, 0, 1)
        : 0;
  return {
    driver: next,
    controls: {
      ...BUS_IDLE,
      key: 'on',
      gear,
      steer,
      throttle: pullingAway ? Math.max(throttle, 0.35) : throttle,
      brake,
      manualClutch: true,
      clutch: gear === 'N' ? 0 : clutch,
      handbrake: waiting && Math.abs(bus.speed) < 0.3,
    },
    offLine,
  };
}
