import { HOUSE_MIDDLE, HOUSE_POOR } from '../buildings/index.js';
import type { WorldConfig } from './types.js';

export const FIXTURE: WorldConfig = {
  land: { plain: 0.5, rise: { from: 400, to: 600, height: 10 }, roll: 0.2 },
  places: [
    {
      id: 'west',
      name: 'West',
      bounds: { minX: -360, maxX: 0, minZ: -150, maxZ: 150 },
      spawn: { x: -150, z: -8 },
      nodes: [
        { id: 'w-end', x: -250, z: 0 },
        { id: 'w-mid', x: -150, z: 0 },
      ],
      roads: [
        {
          id: 'w-road',
          name: 'West road',
          kind: 'village',
          from: 'w-end',
          to: 'w-mid',
        },
      ],
      plots: [
        {
          id: 'w-house',
          building: HOUSE_POOR,
          x: -200,
          z: -16,
          turns: 0,
          frontage: 'w-road',
        },
      ],
      spots: [{ id: 'w-tea', kind: 'tea', x: -160, z: -6, capacity: 4 }],
      parking: [
        {
          id: 'w-cycle',
          vehicle: 'bicycle',
          at: { plot: 'w-house', side: 'front', lean: true },
        },
      ],
      kadavus: [{ id: 'k-west', x: -265, z: 80, facing: { x: -1, z: 0 } }],
      greenery: [
        {
          id: 'w-grove',
          area: { minX: -140, maxX: -40, minZ: 20, maxZ: 120 },
          kinds: [{ kind: 'coconut-palm', share: 1 }],
          spacing: 7,
          seed: 3,
        },
      ],
    },
    {
      id: 'east',
      name: 'East',
      bounds: { minX: 0, maxX: 300, minZ: -150, maxZ: 150 },
      spawn: { x: 150, z: -8 },
      nodes: [{ id: 'e-mid', x: 150, z: 0 }],
      plots: [
        {
          id: 'e-house',
          building: HOUSE_MIDDLE,
          x: 170,
          z: -18,
          turns: 0,
          frontage: 'link-road',
        },
      ],
    },
  ],
  links: {
    roads: [
      {
        id: 'link-road',
        name: 'Link road',
        kind: 'village',
        from: 'w-mid',
        to: 'e-mid',
        features: [{ kind: 'culvert', s: { x: 0, z: 0 } }],
      },
    ],
    water: [
      {
        id: 'stream',
        kind: 'stream',
        points: [
          { x: 0, z: -150 },
          { x: 0, z: 150 },
        ],
        width: 2,
        depth: 0.6,
      },
      {
        id: 'river',
        kind: 'river',
        points: [
          { x: -280, z: -150 },
          { x: -280, z: 150 },
        ],
        width: 30,
        depth: 2.4,
      },
    ],
    kadavus: [{ id: 'k-far', x: -295, z: 80, facing: { x: 1, z: 0 } }],
    ferries: [{ id: 'ferry', from: 'k-west', to: 'k-far' }],
    footpaths: [
      {
        id: 'w-path',
        points: [
          { x: -150, z: 3 },
          { x: -150, z: 60 },
        ],
        width: 1.2,
      },
    ],
  },
  routes: [],
};
