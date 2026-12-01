import { beforeAll, describe, expect, it } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../contact/rapier.test-support.js';
import { collide, crashRandom, doorBursts, type Collision } from '../crash.js';
import { isBroken, isOut } from '../glass.js';
import { ambassadorCrashBody, mk4SeatOut } from './ambassador-crash.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
} from './ambassador.js';
import type { Obstacle } from './obstacles.js';
import {
  AMBASSADOR_MK4,
  AMBASSADOR_MK4_SEATS,
  MK4_DOOR_LATCHES,
} from './specs/ambassador-mk4.js';

// The side blows and the head-on ones through the contact world (contact/world.ts).
beforeAll(rapierForTests);

// The driver sits front right; a blow from the right at 60 km/h, and one head-on at 70.
const SIDE: Collision = {
  speed: 60 / 3.6,
  along: -0.1,
  across: 0.8,
  height: 0.6,
  into: { along: 0, across: -1 },
  with: 'wall',
};
const AHEAD: Collision = {
  speed: 70 / 3.6,
  along: 2.2,
  across: 0,
  height: 0.6,
  into: { along: -1, across: 0 },
  with: 'wall',
};

/** A gentle blow from the right: hard enough to throw someone out of an open door, not to spring a latch. */
const SIDE_GENTLE: Collision = { ...SIDE, speed: 20 / 3.6 };

const thrown = (car: Ambassador, blow: Collision) => {
  const seats = AMBASSADOR_MK4_SEATS.map((seat) => mk4SeatOut(car, seat));
  return collide(ambassadorCrashBody(car, 1300), blow, seats, crashRandom(7))
    .occupants;
};

describe('the Mark 4: thrown out only by a way open to the seat', () => {
  it('a shut door holds them in, whatever else is open', () => {
    // A laminated windscreen: the head-on blow does not carry them through it (below).
    const car = withGlass('laminated');
    car.open = { ...car.open, bonnet: 1, boot: 1, 'door-rear-left': 1 };
    // A blow too gentle to spring the latches (a harder one bursts the struck side's doors, below).
    for (const blow of [SIDE_GENTLE, AHEAD])
      expect(
        thrown(car, blow)
          .slice(0, 2)
          .map((o) => o.thrown),
      ).toEqual([false, false]);
  });

  it("the driver's own door open: out of that side in a blow from the side", () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    car.open = { ...car.open, 'door-front-right': 1 };
    const [driver, front] = thrown(car, SIDE);
    expect(driver?.thrown).toBe(true);
    expect(driver?.how).toBe('thrown out of the open side');
    expect(front?.thrown).toBe(false);
  });

  it('the windscreen out: the front seats through it in a hard head-on blow, the back seats held', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    car.parts = {
      ...car.parts,
      'glass-front': { fitted: false, condition: 0 },
    };
    const people = thrown(car, AHEAD);
    expect(people.map((o) => o.thrown)).toEqual([true, true, false, false]);
    expect(people[0]?.how).toBe('thrown out through the windscreen');
    expect(thrown(car, SIDE_GENTLE).map((o) => o.thrown)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

/** A new car with its windscreen of this glass (the Workshop fits a laminated one). */
function withGlass(kind: 'toughened' | 'laminated'): Ambassador {
  const car = newAmbassador({ x: 0, z: 0, heading: 0 });
  const glass = car.damage.glass;
  return {
    ...car,
    damage: {
      ...car.damage,
      glass: { ...glass, windscreen: { ...glass.windscreen, kind } },
    },
  };
}

/** The car driven at `kmh` with all four aboard, the foot off, through the contact world: each frame. */
function strike(
  start: Ambassador,
  move: { heading?: number; speed?: number; sideSpeed?: number },
  obstacles: readonly Obstacle[],
  seconds = 1,
): Ambassador[] {
  const speed = move.speed ?? 0;
  let car: Ambassador = {
    ...start,
    heading: move.heading ?? 0,
    speed,
    sideSpeed: move.sideSpeed ?? 0,
    wheelSpin: speed / AMBASSADOR_MK4.wheelRadius,
  };
  const input = {
    ...IDLE_INPUT,
    key: 'on' as const,
    handbrake: false,
    seats: [true, true, true, true],
  };
  const world = {
    groundAt: () => 'tar' as const,
    wetness: 0,
    rain: 0,
    air: 28,
    obstacles,
    contact: contactForTests('car'),
  };
  const frames: Ambassador[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    car = stepAmbassador(car, input, 1 / 60, world);
    frames.push(car);
  }
  return frames;
}

const last = (frames: readonly Ambassador[]) => {
  const car = frames[frames.length - 1];
  if (!car) throw new Error('no frames');
  return car;
};
const events = (frames: readonly Ambassador[]) =>
  frames.flatMap((car) => car.events);
/** A wall along its right side (+z), 1 m off, and one across its way ahead, 3 m off its nose. */
const RIGHT_WALL: Obstacle = {
  kind: 'wall',
  box: { minX: -10, maxX: 10, minZ: 1.83, maxZ: 2.3 },
};
const WALL_AHEAD: Obstacle = {
  kind: 'wall',
  box: { minX: 5, maxX: 5.5, minZ: -10, maxZ: 10 },
};

describe("the Mark 4's doors burst open in a hard enough blow at them", () => {
  it('a latch springs only past its blow: the struck side at 50 km/h, not the far side, not head on at 60', () => {
    const blow: Collision = { ...SIDE, speed: 50 / 3.6 };
    const body = ambassadorCrashBody(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      1300,
    );
    const outcome = collide(body, blow, [], crashRandom(1));
    const burst = (b: Collision, deltaV: number, crush: number) =>
      Object.entries(MK4_DOOR_LATCHES)
        .filter(([, latch]) => doorBursts(latch, b, deltaV, crush))
        .map(([door]) => door)
        .sort();
    expect(burst(blow, outcome.deltaV, outcome.crush)).toEqual([
      'door-front-right',
      'door-rear-right',
    ]);
    const ahead: Collision = { ...AHEAD, speed: 60 / 3.6 };
    const headOn = collide(body, ahead, [], crashRandom(1));
    expect(burst(ahead, headOn.deltaV, headOn.crush)).toEqual([]);
  });

  it('slid into a wall on its right at 50 km/h: its right doors burst open, the driver goes out of the right, the far-side passenger stays in', () => {
    // Sliding to its right (+z) at 50 km/h, its sideways speed − (+ is left).
    const frames = strike(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      { sideSpeed: -50 / 3.6 },
      [RIGHT_WALL],
    );
    const car = last(frames);
    const seen = events(frames);
    expect(seen).toContain('door-burst:door-front-right');
    expect(seen).toContain('door-burst:door-rear-right');
    expect(seen.some((event) => event.endsWith('-left'))).toBe(false);
    // Swung open as it burst (the input then closes it, as the player would; the stage holds it open, its switch set).
    const burst = frames.find((each) =>
      each.events.includes('door-burst:door-front-right'),
    );
    expect(burst?.open['door-front-right']).toBe(1);
    expect(burst?.open['door-front-left']).toBe(0);
    // The driver sits front right: out of the burst door. The front passenger (left) is thrown into the struck side.
    expect(car.thrown[0]).toBe(true);
    const crash = frames.find((each) => each.crash)?.crash;
    expect(crash?.occupants[0]?.how).toBe('thrown out of the burst door');
    expect(car.thrown[1]).toBe(false);
  });

  it('a gentle side blow leaves the doors shut', () => {
    const frames = strike(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      { sideSpeed: -15 / 3.6 },
      [RIGHT_WALL],
    );
    expect(frames.some((car) => car.crash)).toBe(true);
    expect(events(frames).some((event) => event.startsWith('door-burst'))).toBe(
      false,
    );
    expect(
      Object.values(last(frames).open).every((amount) => amount === 0),
    ).toBe(true);
  });

  it('a head-on blow at 60 km/h bursts no door', () => {
    const frames = strike(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      { speed: 60 / 3.6 },
      [WALL_AHEAD],
    );
    expect(frames.some((car) => car.crash)).toBe(true);
    expect(events(frames).some((event) => event.startsWith('door-burst'))).toBe(
      false,
    );
  });
});

describe("the Mark 4's windscreen, broken by a head", () => {
  const throughIt = (car: Ambassador) =>
    car.crash?.occupants.map(
      (o) => o.how === 'thrown out through the windscreen',
    ) ?? [];

  it('toughened, a 70 km/h head-on: the front passenger goes through it, and it is out after', () => {
    const frames = strike(withGlass('toughened'), { speed: 70 / 3.6 }, [
      WALL_AHEAD,
    ]);
    const struck = frames.find((car) => car.crash);
    expect(struck && throughIt(struck)[1]).toBe(true);
    expect(last(frames).thrown[1]).toBe(true);
    expect(isOut(last(frames).damage.glass.windscreen)).toBe(true);
  });

  it('laminated, the same blow: nobody through it, cracked and held in its frame', () => {
    const frames = strike(withGlass('laminated'), { speed: 70 / 3.6 }, [
      WALL_AHEAD,
    ]);
    const struck = frames.find((car) => car.crash);
    expect(struck && throughIt(struck).some(Boolean)).toBe(false);
    const windscreen = last(frames).damage.glass.windscreen;
    expect(isBroken(windscreen)).toBe(true);
    expect(isOut(windscreen)).toBe(false);
  });

  it('toughened, a 35 km/h head-on: nobody through it', () => {
    const frames = strike(withGlass('toughened'), { speed: 35 / 3.6 }, [
      WALL_AHEAD,
    ]);
    const struck = frames.find((car) => car.crash);
    expect(struck).toBeDefined();
    expect(struck && throughIt(struck).some(Boolean)).toBe(false);
  });

  it('the back seats are never thrown through it', () => {
    for (const kmh of [50, 70, 90]) {
      const frames = strike(withGlass('toughened'), { speed: kmh / 3.6 }, [
        WALL_AHEAD,
      ]);
      const struck = frames.find((car) => car.crash);
      expect(struck && throughIt(struck).slice(2).some(Boolean)).toBe(false);
    }
  });
});
