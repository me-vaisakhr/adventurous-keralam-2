/**
 * The cattle egret (Bubulcus ibis coromandus): white, an orange-buff head, neck and back in the breeding months; at
 * the feet of the village's cows and goats and behind the plough; to its colony tree at dusk in loose lines.
 * Figures and sources: art/records/m7-birds.md.
 */

import { followGrazer } from '../addons/follow-grazer.js';
import type { BirdSpec } from '../types.js';

export const CATTLE_EGRET: BirdSpec = {
  id: 'bird.cattle-egret',
  // Birds of the World (Telfair, Pyle & Roshnath 2024): 0.27–0.51 kg, 46–56 cm, span 88–96 cm; coromandus the larger.
  // Hip height Unverified (a long bare leg in coromandus).
  body: { mass: 0.4, length: 0.51, span: 0.92, legLength: 0.19, neckSegments: 6 },
  // Wingbeat Unverified: Pennycuick's (1990, 1996) formula gives 3.7–4.1 Hz. Cruise ~11 m/s (Schnell & Hellack 1978).
  flight: { wingbeatHz: 3.6, cruise: 11, cruiseHeight: 8, glides: true, hovers: false },
  // Steps: 28 a minute beside a cow, 44 alone (Grubb 1976; Mukherjee 2000). Stride Unverified.
  ground: { gait: 'walk', strideHz: 0.47, stride: 0.11, headBob: true, wades: 0.05 },
  perch: { on: ['branch', 'cattleBack', 'post', 'roost'], tailBob: false },
  // Person: 2–12 m in sources (tamer in towns, Charutha et al. 2021); dog and vehicle Unverified (it follows tractors).
  // Eyes on the sides of the head: about 300° seen, a blind spot behind (herons' visual fields; Unverified for this species).
  senses: { flush: { person: 6, dog: 10, cat: 5, vehicle: 8, cattle: 0 }, fov: 5.2 },
  // Off the roost just after sunrise; back from about an hour before sunset (Kerala sunset ~18:15–18:45).
  day: { leave: 6.4, roost: 17.6, rain: 'hunch' },
  // Breeding plumage April–July (Jayaratne et al., Indian Birds 11(3)).
  breedingMonths: [3, 4, 5, 6],
  // 83% within 2 m of the cow's head; ~2 captures a minute beside cattle (Grubb 1976; Mukherjee 2000; Seedikkoya et al. 2005).
  addon: followGrazer({ near: [0.8, 2], snapsPerMinute: 3, ridePerMinute: 0.02 }),
};
