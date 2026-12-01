import { describe, expect, it } from 'vitest';
import {
  botMover,
  newBot,
  planBot,
  stepKinematic,
  type Bot,
  type BotKind,
} from '../../road/bot.js';
import { buildNetwork } from '../../road/network.js';
import { buildRoute, routePoint } from '../../road/route.js';
import { offLine, planFrom } from './drivers/drive.test-support.js';
import { bigMapGround } from './ground.js';
import { toKit, toPhysical } from './physical.js';
import type { TrafficModel } from './wire.js';

const STEP = 0.1;
/** Handed over this far along (m), every kind up to its pace by then; 5 s compared with the kit on the straight. */
const HAND_OVER = 250;
const COMPARED = 50;
/** The land's height (m). */
const UP = 20;
/** Then on through the bend (at 400 m) for this many plans. */
const ON = 600;

/** A main road east 400 m, then 150 m on bending 45° to the left, on flat land 20 m up (the sims set down on it). */
function course() {
  const network = buildNetwork({
    land: () => UP,
    nodes: [
      { id: 'a', x: 0, z: 0, height: UP },
      { id: 'b', x: 400, z: 0, height: UP },
      { id: 'c', x: 506, z: -106, height: UP },
    ],
    roads: [
      { id: 'east', name: 'East', kind: 'main', from: 'a', to: 'b' },
      { id: 'bend', name: 'Bend', kind: 'main', from: 'b', to: 'c' },
    ],
  });
  const route = buildRoute(
    network,
    [
      { road: 'east', dir: 1 },
      { road: 'bend', dir: 1 },
    ],
    false,
  );
  return { network, bot: (kind: BotKind) => newBot('driver', kind, route, 10) };
}

const MODELS: readonly [TrafficModel, BotKind][] = [
  ['bicycle', 'bicycle'],
  ['bullet', 'motorbike'],
  ['chetak', 'motorbike'],
  ['auto', 'auto'],
  ['ambassador', 'car'],
  ['taxi', 'car'],
  ['jeep', 'jeep'],
  ['bus', 'bus'],
  ['lorry', 'lorry'],
];

/** One handover on the course: the kit alone and the sim side by side for 5 s, then back to the kit. */
function handover(model: TrafficModel, kind: BotKind) {
  const { network, bot } = course();
  const ground = bigMapGround(network);
  const kit = bot(kind);
  while (kit.along < HAND_OVER) {
    planBot(network, kit, [botMover(kit)], STEP);
    stepKinematic(kit, STEP);
  }
  const driven: Bot = { ...kit, plan: { ...kit.plan } };
  const physical = toPhysical(driven, model, ground);
  const random = () => 0.5;
  let speedGap = 0;
  let worstLine = 0;
  let bendLine = 0;
  let mostSteer = 0;
  let mostLean = 0;
  let firstGap = 0;
  let speedAt5 = 0;
  /** Lit in the 5 s by day (lamps not wanted); lit at the end of the night that follows (wanted). */
  let litByDay = false;
  let litAtNight = false;
  for (let k = 0; k < COMPARED + ON; k += 1) {
    planBot(network, kit, [botMover(kit)], STEP);
    stepKinematic(kit, STEP);
    const plan = planFrom(network, driven, physical.pose());
    const lamps = k >= COMPARED;
    physical.step(plan, driven, ground, STEP, { wetness: 0, lamps }, random);
    const pose = physical.pose();
    const look = physical.look();
    if (!lamps && look.lamps) litByDay = true;
    if (lamps) litAtNight = look.lamps;
    if (k === 0) firstGap = Math.hypot(pose.x - kit.x, pose.z - kit.z);
    if (k < COMPARED)
      speedGap = Math.max(speedGap, Math.abs(pose.speed - kit.speed));
    if (k === COMPARED - 1) speedAt5 = pose.speed;
    if (driven.along > driven.route.length - 20) break;
    const off = offLine(driven, pose);
    if (k < COMPARED) worstLine = Math.max(worstLine, off);
    else bendLine = Math.max(bendLine, off);
    mostSteer = Math.max(mostSteer, Math.abs(look.steer));
    mostLean = Math.max(mostLean, Math.abs(look.lean));
  }
  const pose = physical.pose();
  toKit(physical, driven);
  const p = routePoint(driven.route, driven.along, driven.lateral);
  const along = (pose.x - p.x) * p.dx + (pose.z - p.z) * p.dz;
  return {
    speedAt5,
    firstGap,
    speedGap,
    worstLine,
    bendLine,
    mostSteer,
    mostLean,
    litByDay,
    litAtNight,
    kitSpeedGap: Math.abs(driven.speed - pose.speed),
    alongGap: Math.abs(along),
  };
}

describe.each(MODELS)(
  'the %s handed to its simulation and back',
  (model, kind) => {
    const run = handover(model, kind);

    it('takes over in place and keeps the kit’s pace and line 5 s, still running', () => {
      expect(run.firstGap).toBeLessThan(0.3);
      expect(run.speedAt5).toBeGreaterThan(2);
      expect(run.speedGap).toBeLessThan(1);
      expect(run.worstLine).toBeLessThan(0.5);
    });

    it('keeps its line on through the bend as its driver does from a start (drivers/*.test.ts)', () => {
      expect(run.bendLine).toBeLessThan(
        ['bus', 'lorry'].includes(model) ? 1.2 : 1,
      );
    });

    it('hands back to the kit where the sim has it, at its speed', () => {
      expect(run.kitSpeedGap).toBeLessThan(0.5);
      expect(run.alongGap).toBeLessThan(0.3);
    });

    it('has its lamps dark by day and lit by its own sim once its driver switches them on (the dynamo for the bicycle)', () => {
      expect(run.litByDay).toBe(false);
      expect(run.litAtNight).toBe(true);
    });

    it('turns its wheel into the bend, and a two-wheeler leans', () => {
      expect(run.mostSteer).toBeGreaterThan(0.01);
      if (['bicycle', 'bullet', 'chetak'].includes(model))
        expect(run.mostLean).toBeGreaterThan(0.02);
    });
  },
);
