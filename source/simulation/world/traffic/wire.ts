import type { BusPerson } from './bus-people.js';

/**
 * The `traffic` message the server sends each client and the client reads: the near vehicles as one flat list of whole
 * numbers, twelve per vehicle (id, kind, model, x and z in cm, heading in mrad, speed in cm/s, state, the steering
 * and the lean in mrad, the brake 0/1, the lamps 0/1). The codes are the indices into `TRAFFIC_KINDS`, `TRAFFIC_MODELS` and
 * `TRAFFIC_STATES`: append only, never reorder. Wheels and cranks the client turns from the speed.
 */

export const TRAFFIC_KINDS = [
  'car',
  'auto',
  'motorbike',
  'bicycle',
  'jeep',
  'bus',
  'lorry',
] as const;
export type TrafficKind = (typeof TRAFFIC_KINDS)[number];
/** An index into `TRAFFIC_KINDS`. */
export type KindCode = number;

export const TRAFFIC_MODELS = [
  'ambassador',
  'taxi',
  'auto',
  'bullet',
  'chetak',
  'bicycle',
  'jeep',
  'bus',
  'lorry',
] as const;
export type TrafficModel = (typeof TRAFFIC_MODELS)[number];

/** On the road; on duty but stopped (a stop, a stand, a load); off duty and empty. */
export const TRAFFIC_STATES = ['driving', 'waiting', 'parked'] as const;
export type TrafficStateName = (typeof TRAFFIC_STATES)[number];

export interface TrafficState {
  id: number;
  kind: KindCode;
  /** An index into `TRAFFIC_MODELS`. */
  model: number;
  x: number;
  z: number;
  /** Radians from +x toward −z (the vehicles' convention). */
  heading: number;
  /** m/s. */
  speed: number;
  state: TrafficStateName;
  /** The front wheel's steering (rad, + to the left) and the body's lean (rad, + to the right), as its simulation has them. */
  steer: number;
  lean: number;
  /** The brake on (its lights). */
  brake: boolean;
  /** Its head and tail lamps lit (lights.ts: by the hour and the weather, as its sim has them). */
  lamps: boolean;
  /** Native authoritative occupants; sent alongside the fixed vehicle wire. */
  people?: BusPerson[] | undefined;
}

const FIELDS = 12;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function encodeTraffic(states: readonly TrafficState[]): number[] {
  const out = new Array<number>(states.length * FIELDS);
  states.forEach((s, k) => {
    const i = k * FIELDS;
    out[i] = s.id;
    out[i + 1] = s.kind;
    out[i + 2] = s.model;
    out[i + 3] = Math.round(s.x * 100);
    out[i + 4] = Math.round(s.z * 100);
    out[i + 5] = Math.round(wrap(s.heading) * 1000);
    out[i + 6] = Math.round(s.speed * 100);
    out[i + 7] = TRAFFIC_STATES.indexOf(s.state);
    out[i + 8] = Math.round(s.steer * 1000);
    out[i + 9] = Math.round(s.lean * 1000);
    out[i + 10] = s.brake ? 1 : 0;
    out[i + 11] = s.lamps ? 1 : 0;
  });
  return out;
}

/** The states in a message; `undefined` when it is not one (wrong shape, a fraction, an unknown code). */
export function decodeTraffic(msg: unknown): TrafficState[] | undefined {
  if (!Array.isArray(msg) || msg.length % FIELDS !== 0) return undefined;
  if (!msg.every((n) => Number.isSafeInteger(n))) return undefined;
  const values = msg as number[];
  const states: TrafficState[] = [];
  for (let i = 0; i < values.length; i += FIELDS) {
    const [
      id = 0,
      kind = 0,
      model = 0,
      x = 0,
      z = 0,
      heading = 0,
      speed = 0,
      state = 0,
      steer = 0,
      lean = 0,
      brake = 0,
      lamps = 0,
    ] = values.slice(i, i + FIELDS);
    const name = TRAFFIC_STATES[state];
    if (
      id < 0 ||
      kind < 0 ||
      kind >= TRAFFIC_KINDS.length ||
      model < 0 ||
      model >= TRAFFIC_MODELS.length ||
      name === undefined ||
      (brake !== 0 && brake !== 1) ||
      (lamps !== 0 && lamps !== 1)
    )
      return undefined;
    states.push({
      id,
      kind,
      model,
      x: x / 100,
      z: z / 100,
      heading: heading / 1000,
      speed: speed / 100,
      state: name,
      steer: steer / 1000,
      lean: lean / 1000,
      brake: brake === 1,
      lamps: lamps === 1,
    });
  }
  return states;
}
