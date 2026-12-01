import { describe, expect, it } from 'vitest';
import { DEMO_NETWORK } from './demo-network.js';
import { BREAKER, BRIDGE, ROAD_KINDS } from './kinds.js';
import { groundAt, heightAt, placeAt, sampleGround, wetAt } from './ground.js';
import {
  buildNetwork,
  newHit,
  pointOn,
  roadAt,
  RoadError,
  type RoadNetworkConfig,
} from './network.js';
import { roadStructures, structureObstacles } from './structures.js';

const straight = (
  kind: 'main' | 'village' | 'laterite' | 'mud',
  features = {},
): RoadNetworkConfig => ({
  nodes: [
    { id: 'a', x: 0, z: 0, height: 0 },
    { id: 'b', x: 100, z: 0, height: 0 },
  ],
  roads: [{ id: 'r', name: 'Road', kind, from: 'a', to: 'b', ...features }],
});

describe('a road network', () => {
  it('finds where a point is on a road: along, to its right, off it', () => {
    const network = buildNetwork(straight('main'));
    const hit = newHit();
    expect(roadAt(network, 50, 0, hit)).toBe(true);
    expect(hit.s).toBeCloseTo(50, 1);
    expect(hit.across).toBeCloseTo(0, 3);
    // Along +x the right hand is +z.
    roadAt(network, 50, 2, hit);
    expect(hit.across).toBeCloseTo(2, 3);
    expect(roadAt(network, 50, 20, hit)).toBe(false);
    const road = network.roads[0];
    if (!road) throw new Error('no road');
    const p = pointOn(road, 30, -1);
    expect(p.x).toBeCloseTo(30, 3);
    expect(p.z).toBeCloseTo(-1, 3);
  });

  it('refuses unknown nodes, short roads and features off the road', () => {
    expect(() =>
      buildNetwork({
        nodes: [{ id: 'a', x: 0, z: 0, height: 0 }],
        roads: [{ id: 'r', name: 'R', kind: 'main', from: 'a', to: 'z' }],
      }),
    ).toThrow(RoadError);
    expect(() =>
      buildNetwork({
        nodes: [
          { id: 'a', x: 0, z: 0, height: 0 },
          { id: 'b', x: 3, z: 0, height: 0 },
        ],
        roads: [{ id: 'r', name: 'R', kind: 'main', from: 'a', to: 'b' }],
      }),
    ).toThrow(/5 m or more/);
    expect(() =>
      buildNetwork(
        straight('main', { features: [{ kind: 'breaker', s: 140 }] }),
      ),
    ).toThrow(/off the road/);
    expect(() =>
      buildNetwork(
        straight('main', {
          features: [{ kind: 'breaker', s: { x: 50, z: 30 } }],
        }),
      ),
    ).toThrow(/from the road/);
  });
});

describe('the ground a road makes', () => {
  it('cambers from the middle, drops to a laterite shoulder, eases into grass', () => {
    const network = buildNetwork(straight('main'));
    const { width, camber, shoulder } = ROAD_KINDS.main;
    expect(
      heightAt(network, 50, 0) - heightAt(network, 50, width / 2 - 0.001),
    ).toBeCloseTo((width / 2) * camber, 3);
    expect(groundAt(network, 50, 1)).toBe('tar');
    expect(groundAt(network, 50, width / 2 + 0.5)).toBe('laterite');
    expect(heightAt(network, 50, width / 2 + 0.01)).toBeCloseTo(
      -shoulder.drop,
      2,
    );
    expect(groundAt(network, 50, width / 2 + shoulder.width + 1)).toBe('grass');
    expect(heightAt(network, 50, 15)).toBe(0);
  });

  it('has potholes as deep as given, with gravel in them, and breakers as high', () => {
    const network = buildNetwork(
      straight('main', {
        features: [
          { kind: 'pothole', s: 30, across: 1.2, radius: 0.4, depth: 0.08 },
          { kind: 'breaker', s: 60 },
        ],
      }),
    );
    const camberAt = (across: number) =>
      (2.75 - across) * ROAD_KINDS.main.camber;
    expect(heightAt(network, 30, 1.2)).toBeCloseTo(camberAt(1.2) - 0.08, 3);
    expect(groundAt(network, 30, 1.2)).toBe('laterite');
    expect(heightAt(network, 60, 0)).toBeCloseTo(
      camberAt(0) + BREAKER.height,
      3,
    );
    expect(placeAt(network, 30, 1.2)).toBe('Road: pothole');
  });

  it('carries a bridge deck level between kerbs and parapets that are solid', () => {
    const network = buildNetwork({
      ...straight('village', {
        features: [{ kind: 'bridge', from: 40, to: 52 }],
      }),
      land: (x) => (x > 43 && x < 49 ? -1.8 : 0),
    });
    expect(heightAt(network, 46, 0)).toBeCloseTo(0, 6);
    expect(heightAt(network, 46, 1.7)).toBeCloseTo(0, 6);
    expect(heightAt(network, 46, 1.9)).toBeCloseTo(BRIDGE.kerb.height, 6);
    // Past the parapets: the channel.
    expect(heightAt(network, 46, 3)).toBeCloseTo(-1.8, 6);
    const obstacles = structureObstacles(roadStructures(network));
    expect(
      obstacles.some(
        (o) => o.kind === 'wall' && Math.abs((o.x ?? 0) - 46) < 0.3,
      ),
    ).toBe(true);
  });

  it('wears ruts in a mud lane that hold water', () => {
    const network = buildNetwork(straight('mud'));
    const rut = ROAD_KINDS.mud.ruts;
    expect(groundAt(network, 50, 0)).toBe('mud');
    expect(heightAt(network, 50, rut.offset)).toBeCloseTo(-rut.depth, 3);
    expect(wetAt(network, 50, rut.offset)).toBeCloseTo(0.6, 3);
    expect(wetAt(network, 50, 0)).toBe(0);
  });

  it('lays a level paved patch at a junction', () => {
    const network = buildNetwork({
      nodes: [
        {
          id: 'k',
          x: 0,
          z: 0,
          height: 1,
          name: 'the kavala',
          major: ['w', 'e'],
        },
        { id: 'w', x: -60, z: 0, height: 1 },
        { id: 'e', x: 60, z: 0, height: 1 },
        { id: 'n', x: 0, z: -60, height: 1 },
      ],
      roads: [
        { id: 'w', name: 'West', kind: 'main', from: 'w', to: 'k' },
        { id: 'e', name: 'East', kind: 'main', from: 'k', to: 'e' },
        { id: 'n', name: 'North', kind: 'laterite', from: 'k', to: 'n' },
      ],
    });
    const node = network.nodes[0];
    expect(node?.junction).toBe(true);
    for (const [x, z] of [
      [0, 0],
      [2, 2],
      [-3, 1],
    ] as const) {
      expect(heightAt(network, x, z)).toBe(1);
      expect(groundAt(network, x, z)).toBe('tar');
    }
    expect(placeAt(network, 1, 1)).toBe('the kavala');
    expect(groundAt(network, 0, -20)).toBe('laterite');
  });

  it('has no step along any road’s middle over 8 cm in 25 cm away from breakers and potholes', () => {
    const network = buildNetwork(
      straight('main', {
        via: [{ x: 50, z: 20 }],
        features: [{ kind: 'culvert', s: 40 }],
      }),
    );
    const road = network.roads[0];
    if (!road) throw new Error('no road');
    let last = sampleGround(network, road.x[0] ?? 0, road.z[0] ?? 0).height;
    for (let s = 0.25; s < road.length; s += 0.25) {
      const p = pointOn(road, s);
      const h = heightAt(network, p.x, p.z);
      expect(Math.abs(h - last)).toBeLessThan(0.08);
      last = h;
    }
  });
});

describe('the lookup index', () => {
  it('finds the same nearest road and place as a search of every segment', () => {
    const network = buildNetwork(DEMO_NETWORK);
    const hit = newHit();
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    let checked = 0;
    for (let k = 0; k < 3000; k += 1) {
      const x = network.minX + random() * (network.maxX - network.minX);
      const z = network.minZ + random() * (network.maxZ - network.minZ);
      // Brute force: every segment of every road, within that road's reach.
      let best = Number.POSITIVE_INFINITY;
      let bestRoad = -1;
      network.roads.forEach((built, r) => {
        for (let i = 0; i + 1 < built.x.length; i += 1) {
          const ax = built.x[i] ?? 0;
          const az = built.z[i] ?? 0;
          const sx = (built.x[i + 1] ?? 0) - ax;
          const sz = (built.z[i + 1] ?? 0) - az;
          const t = Math.min(
            1,
            Math.max(
              0,
              ((x - ax) * sx + (z - az) * sz) / (sx * sx + sz * sz || 1),
            ),
          );
          const d = Math.hypot(x - ax - sx * t, z - az - sz * t);
          if (d <= built.reach && d < best) {
            best = d;
            bestRoad = r;
          }
        }
      });
      const found = roadAt(network, x, z, hit);
      expect(found, `(${x.toFixed(2)}, ${z.toFixed(2)})`).toBe(bestRoad >= 0);
      if (!found) continue;
      expect(hit.distance).toBeCloseTo(best, 6);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(100);
  });
});
