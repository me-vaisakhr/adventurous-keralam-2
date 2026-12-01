import { beforeAll, describe, expect, it } from 'vitest';
import { compileWorld, type CompiledWorld } from '../world/compile.js';
import { WORLD } from '../world/world.js';
import {
  buildNetwork,
  nodeNamed,
  roadNamed,
  type RoadNetwork,
} from './network.js';
import { buildRoute } from './route.js';
import { findLegs, nearestNode } from './search.js';

/** A square a–b–c–d with equal sides, and a road off on its own (e–f). */
const square = (): RoadNetwork =>
  buildNetwork({
    nodes: [
      { id: 'a', x: 0, z: 0, height: 0 },
      { id: 'b', x: 100, z: 0, height: 0 },
      { id: 'c', x: 100, z: 100, height: 0 },
      { id: 'd', x: 0, z: 100, height: 0 },
      { id: 'e', x: 500, z: 0, height: 0 },
      { id: 'f', x: 600, z: 0, height: 0 },
    ],
    roads: [
      { id: 'ab', name: 'ab', kind: 'village', from: 'a', to: 'b' },
      { id: 'cb', name: 'cb', kind: 'village', from: 'c', to: 'b' },
      { id: 'ad', name: 'ad', kind: 'village', from: 'a', to: 'd' },
      { id: 'dc', name: 'dc', kind: 'village', from: 'd', to: 'c' },
      { id: 'ef', name: 'ef', kind: 'village', from: 'e', to: 'f' },
    ],
  });

describe('finding a way over the roads', () => {
  it('takes the shorter side, either way along a road', () => {
    const network = square();
    expect(
      findLegs(network, nodeNamed(network, 'a'), nodeNamed(network, 'b')),
    ).toEqual([{ road: 'ab', dir: 1 }]);
    expect(
      findLegs(network, nodeNamed(network, 'b'), nodeNamed(network, 'd')),
    ).toEqual([
      { road: 'ab', dir: -1 },
      { road: 'ad', dir: 1 },
    ]);
  });

  it('breaks a tie the same way every time: by the lower road', () => {
    const network = square();
    const a = nodeNamed(network, 'a');
    const c = nodeNamed(network, 'c');
    const once = findLegs(network, a, c);
    expect(once).toEqual([
      { road: 'ab', dir: 1 },
      { road: 'cb', dir: -1 },
    ]);
    expect(findLegs(square(), a, c)).toEqual(once);
  });

  it('gives nothing for an unreachable pair, and no legs for staying put', () => {
    const network = square();
    expect(
      findLegs(network, nodeNamed(network, 'a'), nodeNamed(network, 'f')),
    ).toBeUndefined();
    expect(
      findLegs(network, nodeNamed(network, 'a'), nodeNamed(network, 'a')),
    ).toEqual([]);
  });

  it('keeps off the roads it is told to', () => {
    const network = square();
    const ab = roadNamed(network, 'ab');
    expect(
      findLegs(network, nodeNamed(network, 'a'), nodeNamed(network, 'b'), {
        avoid: (road) => road === ab,
      }),
    ).toEqual([
      { road: 'ad', dir: 1 },
      { road: 'dc', dir: 1 },
      { road: 'cb', dir: 1 },
    ]);
  });

  it('finds the nearest node, among those allowed', () => {
    const network = square();
    expect(nearestNode(network, 90, 10)).toBe(nodeNamed(network, 'b'));
    expect(
      nearestNode(network, 90, 10, (k) => k !== nodeNamed(network, 'b')),
    ).toBe(nodeNamed(network, 'a'));
  });

  describe('on the big map', () => {
    let world: CompiledWorld;
    beforeAll(() => {
      world = compileWorld(WORLD);
    });

    it('drives from Puthenkavala junction to Vayalkara on a route the kit accepts', () => {
      const { network } = world;
      const from = nodeNamed(network, 'junction');
      const to = nodeNamed(network, 'paddy-junction');
      const legs = findLegs(network, from, to);
      if (!legs) throw new Error('no way found');
      expect(legs.length).toBeGreaterThan(0);
      const route = buildRoute(network, legs, false);
      const start = network.nodes[from];
      const end = network.nodes[to];
      if (!start || !end) throw new Error('no node');
      expect(
        Math.hypot((route.x[0] ?? 0) - start.x, (route.z[0] ?? 0) - start.z),
      ).toBeLessThan(1);
      const last = route.x.length - 1;
      expect(
        Math.hypot((route.x[last] ?? 0) - end.x, (route.z[last] ?? 0) - end.z),
      ).toBeLessThan(1);
      expect(findLegs(network, from, to)).toEqual(legs);
    });
  });
});
