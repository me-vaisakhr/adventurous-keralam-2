import { describe, expect, it } from 'vitest';
import {
  crotonColour,
  grassHeads,
  grassHeight,
  leafShreds,
  mimosaOpen,
  pathRecovered,
  plantainAt,
  plantainFails,
  plantainLeaves,
  leafWindDose,
  plantainTopples,
  riceAt,
  shredDose,
  STEMS,
  stemLean,
  stemPeriod,
  stepStem,
} from './plant-life.js';
import { MID_MONTH } from './sun.js';

const month = (index: number) => MID_MONTH[index] ?? 1;

describe('small plants', () => {
  it('grows grass fast in the monsoon and barely in the dry months, levelling off', () => {
    const wet = grassHeight(month(7), 20);
    const dry = grassHeight(month(2), 20);
    expect(wet).toBeGreaterThan(dry * 2);
    expect(grassHeight(month(7), 400)).toBeLessThan(0.51);
    expect(grassHeight(month(7), 0)).toBeCloseTo(0.03, 2);
    expect(grassHeads(month(10))).toBeGreaterThan(0.5);
    expect(grassHeads(month(4))).toBe(0);
  });
  it('greens a worn path over faster in wet weather', () => {
    expect(pathRecovered(1, 20, month(7))).toBeLessThan(
      pathRecovered(1, 20, month(2)),
    );
  });
  it('folds the touch-me-not at a touch and at night, opening again over minutes', () => {
    expect(mimosaOpen(10, Infinity)).toBe(1);
    expect(mimosaOpen(10, 3)).toBe(0);
    expect(mimosaOpen(10, 300)).toBeGreaterThan(0.3);
    expect(mimosaOpen(10, 300)).toBeLessThan(0.6);
    expect(mimosaOpen(22, Infinity)).toBe(0);
  });
  it('grows rice from nursery to bowed golden heads', () => {
    expect(riceAt(10).stage).toBe('nursery');
    expect(riceAt(60).tillers).toBeGreaterThan(riceAt(36).tillers);
    expect(riceAt(80).heads).toBeGreaterThan(0);
    expect(riceAt(125).grain).toBe(1);
    expect(riceAt(125).bow).toBe(1);
    expect(riceAt(125).height).toBeGreaterThan(0.8);
  });
  it('brightens a croton in the sun', () => {
    expect(crotonColour(8)).toBeGreaterThan(crotonColour(1));
  });
  it('grows a plantain to a bunch, shreds its leaves in wind and topples it when heavy', () => {
    expect(plantainAt(100).bunch).toBe(0);
    expect(plantainAt(300).bunch).toBeGreaterThan(0.5);
    expect(plantainAt(230).bud).toBe(true);
    expect(leafShreds(shredDose(8, 10))).toBeGreaterThan(
      leafShreds(shredDose(4, 10)),
    );
    expect(plantainTopples(1, 1, false)).toBeLessThan(
      plantainTopples(0, 0, false),
    );
    expect(plantainTopples(1, 1, true)).toBe(Infinity);
  });
});

describe('slender stems in the wind', () => {
  it('leans an arecanut far more than a coconut, growing with the square of the wind', () => {
    const areca = stemLean(STEMS.arecanut, 10);
    expect(areca).toBeGreaterThan(0.4);
    expect(areca).toBeLessThan(1.5);
    expect(stemLean(STEMS.arecanut, 20) / areca).toBeCloseTo(4, 1);
    expect(stemLean(STEMS.coconut, 10)).toBeLessThan(areca / 4);
  });
  it('rocks at its own slow period, settling to its lean in a steady wind', () => {
    const period = stemPeriod(STEMS.arecanut);
    expect(period).toBeGreaterThan(2.5);
    expect(period).toBeLessThan(6);
    let state = { x: 0, z: 0, vx: 0, vz: 0 };
    let most = 0;
    for (let t = 0; t < 10; t += 0.05) {
      state = stepStem(state, STEMS.arecanut, { x: 8, z: 0 }, 0.05);
      most = Math.max(most, state.x);
    }
    // A sudden wind overshoots its lean, then it settles.
    expect(most).toBeGreaterThan(stemLean(STEMS.arecanut, 8) * 1.3);
    for (let t = 0; t < 120; t += 0.05)
      state = stepStem(state, STEMS.arecanut, { x: 8, z: 0 }, 0.05);
    expect(state.x).toBeCloseTo(stemLean(STEMS.arecanut, 8), 1);
    expect(Math.abs(state.z)).toBeLessThan(1e-6);
  });
});

describe('the plantain shoot and how it gives way', () => {
  it('pushes the bud up out of the top, bends it over, opens hand after hand, then lengthens the bare stalk', () => {
    expect(plantainAt(200).shoot).toBe(0);
    expect(plantainAt(210).shoot).toBeGreaterThan(0.3);
    expect(plantainAt(210).shoot).toBeLessThan(0.6);
    expect(plantainAt(220).shoot).toBe(1);
    expect(plantainAt(222).hands).toBeLessThan(plantainAt(235).hands);
    expect(plantainAt(245).hands).toBe(9);
    expect(plantainAt(290).male).toBeGreaterThan(plantainAt(250).male);
    expect(plantainAt(300).budLength).toBeLessThan(plantainAt(240).budLength);
    expect(plantainAt(260, true).bud).toBe(false);
  });
  it('snaps partway up in a gale on firm ground, tears out on soaked ground, stands when propped', () => {
    expect(plantainFails(3, 12, 4, 0, false)).toBe('stands');
    expect(plantainFails(3, 12, 12, 0, false)).toBe('snaps');
    expect(plantainFails(3, 12, 9, 1, false)).toBe('uproots');
    expect(plantainFails(3, 12, 12, 0, true)).toBe('stands');
  });
});

describe('plantain leaves through their lives', () => {
  it('unrolls a leaf every twelve days until the shoot, then they age, yellow, die, hang and fall', () => {
    const young = plantainLeaves(96);
    expect(young.at(-1)?.stage).toBe('rolled');
    expect(young.every((leaf) => leaf.stage !== 'fallen')).toBe(true);
    const old = plantainLeaves(320);
    expect(
      old.filter((leaf) => leaf.stage === 'fallen').length,
    ).toBeGreaterThan(5);
    expect(old.some((leaf) => leaf.stage === 'dead')).toBe(true);
    expect(old.filter((leaf) => leaf.stage === 'green').length).toBeLessThan(
      young.filter((leaf) => leaf.stage === 'green').length,
    );
  });
  it('tears a leaf far more through the monsoon in the open than sheltered or in the calm months', () => {
    const monsoon = leafWindDose(152, 212, 0, 1);
    expect(leafWindDose(152, 212, 0.8, 1)).toBeLessThan(monsoon / 2);
    expect(leafWindDose(1, 60, 0, 1)).toBeLessThan(monsoon / 3);
    expect(leafWindDose(152, 212, 0, 1.5)).toBeLessThan(monsoon);
  });
});
