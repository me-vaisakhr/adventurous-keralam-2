import { buildRoute, indexAt } from '../../road/route.js';
import { RoadError } from '../../road/network.js';
import type { Spot } from '../../village.js';
import type { CompiledWorld } from '../compile.js';
import { backLegs } from '../stands.js';
import { furnitureClearance } from './clearance.js';
import {
  KERB,
  KM_STONE,
  LETTER_BOX,
  NAME_BOARD,
  ROADSIDE_SLIDE,
  SMALL_STONE,
  STONE_STEP,
} from './compile.js';

export type RoadsideCheck =
  | 'furniture-clearance'
  | 'milestone-sequence'
  | 'stop-spacing';

export interface RoadsideIssue {
  check: RoadsideCheck;
  place: string;
  item: string;
  x: number;
  z: number;
  message: string;
}

/** The longest a bus route may run between stops (m; the record's 1.2 km). */
export const STOP_SPACING = 1200;

/** The roadside's checks (record: art/records/m12-roadside-furniture.md, "New checkWorld checks"). */
export function checkRoadside(world: CompiledWorld): RoadsideIssue[] {
  const roadside = world.roadside;
  const found: RoadsideIssue[] = roadside.faults.map((f) => ({ ...f }));
  const issue = (
    check: RoadsideCheck,
    place: string,
    item: string,
    at: Spot,
    message: string,
  ) => found.push({ check, place, item, x: at.x, z: at.z, message });
  const clear = furnitureClearance(world, world.power, world.plants);
  const test = (
    place: string,
    item: string,
    at: Spot,
    radius: number,
    ask = {},
  ) => {
    const problem = clear(at.x, at.z, radius, ask);
    if (problem)
      issue('furniture-clearance', place, item, at, `stands on ${problem}`);
  };

  for (const m of roadside.milestones)
    test(
      'links',
      `${m.run}/${m.index}`,
      m,
      (m.kind === 'km' ? KM_STONE.width : SMALL_STONE.width) / 2,
    );
  for (const b of roadside.boards)
    for (const post of b.posts) test(b.place, b.id, post, NAME_BOARD.post);
  for (const box of roadside.letterBoxes)
    test(
      box.place,
      box.id,
      box,
      LETTER_BOX[box.kind].radius,
      box.plot ? { plot: box.plot } : {},
    );
  for (const k of roadside.kerbs)
    for (const p of k.points)
      test(
        'links',
        `kerb@${k.junction}/${k.road}/${k.side}`,
        p,
        KERB.width / 2,
        { kerb: true },
      );

  // milestone-sequence: each run's stones in order along it, every step there once, each counting true.
  const runs = new Map<string, typeof roadside.milestones>();
  for (const m of roadside.milestones)
    runs.set(m.run, [...(runs.get(m.run) ?? []), m]);
  for (const [run, stones] of runs) {
    const sorted = [...stones].sort((a, b) => a.along - b.along);
    sorted.forEach((m, i) => {
      const count =
        m.kind === 'km' ? Math.abs(m.index) / 5 : (Math.abs(m.index) % 5) * 2;
      if (m.count !== count || (m.kind === 'km') !== (m.index % 5 === 0))
        issue(
          'milestone-sequence',
          'links',
          `${run}/${m.index}`,
          m,
          `counts ${m.count}, should count ${count}`,
        );
      const prev = sorted[i - 1];
      if (!prev) return;
      const step = prev.index === -1 && m.index === 1 ? 2 : 1;
      const gap = m.along - prev.along;
      if (m.index - prev.index !== step)
        issue(
          'milestone-sequence',
          'links',
          `${run}/${m.index}`,
          m,
          `follows stone ${prev.index}: a count skipped or repeated`,
        );
      else if (Math.abs(gap - step * STONE_STEP) > 2 * ROADSIDE_SLIDE)
        issue(
          'milestone-sequence',
          'links',
          `${run}/${m.index}`,
          m,
          `${gap.toFixed(0)} m from the stone before it`,
        );
    });
  }

  // stop-spacing: every bus route stops at least every 1.2 km, an out-and-back run's back run too (`<id>/back`).
  const busRuns = world.routes.flatMap((r) =>
    r.vehicle !== 'bus'
      ? []
      : [
          { id: r.id, legs: r.legs, loop: r.loop },
          ...(r.stands?.length === 2
            ? [{ id: `${r.id}/back`, legs: backLegs(r.legs), loop: false }]
            : []),
        ],
  );
  for (const config of busRuns) {
    let route;
    try {
      route = buildRoute(world.network, config.legs, config.loop);
    } catch (error) {
      if (!(error instanceof RoadError)) throw error;
      continue; // route-broken reports it.
    }
    const stops = [...route.stops].sort((a, b) => a - b);
    const gaps = stops.map((s, i) => {
      const next = stops[i + 1];
      return next !== undefined
        ? { from: s, length: next - s }
        : route.loop
          ? { from: s, length: (stops[0] ?? s) + route.length - s }
          : { from: s, length: 0 };
    });
    if (stops.length === 0) gaps.push({ from: 0, length: route.length });
    for (const gap of gaps) {
      if (gap.length <= STOP_SPACING) continue;
      const i = indexAt(route, (gap.from + gap.length / 2) % route.length);
      issue(
        'stop-spacing',
        'links',
        `${config.id}@${gap.from.toFixed(0)}`,
        { x: route.x[i] ?? 0, z: route.z[i] ?? 0 },
        `${gap.length.toFixed(0)} m without a stop (limit ${STOP_SPACING} m)`,
      );
    }
  }
  return found;
}
