import { describe, expect, it } from 'vitest';
import {
  aquaplaneSpeed,
  CAR_TYRE,
  contactPatch,
  hoopStableSpeed,
  leakDown,
  pumpStroke,
  rollingResistance,
  stepHoop,
  stoppingDistance,
  beadRollsOff,
  blowOutRate,
  edgeHit,
  flatSpotDepth,
  treadSeparationRate,
  treadWear,
  tyreHeat,
  TYRE_FAULTS,
  TYRE_KINDS,
  TYRE_SIZES,
  sectionHeight,
  pumpStroke as pump,
  valveTearRate,
  tyreGrip,
  loadedRadius,
  rimFlange,
  tyreDrop,
  tyreRolling,
  type Hoop,
} from './tyre.js';

describe('car tyre', () => {
  it('squashes more as it goes soft, and a flat still stands on its carcass', () => {
    const full = contactPatch(CAR_TYRE.quarter, CAR_TYRE.working);
    const soft = contactPatch(CAR_TYRE.quarter, 80);
    const flat = contactPatch(CAR_TYRE.quarter, 0);
    expect(full.length).toBeGreaterThan(0.08);
    expect(full.length).toBeLessThan(0.15);
    expect(soft.squash).toBeGreaterThan(full.squash);
    expect(flat.squash).toBeGreaterThan(soft.squash);
    expect(flat.squash).toBeLessThan(CAR_TYRE.diameter / 2 - CAR_TYRE.rim);
  });

  it('a nail empties it in minutes; a foot pump takes over a hundred strokes', () => {
    expect(leakDown(CAR_TYRE.working, 600, 'nail')).toBeLessThan(20);
    expect(leakDown(CAR_TYRE.working, 3600, 'slow')).toBeGreaterThan(160);
    let kPa = 0;
    let strokes = 0;
    while (kPa < CAR_TYRE.working) {
      kPa = pumpStroke(kPa);
      strokes += 1;
    }
    expect(strokes).toBeGreaterThan(100);
    expect(strokes).toBeLessThan(200);
  });

  it('grips best on dry tar, a bald tyre loses its wet grip, and soft tyres drag', () => {
    expect(tyreGrip('tar', 0, 1)).toBeGreaterThan(tyreGrip('laterite', 0, 1));
    expect(tyreGrip('mud', 1, 1)).toBeLessThan(0.3);
    expect(tyreGrip('tar', 1, 0)).toBeLessThan(tyreGrip('tar', 1, 1) * 0.6);
    expect(rollingResistance('tar', 80)).toBeGreaterThan(
      rollingResistance('tar', CAR_TYRE.working),
    );
    // From 50 km/h on dry tar: about 12 m; on wet laterite much further.
    expect(stoppingDistance(50 / 3.6, tyreGrip('tar', 0, 1))).toBeCloseTo(
      12.3,
      0,
    );
    expect(
      stoppingDistance(50 / 3.6, tyreGrip('laterite', 1, 0.5)),
    ).toBeGreaterThan(25);
    // Horne: about 80 km/h at 24 psi; sooner bald.
    expect(aquaplaneSpeed(CAR_TYRE.working, 1) * 3.6).toBeCloseTo(81.7, 0);
    expect(aquaplaneSpeed(CAR_TYRE.working, 0)).toBeLessThan(
      aquaplaneSpeed(CAR_TYRE.working, 1),
    );
  });

  it('a rolled tyre stays up while fast, then wobbles over and falls', () => {
    let hoop: Hoop = {
      speed: 3,
      lean: 0.05,
      leanRate: 0,
      heading: 0,
      fallen: false,
    };
    let upright = 0;
    for (let t = 0; t < 30 && !hoop.fallen; t += 0.01) {
      hoop = stepHoop(hoop, 0.01, 0.03);
      if (hoop.speed > hoopStableSpeed())
        upright = Math.max(upright, Math.abs(hoop.lean));
    }
    expect(upright).toBeLessThan(0.2);
    expect(hoop.fallen).toBe(true);
  });

  it('runs about 30 °C over the air at 80 km/h; soft and overloaded it runs hot and may blow out', () => {
    const fine = tyreHeat(CAR_TYRE.working, CAR_TYRE.quarter, 22);
    expect(fine).toBeGreaterThan(25);
    expect(fine).toBeLessThan(35);
    const abused = tyreHeat(90, CAR_TYRE.quarter * 1.5, 28);
    expect(abused).toBeGreaterThan(fine * 2);
    expect(blowOutRate(30 + fine, false, false)).toBe(0);
    expect(blowOutRate(30 + abused, false, false)).toBeGreaterThan(0);
    expect(blowOutRate(105, true, true)).toBeGreaterThan(
      blowOutRate(105, false, false) * 50,
    );
    expect(treadSeparationRate(100, true)).toBeGreaterThan(0);
    expect(treadSeparationRate(100, false)).toBe(0);
  });

  it('a pothole hit soft pinches the tube; harder breaks cords; at full pressure a small edge is nothing', () => {
    expect(edgeHit(80, CAR_TYRE.quarter, 0.12, 15).pinch).toBe(true);
    // Pumped up, the same hit at 80 km/h just survives.
    expect(edgeHit(CAR_TYRE.working, CAR_TYRE.quarter, 0.12, 22).pinch).toBe(
      false,
    );
    expect(edgeHit(80, CAR_TYRE.quarter, 0.15, 20).bulge).toBe(true);
    expect(edgeHit(CAR_TYRE.working, CAR_TYRE.quarter, 0.05, 5).pinch).toBe(
      false,
    );
  });

  it('soft, it rolls its bead off in a hard turn and tears its valve; well pumped, neither', () => {
    expect(beadRollsOff(50, 0.6 * 9.81)).toBe(true);
    expect(beadRollsOff(CAR_TYRE.working, 0.8 * 9.81)).toBe(false);
    expect(valveTearRate(30, 12)).toBeGreaterThan(0);
    expect(valveTearRate(CAR_TYRE.working, 12)).toBe(0);
  });

  it('wears its shoulders soft and its centre hard, faster on laterite; a skid grinds a flat spot', () => {
    const soft = treadWear(100, CAR_TYRE.quarter, 'tar');
    const hard = treadWear(220, CAR_TYRE.quarter, 'tar');
    expect(soft.shoulder).toBeGreaterThan(soft.centre);
    expect(hard.centre).toBeGreaterThan(hard.shoulder);
    expect(treadWear(165, CAR_TYRE.quarter, 'laterite').centre).toBeGreaterThan(
      treadWear(165, CAR_TYRE.quarter, 'tar').centre,
    );
    // About 40,000 km of tread at the working pressure.
    expect(
      CAR_TYRE.tread / treadWear(165, CAR_TYRE.quarter, 'tar').centre / 1000,
    ).toBeCloseTo(40000, -3);
    expect(flatSpotDepth(10) * 1000).toBeCloseTo(3);
    expect(Object.keys(TYRE_FAULTS)).toHaveLength(12);
  });

  it('every kind of tyre squashes about a sixth of its section under its own load, at its own pressure', () => {
    for (const kind of TYRE_KINDS) {
      const size = TYRE_SIZES[kind];
      const share =
        contactPatch(size.load, size.working, size).squash /
        sectionHeight(size);
      expect(share).toBeGreaterThan(0.1);
      expect(share).toBeLessThan(0.22);
    }
  });

  it('a cycle tyre pumps up in about 45 strokes of a hand pump; a bus tyre would take some 2000: a compressor’s job', () => {
    const strokes = (kind: (typeof TYRE_KINDS)[number]) => {
      const size = TYRE_SIZES[kind];
      let kPa = 0;
      let count = 0;
      while (kPa < size.working && count < 5000) {
        kPa = pump(kPa, size);
        count += 1;
      }
      return count;
    };
    expect(strokes('bicycle')).toBeLessThan(60);
    expect(strokes('bus')).toBeGreaterThan(1500);
  });

  it('a nail empties a cycle tyre in under a minute, a bus tyre over a quarter hour', () => {
    const toThird = (kind: (typeof TYRE_KINDS)[number]) => {
      const size = TYRE_SIZES[kind];
      return leakDown(size.working, 60, 'nail', size) / size.working;
    };
    expect(toThird('bicycle')).toBeLessThan(0.15);
    expect(toThird('bus')).toBeGreaterThan(0.9);
  });

  it('a 12 cm pothole edge pinches a cycle tyre even slowly; a bus tyre takes it at 60 km/h', () => {
    const { bicycle, bus, scooter } = TYRE_SIZES;
    expect(
      edgeHit(bicycle.working, bicycle.load, 0.12, 5.6, bicycle).pinch,
    ).toBe(true);
    expect(edgeHit(bus.working, bus.load, 0.12, 16.7, bus).pinch).toBe(false);
    expect(
      edgeHit(scooter.working, scooter.load, 0.12, 16.7, scooter).pinch,
    ).toBe(true);
  });
});

describe('the loaded radius: what the tyre leaves its corner', () => {
  it('falls as the pressure falls, down to the folded rubber flat and to the rim once that is chewed away', () => {
    const load = CAR_TYRE.quarter;
    const radii = [CAR_TYRE.working, 120, 80, 40, 10, 0].map((kPa) =>
      loadedRadius(kPa, load),
    );
    for (let k = 1; k < radii.length; k += 1)
      expect(radii[k]).toBeLessThan(radii[k - 1] ?? 0);
    // Pumped right it stands about 2 cm squashed; flat it rides about 3 cm of folded rubber over the rim's seat.
    expect(CAR_TYRE.diameter / 2 - (radii[0] ?? 0)).toBeCloseTo(0.02, 2);
    const flat = loadedRadius(0, load);
    expect(flat - CAR_TYRE.rim).toBeGreaterThan(0.02);
    expect(flat - CAR_TYRE.rim).toBeLessThan(0.04);
    // Its rubber chewed away, the rim's flange is on the road.
    expect(loadedRadius(0, load, CAR_TYRE, 1)).toBeCloseTo(
      CAR_TYRE.rim + rimFlange(),
      6,
    );
    expect(loadedRadius(0, load, CAR_TYRE, 0.5)).toBeLessThan(flat);
    expect(loadedRadius(0, load, CAR_TYRE, 0.5)).toBeGreaterThan(
      CAR_TYRE.rim + rimFlange(),
    );
  });

  it('drops a corner nothing pumped right, about 1.5 cm soft at 80 kPa, about 9 cm flat and 10 cm on the rim', () => {
    const load = CAR_TYRE.quarter;
    expect(tyreDrop(CAR_TYRE.working, load)).toBe(0);
    expect(tyreDrop(CAR_TYRE.working + 30, load)).toBe(0);
    expect(tyreDrop(80, load)).toBeGreaterThan(0.01);
    expect(tyreDrop(80, load)).toBeLessThan(0.02);
    expect(tyreDrop(0, load)).toBeGreaterThan(0.08);
    expect(tyreDrop(0, load)).toBeLessThan(0.095);
    expect(tyreDrop(0, load, CAR_TYRE, 1)).toBeGreaterThan(0.095);
    expect(tyreDrop(0, load, CAR_TYRE, 1)).toBeLessThan(0.11);
  });

  it('rolls ever harder as it goes soft and, on the bare rim, far harder', () => {
    const right = tyreRolling('tar', CAR_TYRE.working);
    expect(right).toBeCloseTo(rollingResistance('tar', CAR_TYRE.working), 9);
    expect(tyreRolling('tar', 0)).toBeGreaterThan(right * 2.5);
    expect(tyreRolling('tar', 0, 1)).toBeGreaterThan(
      tyreRolling('tar', 0) * 2.5,
    );
    expect(tyreRolling('mud', 0, 1)).toBeGreaterThan(tyreRolling('tar', 0, 1));
  });
});
