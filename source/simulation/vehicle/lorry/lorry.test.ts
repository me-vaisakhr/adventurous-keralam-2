import { beforeAll, describe, expect, it } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../../contact/rapier.test-support.js';
import { tipsPast } from '../kit/four-wheel-drive.js';
import {
  LORRY_1210SE,
  LORRY_DECK_INSIDE,
  ratedPayload,
} from '../specs/lorry-1210se.js';
import { TATA_1210, TATA_1210_ENGINE } from '../specs/tata-1210.js';
import { RPM } from '../units.js';
import { lorryCircles } from './crash.js';
import { LORRY_DEFINITION } from './definition.js';
import { deckPieces, type DeckLoad } from './loads.js';
import {
  LORRY_IDLE,
  lorryDeckPieces,
  lorryDeckPush,
  lorryPayload,
  lorryTyreSag,
  lorryWheelPlace,
  newLorry,
  settleLorry,
  stepLorry,
  type Lorry,
  type LorryControls,
  type LorryWorld,
} from './lorry.js';

const FLAT: LorryWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const run = (
  start: Lorry,
  controls: Partial<LorryControls>,
  seconds: number,
  world: LorryWorld = FLAT,
) => {
  let lorry = start;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    lorry = stepLorry(lorry, { ...LORRY_IDLE, ...controls }, 1 / 60, world);
    events.push(...lorry.events);
  }
  return { lorry, events };
};
const started = (start: Lorry = newLorry()) =>
  run(start, { key: 'start' }, 2).lorry;

beforeAll(rapierForTests);

describe('the lorry on the kit', () => {
  it('is a definition on the four-wheel-drive body with the shared stages', () => {
    expect(LORRY_DEFINITION.body.kind).toBe('four-wheel');
    expect(Object.keys(LORRY_DEFINITION.after)).toEqual(
      expect.arrayContaining(['brakes', 'tyres', 'gauges', 'crash', 'shake']),
    );
    expect(Object.keys(LORRY_DEFINITION.before)).toEqual(
      expect.arrayContaining(['shift', 'wade']),
    );
    expect(LORRY_DEFINITION.describe.tyre).toBe('bus');
  });

  it('its cab has open doorways: no doors among its openings', () => {
    const { openings } = LORRY_DEFINITION.describe;
    expect(openings.filter((o) => o.startsWith('door'))).toEqual([]);
    expect(openings).toEqual(
      expect.arrayContaining(['bonnet', 'side-left', 'side-right', 'tailgate']),
    );
  });

  it('starts without glow plugs, idles, and pulls away in first with the automatic clutch', () => {
    const lorry = started();
    expect(lorry.engine).toBe('running');
    expect(lorry.glow).toBe(0);
    // Its heavy flywheel takes a few seconds to settle; the governor then holds it at its idle.
    const idling = run(lorry, { key: 'on' }, 8);
    expect(idling.events).not.toContain('stalled');
    expect(idling.lorry.engine).toBe('running');
    expect(
      Math.abs(idling.lorry.engineSpin * RPM - TATA_1210_ENGINE.idle),
    ).toBeLessThan(60);
    const away = run(
      lorry,
      {
        key: 'on',
        gear: '1',
        throttle: 0.6,
        handbrake: false,
        manualClutch: false,
      },
      5,
    );
    expect(away.lorry.speed).toBeGreaterThan(1);
    expect(away.events).not.toContain('stalled');
  });

  it('a step leaves the lorry it was given as it was (the automatic clutch too)', () => {
    const before = run(
      started(),
      {
        key: 'on',
        gear: '1',
        throttle: 0.6,
        handbrake: false,
        manualClutch: false,
      },
      1,
    ).lorry;
    const kept = JSON.stringify(before.auto);
    stepLorry(
      before,
      {
        ...LORRY_IDLE,
        key: 'on',
        gear: '2',
        throttle: 0.6,
        handbrake: false,
        manualClutch: false,
      },
      1 / 60,
      FLAT,
    );
    expect(JSON.stringify(before.auto)).toBe(kept);
  });

  it('a soft twin rear wheel sits down less than a soft front one at the same load (each of its tyres takes half)', () => {
    const kPa = 100;
    const load = 30000;
    const front = lorryTyreSag('FL', kPa, load);
    const rear = lorryTyreSag('RL', kPa, load);
    expect(rear).toBeGreaterThan(0);
    expect(front).toBeGreaterThan(rear * 1.5);
    expect(lorryTyreSag('RL', TATA_1210.tyre.working, load)).toBe(0);
  });

  it('its wheels stand where the spec puts them, turned with it', () => {
    const at = lorryWheelPlace({ x: 10, z: 5, heading: Math.PI / 2 }, 'FR');
    // Heading a quarter turn: ahead is -z, right is +x.
    expect(at.x).toBeCloseTo(10 + LORRY_1210SE.track / 2);
    expect(at.z).toBeCloseTo(5 - LORRY_1210SE.wheelbase / 2);
  });

  it('let go of the key the moment it catches, it picks up to idle without stalling', () => {
    let lorry = newLorry();
    const events: string[] = [];
    for (let t = 0; t < 3 && lorry.engine !== 'running'; t += 1 / 60) {
      lorry = stepLorry(lorry, { ...LORRY_IDLE, key: 'start' }, 1 / 60, FLAT);
    }
    expect(lorry.engine).toBe('running');
    for (let t = 0; t < 6; t += 1 / 60) {
      lorry = stepLorry(lorry, { ...LORRY_IDLE, key: 'on' }, 1 / 60, FLAT);
      events.push(...lorry.events);
    }
    expect(events).not.toContain('stalled');
    expect(lorry.engine).toBe('running');
  });

  it('the clutch let up in first against the brakes stalls it', () => {
    const lugged = run(
      started(),
      {
        key: 'on',
        gear: '1',
        manualClutch: true,
        clutch: 0,
        brake: 1,
        handbrake: true,
      },
      3,
    );
    expect(lugged.events).toContain('stalled');
  });

  it('the stop knob stops it', () => {
    const stopped = run(started(), { key: 'on', stop: true }, 1);
    expect(stopped.events).toContain('stopped');
    expect(stopped.lorry.engine).toBe('stopped');
  });
});

/** Up to `kmh` through the gears on full throttle with the automatic clutch: the seconds it took (Infinity if never). */
function accelerate(
  start: Lorry,
  kmh: number,
  world: LorryWorld = FLAT,
  limit = 120,
) {
  let lorry = start;
  let t = 0;
  let gear: LorryControls['gear'] = '1';
  while (lorry.speed * 3.6 < kmh && t < limit) {
    gear = upFor(gear, lorry.speed * 3.6);
    lorry = stepLorry(lorry, flatOut(gear), 1 / 60, world);
    t += 1 / 60;
  }
  return { lorry, seconds: lorry.speed * 3.6 >= kmh ? t : Infinity };
}

/**
 * The gears in order, and the speed (km/h) at which each next one is taken: about 2,600 rpm, short of the governor's
 * cut (2,650–2,800 rpm; second tops out near 16 km/h, so 17 was never reached).
 */
const GEARS: LorryControls['gear'][] = ['1', '2', '3', '4', '5'];
const SHIFT_AT = [9, 15, 26, 42];

/**
 * The gear to be in at `kmh`, from `gear`: up only (a gear's top speed sits at its shift point, and the dip while
 * shifting would hunt it back down).
 */
function upFor(
  gear: LorryControls['gear'],
  kmh: number,
): LorryControls['gear'] {
  const want = SHIFT_AT.filter((at) => kmh >= at).length;
  return GEARS[Math.max(GEARS.indexOf(gear), want)] ?? gear;
}

/** Full throttle in `gear` with the automatic clutch. */
const flatOut = (gear: LorryControls['gear']): LorryControls => ({
  ...LORRY_IDLE,
  key: 'on',
  gear,
  throttle: 1,
  handbrake: false,
  manualClutch: false,
});

/** How long a new gear is given to show it can hold the speed it was taken at (s). */
const TRY_FOR = 4;

/**
 * Up a hill from rest for `seconds` on full throttle, as a driver feels it: up one gear at `accelerate`'s shift speeds,
 * or when the gear has stopped gaining (under 0.1 km/h in a second: on a hill the governor holds it short of the shift
 * speed). A gear that has not held the speed it was taken at `TRY_FOR` seconds later is given up for the one below and
 * not tried again. Its steady speed (km/h, the mean over the last 10 s), how far it varied then, the gear it settles in.
 */
function climbFor(start: Lorry, world: LorryWorld, seconds: number) {
  let lorry = start;
  let at = 0;
  let highest = GEARS.length - 1;
  let trial: { from: number; kmh: number } | undefined;
  let mark = { t: 0, kmh: 0 };
  let gaining = true;
  const late: number[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const kmh = lorry.speed * 3.6;
    if (t - mark.t >= 1) {
      gaining = kmh - mark.kmh >= 0.1;
      mark = { t, kmh };
    }
    if (trial && t - trial.from >= TRY_FOR) {
      if (kmh < trial.kmh) {
        // It could not hold the speed it was shifted up at: back down, and that gear stays out of reach.
        highest = at - 1;
        at = highest;
      }
      trial = undefined;
    } else if (
      !trial &&
      at < highest &&
      (kmh >= (SHIFT_AT[at] ?? Infinity) || (!gaining && kmh > 2))
    ) {
      at += 1;
      trial = { from: t, kmh };
    }
    lorry = stepLorry(lorry, flatOut(GEARS[at] ?? '1'), 1 / 60, world);
    if (t >= seconds - 10) late.push(lorry.speed * 3.6);
  }
  return {
    kmh: late.reduce((sum, v) => sum + v, 0) / late.length,
    spread: Math.max(...late) - Math.min(...late),
    gear: GEARS[at] ?? '1',
  };
}

/** From its speed, the brake hard on, neutral: the metres it took to stop. */
function stopFrom(start: Lorry, world: LorryWorld = FLAT) {
  let lorry = start;
  const from = lorry.odometer;
  for (let t = 0; t < 30 && Math.abs(lorry.speed) > 0.05; t += 1 / 60)
    lorry = stepLorry(
      lorry,
      { ...LORRY_IDLE, key: 'on', gear: 'N', brake: 1, handbrake: false },
      1 / 60,
      world,
    );
  return lorry.odometer - from;
}

/** `share` of its rated payload of `kind` aboard; the default places it balanced, centred on the deck. */
const loaded = (share: number, kind: 'sand' | 'hay' = 'sand'): Lorry => ({
  ...newLorry(),
  loads: share > 0 ? [{ kind, kg: ratedPayload('drop-side') * share }] : [],
});

describe('weight and the brakes', () => {
  it('stops longer from 40 km/h the more it carries', () => {
    const at40 = (share: number) =>
      accelerate(started(loaded(share)), 40).lorry;
    const empty = stopFrom(at40(0));
    const full = stopFrom(at40(1));
    const over = stopFrom(at40(1.5));
    expect(full).toBeGreaterThan(empty * 1.15);
    expect(over).toBeGreaterThan(full * 1.15);
    // A rated lorry stops from 40 km/h in about 11.5 m at 0.55 g (40²/(2·3.6²·0.55·9.81) ≈ 11.4): within its drums.
    expect(full).toBeGreaterThan(9);
    expect(full).toBeLessThan(20);
  });
});

const HILL: LorryWorld = { ...FLAT, grade: 0.08 };

describe('weight and how it moves', () => {
  it('pulls away slower the more it carries (0–40 km/h)', () => {
    const empty = accelerate(started(loaded(0)), 40).seconds;
    const full = accelerate(started(loaded(1)), 40).seconds;
    const over = accelerate(started(loaded(1.5)), 40).seconds;
    // Engine power fixed, mass about 4.7 t → 12 t → 15.6 t: time grows with it.
    expect(full).toBeGreaterThan(empty * 1.5);
    expect(over).toBeGreaterThan(full * 1.15);
    expect(Number.isFinite(over)).toBe(true);
  });

  it('never runs past its governed 2,800 rpm: from rest through every gear on full throttle, empty and full, automatic and manual clutch', () => {
    const governed = TATA_1210_ENGINE.published.redline;
    /** Each gear taken to its top (until the governor holds it), the clutch dipped for each change, the throttle held. */
    const highest = (start: Lorry, manual: boolean) => {
      let lorry = start;
      let most = 0;
      let at = 0;
      let inGear = 0;
      for (let t = 0; t < 60; t += 1 / 60) {
        const rpm = lorry.engineSpin * RPM;
        most = Math.max(most, rpm);
        inGear += 1 / 60;
        if (
          at < GEARS.length - 1 &&
          (rpm > 2700 || inGear > 12) &&
          inGear > 1
        ) {
          at += 1;
          inGear = 0;
        }
        // The player's pedal: down for a change, let up over the next half second (from rest, over 1.5 s).
        const easing = at === 0 ? 1.5 : 0.5;
        const clutch =
          inGear < 0.3 && at > 0
            ? 1
            : Math.max(0, 1 - (inGear - (at > 0 ? 0.3 : 0)) / easing);
        lorry = stepLorry(
          lorry,
          {
            ...flatOut(GEARS[at] ?? '1'),
            manualClutch: manual,
            clutch: manual ? clutch : 0,
          },
          1 / 60,
          FLAT,
        );
      }
      return { most, gear: GEARS[at], kmh: lorry.speed * 3.6 };
    };
    for (const share of [0, 1])
      for (const manual of [false, true]) {
        const run = highest(started(loaded(share)), manual);
        expect(run.gear, `${share} ${manual}`).toBe('5');
        expect(run.kmh).toBeGreaterThan(40);
        expect(run.most, `${share} ${manual}`).toBeLessThanOrEqual(governed);
      }
  }, 60_000);

  it('reaches its governed top speed on the flat empty and full (about 71 km/h in fifth)', () => {
    // 2800 rpm / 6.83 axle × 0.966 m × π = about 75 km/h at 1:1; the governor's cut from 2,650 and the drag hold it
    // near 2,700 (measured 71.1 empty, 70.8 full).
    const top = (share: number) =>
      accelerate(started(loaded(share)), 200, FLAT, 120).lorry.speed * 3.6;
    expect(top(0)).toBeGreaterThan(68);
    expect(top(0)).toBeLessThan(78);
    expect(top(1)).toBeGreaterThan(60);
  }, 60_000);

  it('climbs an 8% hill slower the more it carries; starts on it in first', () => {
    const climb = (share: number) => {
      const lorry = settleLorry(started(loaded(share)));
      const from = lorry.odometer;
      const after = run(
        lorry,
        {
          key: 'on',
          gear: '1',
          throttle: 1,
          handbrake: false,
          manualClutch: false,
        },
        20,
        HILL,
      ).lorry;
      return after.odometer - from;
    };
    const empty = climb(0);
    const full = climb(1);
    const over = climb(1.5);
    expect(full).toBeGreaterThan(5);
    expect(empty).toBeGreaterThan(full);
    expect(full).toBeGreaterThan(over);
  });

  it('climbs an 8% hill in a higher gear empty than loaded, and faster: full and 150% are held to a lower gear', () => {
    const steady = (share: number) =>
      climbFor(settleLorry(started(loaded(share))), HILL, 60);
    const empty = steady(0);
    const full = steady(1);
    const over = steady(1.5);
    // Steady: each varies under 0.5 km/h over its last 10 s.
    for (const each of [empty, full, over])
      expect(each.spread).toBeLessThan(0.5);
    expect(empty.kmh).toBeGreaterThan(full.kmh * 1.4);
    expect(full.kmh).toBeGreaterThanOrEqual(over.kmh);
    // Measured: empty settles in fourth (fifth tried and given up), full and 150% in second (third tried, it loses speed).
    expect(GEARS.indexOf(empty.gear)).toBeGreaterThan(GEARS.indexOf(full.gear));
    expect(full.gear).toBe('2');
    expect(over.gear).toBe('2');
  });

  it('sits lower at the rear with a load; the front sinks less', () => {
    const empty = settleLorry(loaded(0));
    const full = settleLorry(loaded(1));
    const rear = full.wheels.RL.compression - empty.wheels.RL.compression;
    const front = full.wheels.FL.compression - empty.wheels.FL.compression;
    // The rear's spring takes about 3 t more each side at 420 kN/m: about 7 cm lower.
    expect(rear).toBeGreaterThan(0.04);
    // The deck's load is centred 1.9 m behind the wheelbase's middle (the bonneted cab ahead of the 3.4 m deck), so the
    // front axle takes 0.5 − 1.9/4.2 ≈ 5% of it: about 0.17 t each side, on the 260 kN/m leaf and its tyre in series
    // (about 186 kN/m): about 1 cm, a fraction of the rear's.
    expect(front).toBeLessThan(0.06);
    expect(front).toBeLessThan(rear * 0.7);
    expect(full.wheels.RL.load).toBeGreaterThan(empty.wheels.RL.load * 2);
  });

  it('a load off to one side leans it that way; a heavy load at the tail lightens the front', () => {
    const sand = (from: number, across: number): Lorry =>
      settleLorry({
        ...newLorry(),
        loads: [{ kind: 'sand', kg: 3000, from, across }],
      });
    const middle = sand(0, 0);
    const right = sand(0, 0.5);
    expect(right.load.across).toBeGreaterThan(0);
    // Roll is + leaning left (AxleBody): weight to the right leans it right.
    expect(right.roll).toBeLessThan(middle.roll - 0.001);
    expect(right.wheels.FR.load + right.wheels.RR.load).toBeGreaterThan(
      right.wheels.FL.load + right.wheels.RL.load,
    );
    // From 2.2 m behind the headboard its 1.5 m heap reaches the tailgate: behind the rear axle.
    const tail = sand(2.2, 0);
    expect(tail.wheels.FL.load).toBeLessThan(middle.wheels.FL.load * 0.9);
    expect(tail.wheels.RL.load).toBeGreaterThan(middle.wheels.RL.load);
  });

  it('tips sooner with hay piled high than with sand', () => {
    const sand = loaded(1, 'sand');
    const hay = loaded(1, 'hay');
    const tip = (lorry: Lorry) =>
      tipsPast(LORRY_1210SE.track, settleLorry(lorry).load.height);
    // About 2.3 t of hay fits the bonneted lorry's 3.4 m deck at its most (3.3 m high): it tips well before sand.
    expect(tip(hay)).toBeLessThan(tip(sand) * 0.85);
  });

  it('an uncovered load of sand soaks up rain and grows heavier; under the tarpaulin it does not', () => {
    const rain: LorryWorld = { ...FLAT, wetness: 1 };
    const out = run({ ...loaded(0.5), tarpaulin: false }, {}, 120, rain).lorry;
    const covered = run(
      { ...loaded(0.5), tarpaulin: true },
      {},
      120,
      rain,
    ).lorry;
    expect(out.soak).toBeGreaterThan(0.1);
    expect(covered.soak).toBe(0);
    expect(out.load.mass).toBeGreaterThan(covered.load.mass);
  });
});

/** `loads` aboard, up to 40 km/h on the flat. */
const at40With = (loads: DeckLoad[]): Lorry =>
  accelerate(started({ ...newLorry(), loads }), 40).lorry;

/** From its speed, the brake at `brake`, neutral, until stopped and `after` seconds more: the lorry, its hardest deceleration (m/s²). */
function brakeFrom(start: Lorry, brake: number, after = 1) {
  let lorry = start;
  let hardest = 0;
  const controls: LorryControls = {
    ...LORRY_IDLE,
    key: 'on',
    gear: 'N',
    brake,
    handbrake: false,
  };
  for (let t = 0; t < 40 && Math.abs(lorry.speed) > 0.05; t += 1 / 60) {
    lorry = stepLorry(lorry, controls, 1 / 60, FLAT);
    // While it still rolls: the frame it comes to rest in reads the last bit of speed lost at once, not the brakes.
    if (Math.abs(lorry.speed) > 0.05) hardest = Math.max(hardest, -lorry.accel);
  }
  lorry = run(lorry, controls, after).lorry;
  return { lorry, hardest };
}

/** Each load's front edge along the deck as it lies now (m). */
const frontOf = (lorry: Lorry, load: number) =>
  Math.max(
    ...lorryDeckPieces(lorry)
      .filter((p) => p.load === load)
      .map((p) => p.along),
  );

describe('loads that move with the lorry', () => {
  const logs: DeckLoad[] = [{ kind: 'logs', kg: 2000 }];

  it('the push on the deck: braking ahead, a left turn to the right, uphill back, leaning left to the left', () => {
    const still = { accel: 0, lateral: 0, pitch: 0, roll: 0 };
    expect(lorryDeckPush({ ...still, accel: -5 }, 0).along).toBeCloseTo(5);
    expect(lorryDeckPush({ ...still, lateral: 3 }, 0).across).toBeCloseTo(3);
    const hill = lorryDeckPush(still, 0.6);
    expect(hill.along).toBeCloseTo(-9.81 * Math.sin(Math.atan(0.6)));
    expect(lorryDeckPush({ ...still, pitch: -0.05 }, 0).along).toBeGreaterThan(
      0,
    );
    expect(lorryDeckPush({ ...still, roll: 0.1 }, 0).across).toBeLessThan(0);
  });

  it('gentle braking (about 0.15 g) leaves an unroped load of logs where it was', () => {
    const moving = at40With(logs);
    const { lorry, hardest } = brakeFrom(moving, 0.15);
    expect(hardest).toBeGreaterThan(0.1 * 9.81);
    expect(hardest).toBeLessThan(0.2 * 9.81);
    expect(lorry.shifts).toEqual(moving.shifts);
  });

  it('hard braking from 40 km/h slides unroped logs forward to the headboard; the weight goes ahead. Roped, they stay', () => {
    // (Pulling away flat out, the automatic clutch's take-up jolts it at over 0.5 g for a moment: unroped, the logs
    // may have slid back a little by 40 km/h.)
    const moving = at40With(logs);
    const { lorry } = brakeFrom(moving, 1);
    const { front, rear, width } = LORRY_1210SE.deck;
    expect(lorry.shifts[0]?.along ?? 0).toBeGreaterThan(
      (moving.shifts[0]?.along ?? 0) + 0.5,
    );
    expect(frontOf(lorry, 0)).toBeLessThanOrEqual(front);
    const run = deckPieces(logs, 0).runs[0];
    expect((run?.front ?? 0) + (lorry.shifts[0]?.along ?? 0)).toBeCloseTo(
      front,
    );
    expect(lorryPayload(lorry).along).toBeGreaterThan(
      lorryPayload(moving).along + 0.05,
    );
    for (const p of lorryDeckPieces(lorry)) {
      expect(p.along).toBeGreaterThanOrEqual(rear);
      expect(Math.abs(p.across)).toBeLessThanOrEqual(width / 2 + 1e-9);
    }
    const roped = brakeFrom(
      at40With([{ kind: 'logs', kg: 2000, roped: true }]),
      1,
    ).lorry;
    expect(roped.shifts[0]).toEqual({
      along: 0,
      across: 0,
      alongSpeed: 0,
      acrossSpeed: 0,
    });
  });

  it('logs behind a load stop against it under hard braking: they never pass through it', () => {
    const two: DeckLoad[] = [
      { kind: 'sacks', kg: 1500 },
      { kind: 'logs', kg: 1500 },
    ];
    const { lorry } = brakeFrom(at40With(two), 1);
    const pieces = lorryDeckPieces(lorry);
    const sacksBack = Math.min(
      ...pieces.filter((p) => p.load === 0).map((p) => p.along),
    );
    expect(frontOf(lorry, 1)).toBeLessThan(sacksBack);
    expect(lorry.shifts[1]?.along).toBeGreaterThan(0.2);
    const runs = deckPieces(two, 0).runs;
    const tail = (runs[0]?.front ?? 0) - (runs[0]?.length ?? 0);
    expect((runs[1]?.front ?? 0) + (lorry.shifts[1]?.along ?? 0)).toBeCloseTo(
      tail + (lorry.shifts[0]?.along ?? 0),
    );
  });

  it('a hard turn left throws unroped coconuts out to the right, held inside the deck sides', () => {
    let lorry = accelerate(
      started({ ...newLorry(), loads: [{ kind: 'coconuts', kg: 1500 }] }),
      30,
    ).lorry;
    const before = lorryPayload(lorry).across;
    lorry = run(
      lorry,
      {
        key: 'on',
        gear: '3',
        throttle: 0.3,
        steer: 0.5,
        handbrake: false,
        manualClutch: false,
      },
      3,
    ).lorry;
    expect(lorry.rolled).toBe(0);
    expect(lorry.shifts[0]?.across).toBeGreaterThan(0.1);
    expect(lorryPayload(lorry).across).toBeGreaterThan(before + 0.02);
    for (const p of lorryDeckPieces(lorry))
      expect(Math.abs(p.across)).toBeLessThanOrEqual(
        LORRY_DECK_INSIDE / 2 + 1e-9,
      );
  });

  it('full of sand, coasting out of a hard right turn at 35 km/h on the flat only loses speed; down 8% it gains', () => {
    const at35 = accelerate(started(loaded(1)), 35).lorry;
    const coast = (world: LorryWorld) => {
      let lorry = at35;
      const kmh = [lorry.speed * 3.6];
      // The stage's held D at this speed (a 0.3 g turn: about 0.19 rad) for 2.5 s, then straight, off the throttle.
      for (let t = 0; t < 5.5; t += 1 / 60) {
        lorry = stepLorry(
          lorry,
          {
            ...flatOut('4'),
            throttle: 0,
            steer: t < 2.5 ? -0.19 : 0,
          },
          1 / 60,
          world,
        );
        kmh.push(lorry.speed * 3.6);
      }
      return { lorry, kmh };
    };
    const flat = coast(FLAT);
    expect(flat.lorry.rolled).toBe(0);
    // The sand slumped outward (its weight moved), and gave the lorry no speed for it.
    expect(flat.lorry.shifts[0]?.across).toBeLessThan(0);
    flat.kmh.forEach((v, k) => {
      if (k > 0) expect(v).toBeLessThanOrEqual((flat.kmh[k - 1] ?? v) + 1e-6);
    });
    expect(flat.kmh.at(-1)).toBeLessThan(33);
    // The acceptance's "gain on the flat" (32.5 to 36.6 km/h): released 22 s from the yard, on the stage hill's 8% way
    // down (measured on the course, adapters/lorry-yard.ts). Down 8% it gains, as it should.
    const down = coast({ ...FLAT, grade: -0.08 });
    expect(down.kmh.at(-1)).toBeGreaterThan((down.kmh[0] ?? 0) + 2);
  });

  it('sand slumps less far than logs slide under the same braking, and its heap sits lower', () => {
    const sand: DeckLoad[] = [{ kind: 'sand', kg: 2000 }];
    const sandStopped = brakeFrom(at40With(sand), 1).lorry;
    const logsStopped = brakeFrom(at40With(logs), 1).lorry;
    const sandShift = sandStopped.shifts[0]?.along ?? 0;
    expect(sandShift).toBeGreaterThan(0);
    expect(sandShift).toBeLessThan((logsStopped.shifts[0]?.along ?? 0) * 0.5);
    const height = (lorry: Lorry) => {
      const pieces = lorryDeckPieces(lorry);
      return Math.max(...pieces.map((p) => p.height));
    };
    expect(height(sandStopped)).toBeLessThan(
      height({ ...sandStopped, shifts: [] }) - 0.01,
    );
  });

  it('the shifts persist across steps once stopped, and the step is deterministic', () => {
    const stopped = brakeFrom(at40With(logs), 1).lorry;
    const later = run(stopped, { key: 'on' }, 2).lorry;
    expect(later.shifts).toEqual(stopped.shifts);
    const again = brakeFrom(at40With(logs), 1).lorry;
    expect(JSON.stringify(again.shifts)).toBe(JSON.stringify(stopped.shifts));
    expect(newLorry().shifts).toEqual([]);
  });
});

describe('its crash circles', () => {
  it('cover its whole length on its centreline, nose to tailgate', () => {
    const circles = lorryCircles({ x: 3, z: -2, heading: 0.7 });
    const c = Math.cos(0.7);
    const s = Math.sin(0.7);
    const tail = LORRY_1210SE.deck.rear;
    const nose = tail + LORRY_1210SE.length;
    const points = Array.from(
      { length: Math.floor((nose - tail) / 0.25) + 1 },
      (_, k) => tail + k * 0.25,
    );
    for (const along of [...points, nose]) {
      const x = 3 + c * along;
      const z = -2 - s * along;
      expect(
        circles.some((o) => Math.hypot(x - o.x, z - o.z) <= o.r + 1e-9),
      ).toBe(true);
    }
  });
});

describe('its windscreen in a crash', () => {
  /** Coasting square into a wall 2 m ahead of its nose at `kmh`: the lorry after. */
  const into = (kmh: number) => {
    const nose = LORRY_1210SE.deck.rear + LORRY_1210SE.length;
    const world: LorryWorld = {
      ...FLAT,
      obstacles: [
        {
          kind: 'wall',
          box: { minX: nose + 2, maxX: nose + 3, minZ: -4, maxZ: 4 },
        },
      ],
      contact: contactForTests('lorry'),
    };
    return run(
      { ...started(), speed: kmh / 3.6 },
      { key: 'on', gear: 'N', handbrake: false },
      2,
      world,
    ).lorry;
  };

  it('cracks where it struck in a hard frontal crash', () => {
    const { body, crashes } = into(25);
    expect(crashes).toBeGreaterThan(0);
    expect(body.glass.windscreen).not.toBe('whole');
    expect(Math.abs(body.crack.across)).toBeLessThanOrEqual(0.4);
  });

  it('stays whole in a light knock', () => {
    const { body, crashes } = into(8);
    expect(crashes).toBeGreaterThan(0);
    expect(body.glass.windscreen).toBe('whole');
  });
});

describe('its cost', () => {
  it('steps a loaded lorry in well under its 0.5 ms a frame budget', () => {
    let lorry = started(loaded(1));
    const t0 = performance.now();
    for (let k = 0; k < 600; k += 1)
      lorry = stepLorry(
        lorry,
        {
          ...LORRY_IDLE,
          key: 'on',
          gear: '2',
          throttle: 0.5,
          handbrake: false,
          manualClutch: false,
        },
        1 / 60,
        FLAT,
      );
    const perFrame = (performance.now() - t0) / 600;
    expect(perFrame).toBeLessThan(0.5);
  });
});
