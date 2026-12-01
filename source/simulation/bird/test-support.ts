/** Test helpers shared by the bird tests: a stand-in species (the egret's shape) and a fresh bird. */

import type { Bird, BirdSpec } from './types.js';

export const CATTLE_EGRET_TEST_SPEC: BirdSpec = {
  id: 'bird.test-egret',
  body: { mass: 0.34, length: 0.5, span: 0.92, legLength: 0.16, neckSegments: 6 },
  flight: { wingbeatHz: 3.2, cruise: 11, cruiseHeight: 8, glides: true, hovers: false },
  ground: { gait: 'walk', strideHz: 1.8, stride: 0.12, headBob: true, wades: 0.05 },
  perch: { on: ['branch', 'cattleBack', 'post', 'roost'], tailBob: false },
  senses: { flush: { person: 8, dog: 12, cat: 6, vehicle: 15, cattle: 0 }, fov: 5.2 },
  day: { leave: 6.3, roost: 18.2, rain: 'hunch' },
  breedingMonths: [4, 5, 6, 7],
  addon: { id: 'none', forage: () => undefined },
};

export function testBird(at: { x: number; z: number }, seed = 1): Bird {
  return {
    id: 'b1',
    species: CATTLE_EGRET_TEST_SPEC.id,
    x: at.x,
    y: 0,
    z: at.z,
    heading: 0,
    speed: 0,
    climb: 0,
    mode: 'ground',
    activity: 'forage',
    pose: 'stand',
    phase: 0,
    until: 0,
    wingClock: 0,
    fear: 0,
    eaten: 0,
    avoid: 0,
    seed,
  };
}
