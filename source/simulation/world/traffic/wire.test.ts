import { describe, expect, it } from 'vitest';
import {
  TRAFFIC_KINDS,
  TRAFFIC_MODELS,
  decodeTraffic,
  encodeTraffic,
  type TrafficState,
} from './wire.js';

const states: TrafficState[] = [
  {
    id: 0,
    kind: TRAFFIC_KINDS.indexOf('car'),
    model: TRAFFIC_MODELS.indexOf('taxi'),
    x: 30.123456,
    z: -115.789,
    heading: -1.5707963,
    speed: 13.888,
    state: 'driving',
    steer: 0.1234,
    lean: -0.0456,
    brake: true,
    lamps: false,
  },
  {
    id: 27,
    kind: TRAFFIC_KINDS.indexOf('lorry'),
    model: TRAFFIC_MODELS.indexOf('lorry'),
    x: -1999.995,
    z: 1499.5,
    heading: 3.14159,
    speed: 0,
    state: 'parked',
    steer: 0,
    lean: 0,
    brake: false,
    lamps: true,
  },
];

describe('the traffic message', () => {
  it('round-trips to the centimetre and milliradian', () => {
    const back = decodeTraffic(encodeTraffic(states));
    if (!back) throw new Error('not decoded');
    expect(back).toHaveLength(2);
    back.forEach((b, k) => {
      const a = states[k];
      if (!a) throw new Error('no state');
      expect(b.id).toBe(a.id);
      expect(b.kind).toBe(a.kind);
      expect(b.model).toBe(a.model);
      expect(Math.abs(b.x - a.x)).toBeLessThanOrEqual(0.005);
      expect(Math.abs(b.z - a.z)).toBeLessThanOrEqual(0.005);
      expect(Math.abs(b.heading - a.heading)).toBeLessThanOrEqual(0.0005);
      expect(Math.abs(b.speed - a.speed)).toBeLessThanOrEqual(0.005);
      expect(b.state).toBe(a.state);
      expect(Math.abs(b.steer - a.steer)).toBeLessThanOrEqual(0.0005);
      expect(Math.abs(b.lean - a.lean)).toBeLessThanOrEqual(0.0005);
      expect(b.brake).toBe(a.brake);
      expect(b.lamps).toBe(a.lamps);
    });
  });

  it('is a flat list of whole numbers', () => {
    const msg = encodeTraffic(states);
    expect(msg).toHaveLength(states.length * 12);
    expect(msg.every((n) => Number.isInteger(n))).toBe(true);
  });

  it('turns away a malformed message', () => {
    expect(decodeTraffic('x')).toBeUndefined();
    expect(decodeTraffic([1, 2, 3])).toBeUndefined();
    const ok = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(decodeTraffic(ok)).toHaveLength(1);
    expect(decodeTraffic([0, 99, ...ok.slice(2)])).toBeUndefined();
    expect(decodeTraffic([0, 0, 0, 0.5, ...ok.slice(4)])).toBeUndefined();
    // An unknown state, a brake or lamps not 0 or 1, the old seven- and eleven-number shapes.
    expect(decodeTraffic([...ok.slice(0, 7), 3, 0, 0, 0, 0])).toBeUndefined();
    expect(decodeTraffic([...ok.slice(0, 10), 2, 0])).toBeUndefined();
    expect(decodeTraffic([...ok.slice(0, 11), 2])).toBeUndefined();
    expect(decodeTraffic([0, 0, 0, 0, 0, 0, 0])).toBeUndefined();
    expect(decodeTraffic(ok.slice(0, 11))).toBeUndefined();
    expect(decodeTraffic([])).toEqual([]);
  });

  it('fixes the codes', () => {
    expect(TRAFFIC_KINDS).toEqual([
      'car',
      'auto',
      'motorbike',
      'bicycle',
      'jeep',
      'bus',
      'lorry',
    ]);
    expect(TRAFFIC_MODELS).toEqual([
      'ambassador',
      'taxi',
      'auto',
      'bullet',
      'chetak',
      'bicycle',
      'jeep',
      'bus',
      'lorry',
    ]);
  });
});
