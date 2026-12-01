import { describe, expect, it } from 'vitest';
import { compileWorld } from './compile.js';
import { isWorldSolidAt, worldSolids } from './solids.js';
import { buildWalkGrid } from './walk-grid.js';
import { WORLD } from './world.js';

describe('what the world costs', () => {
  it('compiles, grids and answers heights fast enough', () => {
    // CPU time, not wall time: on a loaded machine the wall clock measures the other processes.
    const cpuMs = (since: ReturnType<typeof process.cpuUsage>) => {
      const used = process.cpuUsage(since);
      return (used.user + used.system) / 1000;
    };
    let cpu = process.cpuUsage();
    const world = compileWorld(WORLD);
    const compileMs = cpuMs(cpu);
    // The grid is compiled on first read (the plants keep off its wires, so they read it first).
    cpu = process.cpuUsage();
    const poles = world.power.poles.length;
    const powerMs = cpuMs(cpu);
    // The plants are scattered on first read (only callers that draw or check them pay).
    cpu = process.cpuUsage();
    const plants = world.plants.length;
    const plantsMs = cpuMs(cpu);
    // The solids (roadside and all) are gathered and filed on first ask.
    cpu = process.cpuUsage();
    const solids = worldSolids(world).solids.length;
    const solidsMs = cpuMs(cpu);
    cpu = process.cpuUsage();
    buildWalkGrid(world);
    const gridMs = cpuMs(cpu);
    const n = 100_000;
    cpu = process.cpuUsage();
    let sum = 0;
    for (let i = 0; i < n; i += 1)
      sum += world.heightAt(-1900 + (i % 3800), -1400 + ((i * 7) % 2800));
    const lookupUs = (cpuMs(cpu) * 1000) / n;
    // Solid queries clustered in the 64 m cell holding the most solids (Malayoram's bazaar: shops, poles, kerbs,
    // parked vehicles), a standing person's radius.
    cpu = process.cpuUsage();
    let hits = 0;
    for (let i = 0; i < n; i += 1)
      if (
        isWorldSolidAt(
          world,
          768 + ((i * 0.37) % 64),
          64 + ((i * 0.53) % 64),
          0.16,
          i % 2 === 0 ? 'walker' : 'vehicle',
        )
      )
        hits += 1;
    const solidUs = (cpuMs(cpu) * 1000) / n;
    console.info({
      compileMs,
      powerMs,
      plantsMs,
      gridMs,
      lookupUs,
      solidsMs,
      solidUs,
      solids,
      hits,
      plants,
      poles,
      sum,
    });
    // The 4 km × 3 km map (12 M walk cells), CPU on an unloaded Mac: compile ~300 ms cold (first in the process,
    // JIT and GC threads counted), plants ~90 ms, heightAt ~0.6–1 µs (target 2 µs). Budgets leave 2–4× headroom
    // (the plan's gate is 15 s for the grid).
    expect(compileMs).toBeLessThan(800);
    // The grid (~180 poles): ~120–160 ms on this Mac under load.
    expect(powerMs).toBeLessThan(600);
    expect(plantsMs).toBeLessThan(400);
    expect(gridMs).toBeLessThan(15000);
    expect(lookupUs).toBeLessThan(4);
    expect(solidsMs).toBeLessThan(400);
    // Solids: the index ~5 ms once the roadside is compiled; a query ~0.2 µs clustered on this Mac.
    expect(solidUs).toBeLessThan(5);
  }, 600_000);
});
