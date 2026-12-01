import { describe, expect, it } from 'vitest';
import { bodyRadius, CATTLE_EGRET, insideSomething, newBird, stepBirds, type BirdGrazer, type BirdWorld } from '../movement.js';

describe('a cattle egret’s day by the cows', () => {
  it('off the roost in the morning, with the cows all day, flushed by the dog, back to roost at dusk', () => {
    const cows: BirdGrazer[] = [
      { id: 'cow-1', x: 0, z: 0, heading: 0, speed: 0.15, grazing: true, swish: false, radius: 0.6, height: 1.1 },
      { id: 'cow-2', x: 6, z: 4, heading: 1, speed: 0.1, grazing: true, swish: false, radius: 0.6, height: 1.1 },
    ];
    const world: BirdWorld = {
      clock: 0, hour: 6, month: 6, rain: 0, threats: [], grazers: cows, objects: [],
      perches: [
        { id: 'colony-1', kind: 'roost', x: 40, y: 9, z: 30 },
        { id: 'colony-2', kind: 'roost', x: 41, y: 9, z: 30 },
      ],
      water: () => 0, open: (x, z) => Math.abs(x) < 100 && Math.abs(z) < 100,
    };
    const birds = [newBird('e1', CATTLE_EGRET, { x: 40, z: 30 }, 1), newBird('e2', CATTLE_EGRET, { x: 41, z: 30 }, 2)];
    for (const [i, bird] of birds.entries()) {
      bird.mode = 'perched';
      bird.perch = `colony-${i + 1}`;
      bird.activity = 'roost';
      bird.y = 9;
    }
    const specs = new Map([[CATTLE_EGRET.id, CATTLE_EGRET]]);
    const seen = new Set<string>();
    const dt = 0.1;
    // 06:00 to 19:00 in game time, 1 s of game = 60 s of the day (the stage's clock rate).
    for (let t = 0; t < 13 * 60; t += dt) {
      world.clock = t;
      world.hour = 6 + t / 60;
      cows.forEach((cow) => { cow.x += Math.cos(cow.heading) * cow.speed * dt; cow.z -= Math.sin(cow.heading) * cow.speed * dt; });
      world.threats = world.hour > 12 && world.hour < 12.05 ? [{ id: 'dog', kind: 'dog', x: (cows[0]?.x ?? 0) - 6, z: cows[0]?.z ?? 0, vx: 5, vz: 0, radius: 0.3, height: 0.6, noise: 25 }] : [];
      stepBirds(birds, specs, world, dt);
      for (const bird of birds) seen.add(bird.activity);
    }
    for (const activity of ['roost', 'travel', 'forage', 'flee']) expect(seen.has(activity)).toBe(true);
    for (const bird of birds) {
      expect(bird.activity).toBe('roost');
      expect(bird.mode).toBe('perched');
      // ~2 catches a minute of game clock beside the cows.
      expect(bird.eaten).toBeGreaterThan(5);
    }
  });

  it('five egrets at two cows by a wall and a tree: no frame has two overlapping or one inside anything', () => {
    const cows: BirdGrazer[] = [
      { id: 'cow-1', x: 0, z: 0, heading: 0, speed: 0.15, grazing: true, swish: false, radius: 0.6, height: 1.1 },
      { id: 'cow-2', x: 4, z: 3, heading: 2, speed: 0.1, grazing: true, swish: false, radius: 0.6, height: 1.1 },
    ];
    const world: BirdWorld = {
      clock: 0, hour: 10, month: 6, rain: 0, threats: [], grazers: cows, perches: [],
      objects: [
        { id: 'wall', kind: 'wall', x: 8, z: 0, shape: { halfX: 0.15, halfZ: 6 }, bottom: 0, top: 1.8, opacity: 1 },
        { id: 'tree', kind: 'trunk', x: -4, z: 2, shape: { radius: 0.35 }, bottom: 0, top: 4, opacity: 1 },
      ],
      water: () => 0, open: (x, z) => Math.abs(x) < 60 && Math.abs(z) < 60,
    };
    const birds = [0, 1, 2, 3, 4].map((i) => newBird(`e${i}`, CATTLE_EGRET, { x: -2 + i, z: -3 }, i + 1));
    const specs = new Map([[CATTLE_EGRET.id, CATTLE_EGRET]]);
    const r = bodyRadius(CATTLE_EGRET);
    for (let t = 0; t < 180; t += 0.05) {
      world.clock = t;
      cows.forEach((cow) => { cow.x += Math.cos(cow.heading) * cow.speed * 0.05; cow.z -= Math.sin(cow.heading) * cow.speed * 0.05; });
      // A dog runs through at 60 s.
      world.threats = t > 60 && t < 64 ? [{ id: 'dog', kind: 'dog', x: -10 + (t - 60) * 5, z: 0, vx: 5, vz: 0, radius: 0.3, height: 0.6, noise: 25 }] : [];
      stepBirds(birds, specs, world, 0.05);
      for (const bird of birds) {
        if (bird.mode === 'perched') continue;
        expect(insideSomething(bird.x, bird.mode === 'air' ? bird.y : 0.05, bird.z, r * 0.8, world)).toBe(false);
        for (const other of birds) {
          if (other === bird || other.mode !== bird.mode) continue;
          const gap = Math.hypot(bird.x - other.x, bird.mode === 'air' ? bird.y - other.y : 0, bird.z - other.z);
          // Eased apart each step: never closer than half the keeping distance.
          expect(gap).toBeGreaterThan(bird.mode === 'air' ? 0.3 : CATTLE_EGRET.body.length * 0.5);
        }
      }
    }
  });
});
