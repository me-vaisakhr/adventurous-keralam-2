import { describe, expect, it } from 'vitest';
import { stoppingDistance, tyreGrip } from './tyre.js';
import { busAboard, BUS_PLACES } from './vehicle/bus-crash.js';
import { busBuild } from './vehicle/bus-definition.js';
import {
  BUS_BODY,
  BUS_FOOTPRINT,
  BUS_OPENINGS,
  BUS_SEAT_PLACES,
  BUS_VARIANTS,
} from './vehicle/specs/bus.js';
import { busChassis } from './vehicle/specs/bus-models.js';
import { clamp } from './vehicle/units.js';
import {
  BUS_IDLE,
  newBus,
  stepBus,
  busLoad,
  type Bus,
  type BusControls,
  type BusWorld,
} from './bus.js';

describe('the bus body', () => {
  it('seats its benches inside its sides, ahead of the rear, behind the cab', () => {
    for (const place of BUS_SEAT_PLACES) {
      // The seat's outer edge inside the wall.
      expect(
        Math.abs(place.across) + BUS_BODY.seatWidth / 2,
      ).toBeLessThanOrEqual(BUS_BODY.width / 2 - BUS_BODY.wall + 1e-9);
      expect(place.along).toBeLessThan(BUS_BODY.cabBack);
      expect(place.along).toBeGreaterThan(BUS_BODY.tail + 0.3);
    }
  });

  it('is as long as its nose to its tail, its weight midway, its deck over its crown', () => {
    expect(BUS_BODY.nose - BUS_BODY.tail).toBeCloseTo(BUS_BODY.length, 6);
    expect(BUS_BODY.centre.along).toBeCloseTo(
      (BUS_BODY.nose + BUS_BODY.tail) / 2,
      6,
    );
    expect(BUS_BODY.roof.height).toBeCloseTo(BUS_BODY.crown + 0.1, 6);
    expect(BUS_BODY.height).toBe(BUS_BODY.roof.height);
  });

  it('keeps the doorways and the driver’s door clear of the wheel arches', () => {
    for (const variant of Object.values(BUS_VARIANTS)) {
      const axles = [variant.wheelbase / 2, -variant.wheelbase / 2];
      const clear = (from: number, to: number) =>
        axles.every(
          (axle) => to < axle - BUS_BODY.arch || from > axle + BUS_BODY.arch,
        );
      for (const door of Object.values(BUS_BODY.doorways))
        expect(
          clear(door.along - door.width / 2, door.along + door.width / 2),
        ).toBe(true);
      const { along, width } = BUS_BODY.driverDoor;
      expect(clear(along - width, along)).toBe(true);
    }
  });

  it('puts no left seat in a doorway’s well', () => {
    for (const place of BUS_SEAT_PLACES.filter((p) => p.across < 0))
      for (const door of Object.values(BUS_BODY.doorways))
        // The cushion's front edge (0.3 m ahead of the hips) clear of the doorway.
        expect(Math.abs(place.along - door.along)).toBeGreaterThanOrEqual(
          door.width / 2 + 0.3,
        );
  });

  it('leaves an aisle a person can walk between the benches', () => {
    const half = BUS_BODY.seatWidth / 2;
    const leftEdge = Math.max(
      ...BUS_SEAT_PLACES.filter((p) => p.across < 0).map(
        (p) => p.across + half,
      ),
    );
    const rightEdge = Math.min(
      ...BUS_SEAT_PLACES.filter((p) => p.across > 0).map(
        (p) => p.across - half,
      ),
    );
    expect(rightEdge - leftEdge).toBeGreaterThanOrEqual(0.3 - 1e-9);
  });

  it('puts the ladies’ seats front left and its one doorway on the left at the rear', () => {
    const ladies = BUS_SEAT_PLACES.filter((p) => p.ladies);
    expect(ladies.map((p) => p.row)).toEqual([0, 0, 1, 1, 2, 2]);
    for (const place of ladies) expect(place.across).toBeLessThan(0);
    expect(Object.keys(BUS_BODY.doorways)).toEqual(['rear']);
    expect(BUS_BODY.doorways.rear.across).toBeLessThan(0);
    expect(BUS_BODY.doorways.rear.along).toBeLessThan(
      -BUS_VARIANTS.ksrtc.wheelbase / 2,
    );
    expect(BUS_BODY.driverDoor.across).toBeGreaterThan(0);
  });

  it('with no front doorway, row 0 has its left seats: 53 seats, 74 places with the driver and 20 standing', () => {
    expect(BUS_SEAT_PLACES).toHaveLength(53);
    expect(
      BUS_SEAT_PLACES.filter((p) => p.row === 0).map((p) => p.across),
    ).toEqual([-0.95, -0.55, 0.15, 0.55, 0.95]);
    // Only the rear doorway's row has no left seats.
    expect([
      ...new Set(BUS_SEAT_PLACES.filter((p) => p.across < 0).map((p) => p.row)),
    ]).toEqual([0, 1, 2, 3, 4, 5, 6, 8, 9, 10]);
    expect(BUS_PLACES).toHaveLength(1 + 53 + 20);
    for (const model of ['ksrtc', 'private'] as const)
      expect(busBuild(model).definition.describe.seats).toBe(54);
  });

  it('gives each model its crew and its wheelbase, the body longer than both axles', () => {
    expect(BUS_VARIANTS.ksrtc.crew).toEqual(['driver', 'conductor']);
    expect(BUS_VARIANTS.private.crew).toEqual(['driver', 'conductor', 'kili']);
    for (const variant of Object.values(BUS_VARIANTS))
      expect(variant.wheelbase).toBe(5.0);
    // bus-crash.ts reads the ksrtc's wheelbase and track for both.
    expect(BUS_VARIANTS.private.wheelbase).toBe(BUS_VARIANTS.ksrtc.wheelbase);
    expect(BUS_VARIANTS.private.track).toBe(BUS_VARIANTS.ksrtc.track);
  });

  it('has a footprint of its body: nose to tail, its width, rounded corners, bands up to the crown', () => {
    const along = BUS_FOOTPRINT.outline.map(([a]) => a);
    const across = BUS_FOOTPRINT.outline.map(([, c]) => c);
    expect(Math.max(...along)).toBe(BUS_BODY.nose);
    expect(Math.min(...along)).toBe(BUS_BODY.tail);
    expect(Math.max(...across)).toBeCloseTo(BUS_BODY.width / 2, 9);
    expect(Math.min(...across)).toBeCloseTo(-BUS_BODY.width / 2, 9);
    expect(BUS_FOOTPRINT.outline.length).toBeGreaterThanOrEqual(6);
    expect(BUS_FOOTPRINT.outline.length).toBeLessThanOrEqual(10);
    expect(BUS_FOOTPRINT.bands.roof).toBe(BUS_BODY.crown);
    for (const model of ['ksrtc', 'private'] as const)
      expect(busBuild(model).definition.footprint).toBe(BUS_FOOTPRINT);
  });
});

describe('the bus chassis', () => {
  for (const model of ['ksrtc', 'private'] as const)
    it(`${model}: a six-cylinder diesel, five speeds, a big tank`, () => {
      const chassis = busChassis(model);
      expect(chassis.engine.cylinders).toBe(6);
      expect(chassis.gears['5']).toBe(1);
      expect(chassis.tank).toBeGreaterThan(100);
      expect(chassis.mounts.cylinders).toBe(6);
    });
});

const FLAT: BusWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};

/** Runs `seconds` at 60 fps with `controls` (a function of the bus, for gear changes). */
function drive(
  bus: Bus,
  seconds: number,
  controls: (b: Bus) => BusControls,
  world = FLAT,
): Bus {
  let b = bus;
  for (let t = 0; t < seconds; t += 1 / 60)
    b = stepBus(b, controls(b), 1 / 60, world);
  return b;
}

const started = (model: 'ksrtc' | 'private', people = 1): Bus => {
  let bus = { ...newBus(model), people };
  bus = drive(bus, 2, () => ({ ...BUS_IDLE, key: 'start', handbrake: false }));
  return drive(bus, 2, () => ({ ...BUS_IDLE, key: 'on', handbrake: false }));
};

const UP: readonly BusControls['gear'][] = ['1', '2', '3', '4', '5'];

/**
 * Up through the gears by road speed, each a little under that gear's governed top, and never back down (as the
 * lorry's test: the dip while shifting would hunt it back down at the shift point).
 */
function upThrough(): (b: Bus) => BusControls['gear'] {
  let gear: BusControls['gear'] = '1';
  return (b) => {
    const kmh = b.speed * 3.6;
    const want: BusControls['gear'] =
      kmh < 8 ? '1' : kmh < 14 ? '2' : kmh < 24 ? '3' : kmh < 40 ? '4' : '5';
    if (UP.indexOf(want) > UP.indexOf(gear)) gear = want;
    return gear;
  };
}
const FOOT_DOWN: BusControls = {
  ...BUS_IDLE,
  key: 'on',
  handbrake: false,
  manualClutch: false,
  throttle: 1,
};
/** Full throttle up through the gears with the automatic clutch (a fresh driver for each run). */
const flatOut = (): ((b: Bus) => BusControls) => {
  const gear = upThrough();
  return (b) => ({ ...FOOT_DOWN, gear: gear(b) });
};

/** Up to 40 km/h, then the brake hard on in gear: the metres it took to stop, and the bus stopped. */
function stopFrom40(start: Bus): { metres: number; bus: Bus } {
  const up = flatOut();
  let bus = drive(start, 60, (b) =>
    b.speed * 3.6 < 40 ? up(b) : { ...up(b), throttle: 0 },
  );
  const from = { x: bus.x, z: bus.z };
  bus = drive(bus, 10, (b) => ({ ...up(b), throttle: 0, brake: 1 }));
  return { metres: Math.hypot(bus.x - from.x, bus.z - from.z), bus };
}

describe('the bus on the framework', () => {
  for (const model of ['ksrtc', 'private'] as const) {
    it(`${model}: starts on the key without glow plugs and idles`, () => {
      const bus = started(model);
      expect(bus.engine).toBe('running');
      expect(bus.glow).toBe(0);
      expect(bus.engineSpin * (60 / (2 * Math.PI))).toBeGreaterThan(400);
    });

    it(`${model}: tops out between 65 and 90 km/h empty on the flat`, () => {
      const bus = drive(started(model), 120, flatOut());
      expect(bus.speed * 3.6).toBeGreaterThan(65);
      expect(bus.speed * 3.6).toBeLessThan(90);
    });

    it(`${model}: pulls away up a 1-in-10 hill in first, slower full than empty, and still running`, () => {
      const hill = { ...FLAT, grade: 0.1 };
      // First gear is governed to about 10 km/h either way, so it is the way covered in 15 s that tells them apart.
      const climb = (people: number) => {
        const start = started(model, people);
        const after = drive(
          start,
          15,
          () => ({ ...FOOT_DOWN, gear: '1' }),
          hill,
        );
        return { after, metres: after.odometer - start.odometer };
      };
      const empty = climb(1);
      const full = climb(55);
      console.info(
        `bus ${model}: 1-in-10 in first, 15 s: empty ${empty.metres.toFixed(1)} m, full ${full.metres.toFixed(1)} m`,
      );
      expect(full.after.engine).toBe('running');
      expect(full.after.speed).toBeGreaterThan(1);
      expect(full.metres).toBeLessThan(empty.metres);
    });

    it(`${model}: stops from 40 km/h on dry tar no shorter than its tyres allow, within 20 m`, () => {
      const { metres, bus } = stopFrom40(started(model));
      expect(bus.speed).toBeLessThan(0.1);
      // Its drums are sized for its rated gross: empty they lock its wheels, so its tyres' grip sets the stop.
      const tyres = stoppingDistance(40 / 3.6, tyreGrip('tar', 0, 1));
      console.info(
        `bus ${model}: 40 km/h stop ${metres.toFixed(2)} m (tyres' limit ${tyres.toFixed(2)} m)`,
      );
      expect(metres).toBeGreaterThan(tyres * 0.95);
      expect(metres).toBeLessThan(20);
    });

    it(`${model}: full (55 aboard) it stops longer than empty, its brakes sized for its rated weight`, () => {
      const empty = stopFrom40(started(model)).metres;
      const full = stopFrom40(started(model, 55)).metres;
      expect(full).toBeGreaterThan(empty * 1.1);
      expect(full).toBeLessThan(20);
    });

    it(`${model}: the stop knob stops it`, () => {
      const bus = drive(started(model), 3, () => ({
        ...BUS_IDLE,
        key: 'on',
        stop: true,
      }));
      expect(bus.engine).toBe('stopped');
    });
  }

  it('weighs its people and lifts its centre with a roof load', () => {
    const empty = busLoad(newBus('ksrtc'));
    const full = busLoad({ ...newBus('ksrtc'), people: 55 });
    const roofed = busLoad({ ...newBus('ksrtc'), people: 55, roof: 500 });
    expect(full.mass - empty.mass).toBeCloseTo(54 * 60, 0);
    expect(roofed.height).toBeGreaterThan(full.height + 0.05);
  });

  for (const model of ['ksrtc', 'private'] as const)
    it(`${model}: everyone aboard in the one layout's places, each weighed as a person`, () => {
      const empty = newBus(model);
      expect(busAboard(empty)).toHaveLength(BUS_PLACES.length);
      expect(empty.thrown).toHaveLength(BUS_PLACES.length);
      const all = { ...empty, people: 999 };
      expect(busAboard(all).filter(Boolean)).toHaveLength(BUS_PLACES.length);
      expect(busLoad(all).mass - busLoad(empty).mass).toBeCloseTo(
        (BUS_PLACES.length - 1) * BUS_BODY.person,
        6,
      );
      // Someone in row 0's left seat (place 1) weighs the bus there: ahead and left of the middle.
      const front = busLoad({
        ...empty,
        places: BUS_PLACES.map((_, k) => k === 0 || k === 1),
      });
      const rear = busLoad({
        ...empty,
        places: BUS_PLACES.map((_, k) => k === 0 || k === 53),
      });
      expect(front.mass).toBeCloseTo(rear.mass, 9);
      expect(front.along).toBeGreaterThan(rear.along);
    });

  it('weighs no more on the roof than the carrier takes', () => {
    const bare = busLoad(newBus('ksrtc'));
    const most = busLoad({ ...newBus('ksrtc'), roof: BUS_BODY.roof.most });
    const piled = busLoad({ ...newBus('ksrtc'), roof: 5000 });
    expect(most.mass - bare.mass).toBeCloseTo(600, 6);
    expect(piled.mass).toBe(most.mass);
    expect(piled.height).toBe(most.height);
  });

  /**
   * Its body's steady roll (rad, + leaning left) and lateral acceleration (g) round a fixed bend: about 25 km/h in
   * third, the wheels turned 0.2 rad (about 0.19 g), averaged over the last 5 s of 40.
   */
  function rollInBend(model: 'ksrtc' | 'private', roof: number) {
    const gear = upThrough();
    const controls = (b: Bus): BusControls => ({
      ...BUS_IDLE,
      key: 'on',
      handbrake: false,
      manualClutch: false,
      // Up through the gears to third at most.
      gear: b.speed * 3.6 < 24 ? gear(b) : '3',
      throttle: clamp((25 / 3.6 - b.speed) * 0.5 + 0.3, 0, 1),
      steer: b.speed * 3.6 > 22 || Math.abs(b.lateral) > 0.3 ? 0.2 : 0,
    });
    let bus = drive({ ...started(model), roof }, 40, controls);
    let roll = 0;
    let lateral = 0;
    const frames = 300;
    for (let k = 0; k < frames; k += 1) {
      bus = stepBus(bus, controls(bus), 1 / 60, FLAT);
      roll += bus.roll / frames;
      lateral += bus.lateral / 9.81 / frames;
    }
    return { roll, lateral, perG: (Math.abs(roll) * 180) / Math.PI / lateral };
  }

  for (const model of ['ksrtc', 'private'] as const)
    it(`${model}: leans out of a bend on its leaves, 40% more or further with 500 kg on the roof`, () => {
      const bare = rollInBend(model, 0);
      const roofed = rollInBend(model, 500);
      console.info(
        `bus ${model}: roll in a ${bare.lateral.toFixed(2)} g bend ${bare.perG.toFixed(1)}°/g bare, ${roofed.perG.toFixed(1)}°/g with 500 kg on the roof`,
      );
      expect(bare.lateral).toBeGreaterThan(0.15);
      expect(bare.lateral).toBeLessThan(0.25);
      // Turning left it leans right, out of the bend.
      expect(bare.roll).toBeLessThan(0);
      // A 1980s leaf-sprung bus, springs only: about 4–7° a g.
      expect(bare.perG).toBeGreaterThan(4);
      expect(bare.perG).toBeLessThan(7);
      expect(Math.abs(roofed.lateral - bare.lateral)).toBeLessThan(0.01);
      expect(roofed.roll / bare.roll).toBeGreaterThan(1.4);
    });

  it('leaves the last frame’s automatic clutch alone as it changes gear', () => {
    let bus = drive(started('ksrtc'), 3, () => ({ ...FOOT_DOWN, gear: '1' }));
    expect(bus.engine).toBe('running');
    for (const gear of ['2', '2', '2', '2'] as const)
      for (let k = 0; k < 6; k += 1) {
        const before = bus;
        const snapshot = structuredClone(before.auto);
        bus = stepBus(bus, { ...FOOT_DOWN, gear }, 1 / 60, FLAT);
        expect(before.auto).toEqual(snapshot);
        expect(bus.auto).not.toBe(before.auto);
      }
  });
});

describe('the bus’s openings', () => {
  it('lists its rear door, driver’s door and bonnet, all shut new', () => {
    for (const model of ['ksrtc', 'private'] as const) {
      expect(busBuild(model).definition.describe.openings).toEqual([
        'rear-door',
        'driver-door',
        'bonnet',
      ]);
      expect(newBus(model).open).toEqual({
        'rear-door': 0,
        'driver-door': 0,
        bonnet: 0,
      });
    }
    expect(BUS_OPENINGS).toHaveLength(3);
  });

  it('swings the rear door open in about 1.2 s and shut again; the others stay as wanted', () => {
    const wanting = (rear: boolean): BusControls => ({
      ...BUS_IDLE,
      open: { 'rear-door': rear },
    });
    let bus = newBus('ksrtc');
    bus = drive(bus, 0.6, () => wanting(true));
    expect(bus.open['rear-door']).toBeGreaterThan(0.45);
    expect(bus.open['rear-door']).toBeLessThan(0.55);
    bus = drive(bus, 0.65, () => wanting(true));
    expect(bus.open['rear-door']).toBe(1);
    expect(bus.open['driver-door']).toBe(0);
    expect(bus.open.bonnet).toBe(0);
    // Left out of the controls: wanted shut.
    bus = drive(bus, 1.25, () => BUS_IDLE);
    expect(bus.open['rear-door']).toBe(0);
  });

  it('opens the driver’s door and the bonnet when wanted, leaving the last frame’s alone', () => {
    let bus = newBus('private');
    const controls: BusControls = {
      ...BUS_IDLE,
      open: { 'driver-door': true, bonnet: true },
    };
    const before = bus;
    const snapshot = structuredClone(before.open);
    bus = stepBus(bus, controls, 1 / 60, FLAT);
    expect(before.open).toEqual(snapshot);
    bus = drive(bus, 1.3, () => controls);
    expect(bus.open).toEqual({ 'rear-door': 0, 'driver-door': 1, bonnet: 1 });
  });
});

/** Its cost per frame (desktop, Node; the design's budget 0.5 ms): fails only at 1 ms (a regression), prints the figure. */
describe('the bus’s cost', () => {
  it('steps a driven bus, full, well inside a frame', () => {
    let bus = started('private', 55);
    const up = flatOut();
    const frames = 600;
    const start = performance.now();
    for (let i = 0; i < frames; i += 1)
      bus = stepBus(bus, { ...up(bus), steer: 0.02 }, 1 / 60, FLAT);
    const perFrame = (performance.now() - start) / frames;
    console.info(`bus: ${perFrame.toFixed(3)} ms a frame for one driven bus`);
    expect(perFrame).toBeLessThan(1);
  });
});
