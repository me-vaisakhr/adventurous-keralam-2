/**
 * The house crow (Corvus splendens protegatus; kaakka): grey-collared and glossy black, bold about people, walking
 * the kitchen yard and the tea shop's back for scraps, grabbing what it can carry, soaking a hard crust, mobbing the
 * cat and the dog in alarm, cawing from the palms, to its big shared roost at dusk; the crow of the bali rite.
 * Figures and sources: art/records/m7-birds.md ("Figures: house crow").
 */

import { scavenge } from '../addons/scavenge.js';
import type { BirdSpec } from '../types.js';

export const HOUSE_CROW: BirdSpec = {
  id: 'bird.house-crow',
  // Rasmussen & Anderton 2005 (via IUCN GISD): 0.245–0.37 kg, 40–44 cm; span 75–85 cm (secondary sources).
  body: { mass: 0.3, length: 0.42, span: 0.8, legLength: 0.12, neckSegments: 4 },
  // Wingbeat and cruise Unverified (Pennycuick formula: about 5 Hz, 11 m/s); flaps and glides between roofs and palms.
  flight: { wingbeatHz: 5, cruise: 11, cruiseHeight: 6, glides: true, hovers: false },
  // A confident swaggering walk; hurrying (to food, back from a cat) it hops both feet together, sometimes sideways
  // (step, hop length and the pace it changes at Unverified).
  ground: { gait: 'walk', strideHz: 2.5, stride: 0.06, headBob: true, hop: { above: 0.6, length: 0.25 }, wades: 0.03 },
  perch: { on: ['branch', 'post', 'wire', 'roost'], tailBob: false },
  // Bold about people (Unverified: no flush study for this species); a cat or dog it mobs before it flees.
  senses: { flush: { person: 4, dog: 3, cat: 1, vehicle: 2, cattle: 0 }, fov: 5.0 },
  // Off the roost before sunrise; to the shared roost about sunset (times Unverified).
  day: { leave: 6.0, roost: 18.4, rain: 'hunch' },
  // Kerala: March–June (KAU; Kerala sources range December–June).
  breedingMonths: [2, 3, 4, 5],
  // Scavenges at houses, markets and refuse (GISD); mobs cats, kites, owls and snakes in groups (BESG; Unverified
  // party sizes and distances).
  addon: scavenge({ sight: 25, grabChance: 0.2, bite: 1.5, cawsPerMinute: 4, mobSight: 12, mobNear: [2, 3.5] }),
};
