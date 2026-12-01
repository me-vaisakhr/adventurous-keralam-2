// The stuck audit (2026-11-14): where can a player not go that they should? Run on demand, not in CI (it walks the
// whole map): STUCK_AUDIT=1 npx vitest run packages/simulation/src/obstacle/stuck-audit.test.ts
// It writes its findings to STUCK_AUDIT_OUT (JSON) and fails if any are found.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  isFaceAhead,
  isWorldSolid,
  moveBody,
  stepGrade,
  type Position,
} from '../movement.js';
import { HOUSE_COLLISION } from '../house-collision.generated.js';
import { HOUSE_PLACEMENTS, stepThroughHouse } from '../house-placement.js';
import { isKitSolid, KIT_BUILDINGS, stepThroughKit } from '../kit-village.js';
import { isTooSteep } from '../slope.js';
import { inLegacy, isDeepWater, useWalkWorld } from '../walk-world.js';
import { buildWalkGrid } from '../world/walk-grid.js';
import { compileWorld } from '../world/compile.js';
import { WORLD } from '../world/world.js';
import { toVillage, turnDirection } from '../buildings/index.js';
import { STANDING_RADIUS } from '../first-locality.js';
import { mulberry32 } from '../world/bots/needs.js';
import { ADULT } from './body.js';
import { groundOf, obstacleField } from './field.js';
import { react } from './react.js';

interface Finding {
  kind: 'stair-up' | 'stair-down' | 'open-cell';
  where: string;
  at: { x: number; z: number; level: number };
  heading: { x: number; z: number };
  /** What each rule said about the refused step. */
  why: Record<string, unknown>;
}

const TICK = 1 / 30;
const WALK = 1.4;

/** Walks along (dx, dz) for `seconds` as the server does for a player; where they end. */
function walk(from: Position, dx: number, dz: number, seconds: number) {
  let at = from;
  for (let t = 0; t < seconds / TICK; t++)
    at = moveBody(
      at,
      { sequence: 1, x: dx, z: dz },
      TICK,
      WALK,
      undefined,
      [],
      {
        body: ADULT,
      },
    ).position;
  return at;
}

/** Every rule's word on a step from `at` along (dx, dz), to name why it was refused. */
function why(at: Position, dx: number, dz: number): Record<string, unknown> {
  const to = { x: at.x + dx * 0.05, z: at.z + dz * 0.05 };
  const kit = stepThroughKit(at, to, STANDING_RADIUS);
  const house = stepThroughHouse(
    kit !== 'blocked' && !kit.decided ? { ...at, level: kit.level } : at,
    to,
    STANDING_RADIUS,
  );
  const compiled = inLegacy(to) ? undefined : walkWorldOf;
  return {
    legacy: inLegacy(to),
    kit,
    house,
    worldSolid: isWorldSolid(to, at),
    kitSolid: isKitSolid(to, STANDING_RADIUS),
    steep: isTooSteep(stepGrade(at, to)),
    face: isFaceAhead(at, to),
    grade: Number(stepGrade(at, to).toFixed(3)),
    deep: isDeepWater(to),
    react: compiled ? react(ADULT, at, to, groundOf(compiled)).kind : '-',
  };
}

let walkWorldOf: ReturnType<typeof compileWorld> | undefined;

describe.runIf(process.env.STUCK_AUDIT)('the stuck audit', () => {
  it('walks every stair up and down, and out of open walk-grid cells every open way', () => {
    const world = compileWorld(WORLD);
    walkWorldOf = world;
    useWalkWorld(world);
    const grid = buildWalkGrid(world);
    const movingIds = new Set(
      [...obstacleField(world).moving].map((o) => o.id),
    );
    const found: Finding[] = [];

    // Stairs: the authored houses' (their local frame is turned half round) and the kit's.
    const flights: {
      where: string;
      start: { x: number; z: number };
      dir: { x: number; z: number };
      run: number;
    }[] = [];
    for (const p of HOUSE_PLACEMENTS)
      for (const f of HOUSE_COLLISION[p.asset].flights)
        flights.push({
          where: `${p.id}`,
          start: { x: p.x - f.start.x, z: p.z - f.start.z },
          dir: { x: -f.direction.x, z: -f.direction.z },
          run: f.run,
        });
    for (const b of KIT_BUILDINGS)
      for (const f of b.layout.flights)
        if (f.id !== 'steps')
          flights.push({
            where: `${b.placement.id}/${f.id}`,
            start: toVillage(b.placement, f.start),
            dir: turnDirection(b.placement, f.direction),
            run: f.run,
          });
    for (const f of flights) {
      const foot = {
        x: f.start.x - f.dir.x * 0.4,
        z: f.start.z - f.dir.z * 0.4,
      };
      const top = walk(foot, f.dir.x, f.dir.z, (f.run + 1.2) / WALK);
      if ((top.level ?? 0) < 1) {
        found.push({
          kind: 'stair-up',
          where: f.where,
          at: { x: top.x, z: top.z, level: top.level ?? 0 },
          heading: f.dir,
          why: why(top, f.dir.x, f.dir.z),
        });
        continue;
      }
      const down = walk(top, -f.dir.x, -f.dir.z, (f.run + 1.6) / WALK);
      if ((down.level ?? 0) !== 0)
        found.push({
          kind: 'stair-down',
          where: f.where,
          at: { x: down.x, z: down.z, level: down.level ?? 0 },
          heading: { x: -f.dir.x, z: -f.dir.z },
          why: why(down, -f.dir.x, -f.dir.z),
        });
    }

    // Open cells: from a cell's middle, a metre towards each open neighbour should take a walker at least 0.3 m.
    const random = mulberry32(20261114);
    const ways = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    const SAMPLES = Number(process.env.STUCK_AUDIT_SAMPLES ?? 20000);
    for (let n = 0, tries = 0; n < SAMPLES && tries < SAMPLES * 50; tries++) {
      const c = Math.floor(random() * grid.columns);
      const r = Math.floor(random() * grid.rows);
      const i = r * grid.columns + c;
      if (grid.blocked[i] || grid.region[i] !== grid.mainRegion) continue;
      n += 1;
      const at = { x: grid.minX + c + 0.5, z: grid.minZ + r + 0.5 };
      for (const [dx, dz] of ways) {
        const nc = c + dx;
        const nr = r + dz;
        const j = nr * grid.columns + nc;
        if (nc < 0 || nr < 0 || nc >= grid.columns || nr >= grid.rows) continue;
        // Only plain neighbours: open, on the same region, no climb or duck between them.
        if (grid.blocked[j] || grid.region[j] !== grid.mainRegion) continue;
        if (Math.abs((grid.top[j] ?? 0) - (grid.top[i] ?? 0)) > 3) continue;
        if ((grid.head[j] ?? 0) > 0 || (grid.head[i] ?? 0) > 0) continue;
        // Parked vehicles drive off: the grid leaves them to the live query, by design.
        let parked = false;
        groundOf(world).near(at.x + dx * 0.5, at.z + dz * 0.5, 1, (o) => {
          if (movingIds.has(o.id)) parked = true;
        });
        if (parked) continue;
        const end = walk(at, dx, dz, 1 / WALK);
        const moved = Math.hypot(end.x - at.x, end.z - at.z);
        if (moved < 0.3)
          found.push({
            kind: 'open-cell',
            where: inLegacy(at) ? 'today-village' : 'big-map',
            at: { x: at.x, z: at.z, level: 0 },
            heading: { x: dx, z: dz },
            why: { moved: Number(moved.toFixed(2)), ...why(end, dx, dz) },
          });
      }
    }
    useWalkWorld(undefined);
    if (process.env.STUCK_AUDIT_OUT)
      writeFileSync(
        process.env.STUCK_AUDIT_OUT,
        JSON.stringify({ flights: flights.length, found }, null, 1),
      );
    // Known and right: today's village's walk grid takes its solids but not its slopes, so it calls the foot of this
    // laterite face (1.9 m) open; the player is rightly refused.
    const known = (f: Finding) =>
      f.kind === 'open-cell' &&
      f.where === 'today-village' &&
      Math.abs(f.at.x + 44.5) < 0.01 &&
      Math.abs(f.at.z + 96.5) < 0.01;
    expect(found.filter((f) => !known(f))).toEqual([]);
  }, 1_800_000);
});
