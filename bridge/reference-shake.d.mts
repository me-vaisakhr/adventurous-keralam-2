import type { Jeep } from '/Users/vaisakhrkrishnan/Documents/Codex/2026-11-23/i-fo/outputs/monsoon-jeep/source/simulation/jeep.ts';
/** Narrow boundary to the unchanged, bundled Three.js presentation module. */
export interface ReferenceBodyShake {
 readonly roll: number;
 readonly pitch: number;
 readonly heave: number;
 stepEngine(engine: Jeep, roughness: number, misfire: number, seconds: number): void;
 tremble(): {bob: number; phase: number};
}
export declare const JEEP_SHAKE: object;
export declare function createKitBodyShake(figures: object): ReferenceBodyShake;
