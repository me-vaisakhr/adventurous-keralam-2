import { BUS_LEAVES, BUS_ROLL, type BusChassis } from './bus.js';
import {
  TATA_1210,
  TATA_1210_DIESEL,
  TATA_1210_ENGINE,
  TATA_1210_MOUNTS,
} from './tata-1210.js';

/**
 * The lorry's semi-forward steel cab (kg), in `TATA_1210.chassisCab` but not on a bus chassis: the coach body
 * (`BUS_BODY.mass`) includes the bus's front. Estimated.
 */
export const BUS_TRUCK_CAB = 400;

/**
 * The private operator's bus chassis: the Tata (TELCO) 1210 the lorry also stands on (specs/tata-1210.ts, built by the
 * lorry's work; one set of figures for both), its 692 DI six and five speeds unchanged. Built on each call from the
 * shared chassis's figures (`busBuild` caches the result). Its diesel fires cold without glow plugs, as the lorry's.
 */
export function privateChassis(): BusChassis {
  return {
    id: 'tata-1210',
    name: 'Tata 1210 (692 DI)',
    engine: TATA_1210_ENGINE,
    diesel: TATA_1210_DIESEL,
    curve: TATA_1210_ENGINE.published,
    gears: TATA_1210.gears,
    axle: TATA_1210.axle,
    driveline: TATA_1210.driveline,
    clutch: TATA_1210.clutch,
    tyre: TATA_1210.tyre,
    twinRear: true,
    // The bare chassis: the chassis-cab less the lorry's cab; its centre on the bus's 5 m wheelbase with the engine
    // forward, ahead of the wheelbase's middle, as the Comet's (estimated).
    kerb: TATA_1210.chassisCab - BUS_TRUCK_CAB,
    centre: { along: 0.4, height: 0.9 },
    mounts: TATA_1210_MOUNTS,
    unsprung: TATA_1210.unsprung,
    wheelInertia: TATA_1210.wheelInertia,
    // The bus's own leaves on the 1210 (the lorry keeps its), their travel the chassis'.
    springs: { ...TATA_1210.springs, ...BUS_LEAVES },
    roll: BUS_ROLL,
    brakes: TATA_1210.brakes,
    ratedGross: TATA_1210.ratedGross,
    lock: TATA_1210.lock,
    tank: TATA_1210.tank,
    battery: TATA_1210.battery,
    // 12 V in the early 1980s (specs/tata-1210.ts).
    volts: 12,
  } satisfies BusChassis;
}
