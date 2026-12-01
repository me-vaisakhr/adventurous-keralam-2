// packages/simulation/src/bus/service.test.ts
import { describe, expect, it } from 'vitest';
import { BUS_PLACES } from '../vehicle/bus-crash.js';
import { BUS_SEAT_PLACES } from '../vehicle/specs/bus.js';
import { ROOF_SPOTS, type RoofLoad } from './cargo.js';
import { mapRoute } from './route.js';
import {
  ackService,
  addHailer,
  newService,
  payFare,
  rearDoorWanted,
  ringBell,
  stepService,
  stopWanted,
  type Aboard,
  type BusService,
  type ServiceEvent,
} from './service.js';

/** A straight road 400 m long with stops at 100, 200 and 300 m (an open road keeps the sums plain). */
const MAP = mapRoute({
  points: [
    { x: 0, z: 0 },
    { x: 400, z: 0 },
  ],
  loop: false,
  cruise: 35,
});
const STOPS = [
  { id: 'a', name: 'Kavala', at: 100 },
  { id: 'b', name: 'Palli', at: 200 },
  { id: 'c', name: 'Chantha', at: 300 },
];

const fresh = (model: 'ksrtc' | 'private' = 'ksrtc') =>
  newService({ model, map: MAP, stops: STOPS });
/** A passenger aboard (a man in place 30 for "b", paid, unless told otherwise). */
const rider = (id: string, more: Partial<Aboard> = {}): Aboard => ({
  id,
  sex: 'man',
  role: 'passenger',
  from: 'a',
  to: 'b',
  place: 30,
  paid: true,
  ...more,
});
const withAboard = (s: BusService, ...people: Aboard[]): BusService => ({
  ...s,
  aboard: [...s.aboard, ...people],
});
/** Every free place for which `fill(place)` holds taken by a man for "c". */
function filled(s: BusService, fill: (place: number) => boolean): BusService {
  const taken = new Set(s.aboard.map((a) => a.place));
  const people = BUS_PLACES.flatMap((_, k) =>
    taken.has(k) || !fill(k)
      ? []
      : [rider(`p${k}`, { from: 'a', to: 'c', place: k })],
  );
  return withAboard(s, ...people);
}
/** The service stepped `seconds` with the bus's middle at `along`, moving at `speed`. */
const at = (s: BusService, along: number, speed: number, seconds = 0.1) =>
  stepService(s, { along, speed, seconds });

describe('the bus service: hailing', () => {
  it('counts its crew aboard: two on a KSRTC, three on a private bus', () => {
    expect(fresh('ksrtc').aboard.length).toBe(2);
    expect(fresh('private').aboard.length).toBe(3);
  });

  for (const model of ['ksrtc', 'private'] as const)
    it(`${model}: sees a woman’s raised hand ahead and wants a stop with the rear doorway beside her`, () => {
      let s = addHailer(fresh(model), {
        id: 'h1',
        sex: 'woman',
        at: 150,
        to: 'c',
      });
      s = at(s, 95, 9);
      expect(s.events).toContainEqual({ kind: 'hail-seen', id: 'h1' });
      // Everyone boards by the one doorway, at the rear: the bus's middle stops 3.6 m past her.
      expect(stopWanted(s)?.along).toBeCloseTo(150 + 3.6, 6);
    });

  it('misses a hand raised too close to stop for, and the hailer lowers it', () => {
    let s = addHailer(fresh(), { id: 'h1', sex: 'man', at: 105, to: 'c' });
    s = at(s, 100, 12);
    expect(s.events).toContainEqual({ kind: 'hail-missed', id: 'h1' });
    expect(stopWanted(s)).toBeUndefined();
  });

  it('does not stop for a hail when full, unless someone gets off there', () => {
    let s = fresh();
    s = filled(s, () => true);
    s = addHailer(s, { id: 'h1', sex: 'man', at: 150, to: 'c' });
    s = at(s, 95, 9);
    expect(s.events).toContainEqual({
      kind: 'hail-refused',
      id: 'h1',
      why: 'full',
    });
    expect(stopWanted(s)).toBeUndefined();
  });
});

describe('the bus service: the bell', () => {
  it('one ring while running: stop at the next stop', () => {
    let s = at(fresh(), 50, 9);
    s = ringBell(s, 'p1');
    s = at(s, 51, 9, 1.5); // past the double's window: a single
    expect(s.events).toContainEqual({ kind: 'bell', rings: 1, by: 'p1' });
    expect(stopWanted(s)?.along).toBeCloseTo(100, 6); // stop "a"
  });

  it('two rings within 1.2 s are a double: go', () => {
    let s: BusService = {
      ...fresh(),
      phase: 'stopped',
      stop: { along: 100, for: 'a' },
    };
    s = ringBell(s, 'conductor');
    s = at(s, 100, 0, 0.4);
    s = ringBell(s, 'conductor');
    s = at(s, 100, 0, 0.1);
    expect(s.events).toContainEqual({
      kind: 'bell',
      rings: 2,
      by: 'conductor',
    });
    expect(s.events).toContainEqual({ kind: 'go' });
    expect(s.phase).toBe('running');
    expect(stopWanted(s)).toBeUndefined();
  });

  it('a ring while already stopping changes nothing', () => {
    let s = addHailer(fresh(), { id: 'h1', sex: 'man', at: 150, to: 'c' });
    s = at(s, 95, 9);
    const wanted = stopWanted(s);
    s = ringBell(s, 'p1');
    s = at(s, 96, 8.5, 1.5);
    expect(stopWanted(s)).toEqual(wanted);
  });

  it('a passenger rings once as their stop comes within 80 m', () => {
    let s = fresh();
    s = {
      ...s,
      aboard: [
        ...s.aboard,
        {
          id: 'p1',
          sex: 'man',
          role: 'passenger',
          from: 'a',
          to: 'b',
          place: 5,
          paid: true,
        },
      ],
    };
    s = at(s, 110, 9);
    expect(s.events.some((e) => e.kind === 'bell')).toBe(false);
    s = at(s, 125, 9, 1.5); // rings now; heard once the double's window has passed
    s = at(s, 140, 9, 1.5);
    expect(s.events).toContainEqual({ kind: 'bell', rings: 1, by: 'p1' });
    expect(stopWanted(s)?.along).toBeCloseTo(200, 6);
  });
});

describe('the bus service: at a stop', () => {
  /**
   * A woman hailing at 145 m for stop "c", the bus (the KSRTC unless told) brought to rest at the wanted place, its
   * middle at 148.6 m: nearest stop "a".
   */
  function stoppedForHer(model: 'ksrtc' | 'private' = 'ksrtc') {
    let s = addHailer(fresh(model), {
      id: 'h1',
      sex: 'woman',
      at: 145,
      to: 'c',
    });
    s = at(s, 95, 9);
    const wanted = stopWanted(s)?.along ?? 0;
    s = at(s, wanted, 0, 0.5);
    return s;
  }

  for (const model of ['ksrtc', 'private'] as const)
    it(`${model}: stops, and asks her on by the rear doorway; she walks up to a ladies’ seat, row 0 front left`, () => {
      const s = stoppedForHer(model);
      expect(s.phase).toBe('stopped');
      const board = s.events.find((e) => e.kind === 'board');
      expect(board).toMatchObject({ kind: 'board', id: 'h1', door: 'rear' });
      if (board?.kind !== 'board') throw new Error('no board');
      expect(BUS_SEAT_PLACES[board.place - 1]).toMatchObject({
        ladies: true,
        row: 0,
        across: -0.95,
      });
    });

  it('wants the rear door open while she passes through, shut once she is aboard and while running', () => {
    expect(rearDoorWanted(fresh())).toBe(false);
    let s = stoppedForHer();
    expect(rearDoorWanted(s)).toBe(true);
    s = ackService(s, { kind: 'boarded', id: 'h1' });
    s = at(s, s.along, 0, 0.1);
    expect(s.phase).toBe('stopped');
    expect(rearDoorWanted(s)).toBe(false);
    for (let k = 0; k < 20 && s.phase !== 'running'; k += 1)
      s = at(s, s.along, 0, 0.2);
    expect(s.phase).toBe('running');
    expect(rearDoorWanted(s)).toBe(false);
  });

  for (const model of ['ksrtc', 'private'] as const)
    it(`${model}: a woman and a man at one stop sign, 4 m apart, both asked on by the rear doorway in turn`, () => {
      // She 2 m short of the sign at 150, he 2 m past it (hailers.ts's widest spread).
      let s = addHailer(fresh(model), {
        id: 'w1',
        sex: 'woman',
        at: 148,
        to: 'c',
      });
      s = addHailer(s, { id: 'm1', sex: 'man', at: 152, to: 'c' });
      s = at(s, 95, 9);
      expect(stopWanted(s)?.along).toBeCloseTo(148 + 3.6, 6);
      s = at(s, stopWanted(s)?.along ?? 0, 0, 0.5);
      expect(s.queue.rear).toEqual(['m1']);
      expect(s.events.filter((e) => e.kind === 'board')).toMatchObject([
        { id: 'w1', door: 'rear' },
      ]);
      s = ackService(s, { kind: 'boarded', id: 'w1' });
      s = at(s, s.along, 0, 0.1);
      expect(s.events.filter((e) => e.kind === 'board')).toMatchObject([
        { id: 'm1', door: 'rear' },
      ]);
      expect(s.aboard.map((a) => a.id)).toEqual(
        expect.arrayContaining(['w1', 'm1']),
      );
    });

  it('waits for her to be aboard, then the conductor rings the double and it goes', () => {
    let s = stoppedForHer();
    s = at(s, s.along, 0, 2);
    expect(s.events.some((e) => e.kind === 'go')).toBe(false);
    s = ackService(s, { kind: 'boarded', id: 'h1' });
    for (let k = 0; k < 20 && !s.events.some((e) => e.kind === 'go'); k += 1)
      s = at(s, s.along, 0, 0.2);
    expect(s.events.some((e) => e.kind === 'go')).toBe(true);
    expect(s.aboard.some((a) => a.id === 'h1')).toBe(true);
  });

  it('collects her fare once moving: paid = fare + change, the bag holds the fare', () => {
    let s = stoppedForHer();
    s = ackService(s, { kind: 'boarded', id: 'h1' });
    for (let k = 0; k < 20 && s.phase !== 'running'; k += 1)
      s = at(s, s.along, 0, 0.2);
    s = at(s, s.along + 2, 3);
    expect(s.events).toContainEqual({ kind: 'collect', id: 'h1', fare: 75 });
    s = payFare(s, 'h1', 100);
    const t = s.tickets.find((x) => x.id === 'h1');
    expect(t).toMatchObject({ fare: 75, given: 100, change: 25 });
    expect(s.bag).toBe(75);
    expect(s.aboard.find((a) => a.id === 'h1')?.paid).toBe(true);
  });

  it('lets people off at their stop by their doorway, then goes', () => {
    let s = fresh();
    s = {
      ...s,
      aboard: [
        ...s.aboard,
        {
          id: 'p1',
          sex: 'man',
          role: 'passenger',
          from: 'a',
          to: 'b',
          place: 30,
          paid: true,
        },
      ],
    };
    s = at(s, 125, 9, 1.5); // rings for "b"
    s = at(s, 160, 6, 1.5); // the ring heard: stop at "b"
    s = at(s, 200, 0, 0.5);
    expect(s.events).toContainEqual({ kind: 'alight', id: 'p1', door: 'rear' });
    s = ackService(s, { kind: 'alighted', id: 'p1' });
    for (let k = 0; k < 20 && !s.events.some((e) => e.kind === 'go'); k += 1)
      s = at(s, s.along, 0, 0.2);
    expect(s.aboard.some((a) => a.id === 'p1')).toBe(false);
  });

  it('one at a time through each doorway, those getting off first', () => {
    let s = fresh();
    s = {
      ...s,
      aboard: [
        ...s.aboard,
        {
          id: 'p1',
          sex: 'man',
          role: 'passenger',
          from: 'a',
          to: 'b',
          place: 30,
          paid: true,
        },
      ],
    };
    // Men at the rear doorway's place for a stop at 200: 200 + (−3.6).
    s = addHailer(s, { id: 'h1', sex: 'man', at: 196.4, to: 'c' });
    s = addHailer(s, { id: 'h2', sex: 'man', at: 196.4, to: 'c' });
    s = at(s, 150, 9);
    s = at(s, 200, 0, 0.5);
    const order = s.events.filter(
      (e) => e.kind === 'alight' || e.kind === 'board',
    );
    expect(order[0]).toMatchObject({ kind: 'alight', id: 'p1' });
    expect(order.length).toBe(1); // the next waits for p1 to be off
  });
});

describe('the bus service: overshooting a stop', () => {
  it('comes to rest within the stop’s window either side: 2.9 m past or 1.4 m short', () => {
    for (const past of [2.9, -1.4]) {
      let s = addHailer(fresh(), { id: 'h1', sex: 'man', at: 150, to: 'c' });
      s = at(s, 95, 9);
      const wanted = stopWanted(s)?.along ?? 0;
      s = at(s, wanted + past, 0, 0.5);
      expect(s.phase).toBe('stopped');
    }
  });

  it('passed a hail’s stop by more than its window: the hand lowers and the bus runs on', () => {
    let s = addHailer(fresh(), { id: 'h1', sex: 'man', at: 150, to: 'c' });
    s = at(s, 95, 9); // the bus's middle to stop at 153.6
    s = at(s, 150, 6);
    s = at(s, 157, 3);
    expect(s.events).toContainEqual({ kind: 'hail-missed', id: 'h1' });
    expect(s.phase).toBe('running');
    expect(stopWanted(s)).toBeUndefined();
    expect(s.hailers.find((h) => h.id === 'h1')?.raised).toBe(false);
  });

  it('on a loop a stop over half way round is ahead, not missed; gone by it, the next stop', () => {
    const loop = mapRoute({
      points: [
        { x: 0, z: 0 },
        { x: 200, z: 0 },
        { x: 200, z: 10 },
        { x: 0, z: 10 },
      ],
      loop: true,
      cruise: 35,
    });
    let s: BusService = {
      ...newService({ model: 'ksrtc', map: loop, stops: STOPS }),
      phase: 'stopping',
      stop: { along: 300, for: 'c' },
    };
    s = at(s, 10, 9);
    s = at(s, 11, 9);
    expect(stopWanted(s)).toEqual({ along: 300, for: 'c' });
    s = at(s, 299, 6);
    s = at(s, 304, 4);
    expect(stopWanted(s)).toEqual({ along: 100, for: 'a' });
  });

  it('passed a bell stop by more than its window: the next stop', () => {
    let s: BusService = {
      ...fresh(),
      phase: 'stopping',
      stop: { along: 100, for: 'a' },
    };
    s = at(s, 104, 5);
    expect(stopWanted(s)).toEqual({ along: 200, for: 'b' });
  });

  it('a passenger whose bell stop was overshot gets off at the next stop, not at the road’s end', () => {
    let s = withAboard(fresh(), rider('p1', { to: 'a' }));
    s = at(s, 30, 9, 1.5); // rings for "a"
    s = at(s, 60, 9, 1.5); // the ring heard: stop at "a"
    expect(stopWanted(s)).toEqual({ along: 100, for: 'a' });
    s = at(s, 99, 6);
    s = at(s, 104, 4); // 4 m past it: overshot
    expect(stopWanted(s)).toEqual({ along: 200, for: 'b' });
    expect(s.aboard.find((a) => a.id === 'p1')?.to).toBe('b');
    s = at(s, 150, 6);
    s = at(s, 200, 0, 0.5);
    expect(s.events).toContainEqual({ kind: 'stopped', stop: 'b' });
    expect(s.events).toContainEqual({ kind: 'alight', id: 'p1', door: 'rear' });
  });
});

describe('the bus service: review fixes', () => {
  it('a single ring stops at the next stop it can stop at comfortably, else the one after', () => {
    let s = at(fresh(), 80, 9);
    s = ringBell(s, 'p1');
    // "a" is 10 m on at 9 m/s: under 9²/(2 × 2.5) + 2 = 18.2 m.
    s = at(s, 90, 9, 1.5);
    expect(stopWanted(s)).toEqual({ along: 200, for: 'b' });
  });

  it('an action’s event comes out in the next step, once', () => {
    let s = withAboard(fresh(), rider('p1', { to: 'c', paid: false }));
    const seen: ServiceEvent[] = [];
    s = at(s, 120, 5);
    seen.push(...s.events);
    expect(s.events).toContainEqual({ kind: 'collect', id: 'p1', fare: 75 });
    s = payFare(s, 'p1', 100);
    for (const along of [121, 122]) {
      s = at(s, along, 5);
      seen.push(...s.events);
    }
    expect(seen.filter((e) => e.kind === 'paid')).toHaveLength(1);
  });

  it('a man hailing a bus with only ladies’ seats free is refused: no place for him', () => {
    let s = filled(fresh(), (k) => BUS_SEAT_PLACES[k - 1]?.ladies !== true);
    s = addHailer(s, { id: 'h1', sex: 'man', at: 150, to: 'c' });
    s = at(s, 95, 9);
    expect(s.events).toContainEqual({
      kind: 'hail-refused',
      id: 'h1',
      why: 'full',
    });
    expect(stopWanted(s)).toBeUndefined();
  });

  it('a man at the doorway with no place for him stays on the kerb, and the bus goes', () => {
    let s = filled(fresh(), (k) => BUS_SEAT_PLACES[k - 1]?.ladies !== true);
    s = addHailer(s, { id: 'w1', sex: 'woman', at: 150, to: 'c' });
    // At the same sign: asked through the rear doorway after her.
    s = addHailer(s, { id: 'h1', sex: 'man', at: 151, to: 'c' });
    s = at(s, 95, 9);
    s = at(s, stopWanted(s)?.along ?? 0, 0, 0.5);
    s = ackService(s, { kind: 'boarded', id: 'w1' });
    s = at(s, s.along, 0, 0.1);
    expect(s.events).toContainEqual({
      kind: 'hail-refused',
      id: 'h1',
      why: 'full',
    });
    expect(s.hailers.find((h) => h.id === 'h1')?.raised).toBe(false);
    let went = false;
    for (let k = 0; k < 20 && !went; k += 1) {
      s = at(s, s.along, 0, 0.2);
      went = s.events.some((e) => e.kind === 'go');
    }
    expect(went).toBe(true);
    expect(s.aboard.some((a) => a.id === 'h1')).toBe(false);
  });

  it('does not queue anyone twice', () => {
    let s = addHailer(fresh(), { id: 'h1', sex: 'man', at: 150, to: 'c' });
    s = at(s, 95, 9);
    s = { ...s, queue: { front: [], rear: ['h1'] } };
    s = at(s, stopWanted(s)?.along ?? 0, 0, 0.5);
    const asked: ServiceEvent[] = [...s.events];
    s = ackService(s, { kind: 'boarded', id: 'h1' });
    let went = false;
    for (let k = 0; k < 20 && !went; k += 1) {
      s = at(s, s.along, 0, 0.2);
      asked.push(...s.events);
      went = s.events.some((e) => e.kind === 'go');
    }
    expect(went).toBe(true);
    expect(
      asked.filter(
        (e) => (e.kind === 'board' || e.kind === 'alight') && e.id === 'h1',
      ),
    ).toHaveLength(1);
  });

  it('stops asking a fare of someone who got off before paying, and asks the next', () => {
    let s = withAboard(
      fresh(),
      rider('p1', { paid: false }),
      rider('p2', { to: 'c', place: 31, paid: false }),
    );
    s = at(s, 120, 5);
    expect(s.collecting).toBe('p1');
    expect(payFare(s, 'p2', 100)).toBe(s); // only the one asked pays
    s = {
      ...s,
      phase: 'stopping',
      stop: { along: 200, for: 'b' },
    };
    s = at(s, 200, 0, 0.5);
    expect(s.events).toContainEqual({ kind: 'alight', id: 'p1', door: 'rear' });
    s = ackService(s, { kind: 'alighted', id: 'p1' });
    expect(s.collecting).toBeUndefined();
    for (let k = 0; k < 20 && s.phase !== 'running'; k += 1)
      s = at(s, s.along, 0, 0.2);
    s = at(s, 202, 3);
    expect(s.events).toContainEqual({ kind: 'collect', id: 'p2', fare: 75 });
  });

  it('ignores an ack of the wrong kind', () => {
    let s = addHailer(fresh(), { id: 'h1', sex: 'man', at: 150, to: 'c' });
    s = at(s, 95, 9);
    s = at(s, stopWanted(s)?.along ?? 0, 0, 0.5);
    const wrong = ackService(s, { kind: 'alighted', id: 'h1' });
    expect(wrong).toBe(s);
    expect(wrong.aboard.some((a) => a.id === 'h1')).toBe(true);
  });

  it('asks the second through a doorway once the first is aboard', () => {
    let s = addHailer(fresh(), { id: 'h1', sex: 'man', at: 150, to: 'c' });
    s = addHailer(s, { id: 'h2', sex: 'man', at: 151, to: 'c' });
    s = at(s, 95, 9);
    s = at(s, stopWanted(s)?.along ?? 0, 0, 0.5);
    expect(s.events.filter((e) => e.kind === 'board')).toMatchObject([
      { id: 'h1', door: 'rear' },
    ]);
    s = at(s, s.along, 0, 1);
    expect(s.events.some((e) => e.kind === 'board')).toBe(false);
    s = ackService(s, { kind: 'boarded', id: 'h1' });
    s = at(s, s.along, 0, 0.1);
    expect(s.events.filter((e) => e.kind === 'board')).toMatchObject([
      { id: 'h2', door: 'rear' },
    ]);
  });

  it('refuses money that is not whole multiples of 5 paise: nothing changes', () => {
    let s = withAboard(fresh(), rider('p1', { to: 'c', paid: false }));
    s = at(s, 120, 5);
    for (const given of [Infinity, Number.NaN, 7, 102.5])
      expect(payFare(s, 'p1', given)).toBe(s);
  });

  it('a raised hand the bus passes (not the one it stops for) lowers, and is gone the step after', () => {
    let s: BusService = {
      ...fresh(),
      phase: 'stopping',
      stop: { along: 200, for: 'b' },
    };
    s = addHailer(s, { id: 'h2', sex: 'man', at: 150, to: 'c' });
    s = at(s, 140, 9);
    expect(s.events.some((e) => e.kind === 'hail-missed')).toBe(false);
    s = at(s, 162, 9);
    expect(s.events).toContainEqual({ kind: 'hail-missed', id: 'h2' });
    expect(s.hailers.find((h) => h.id === 'h2')?.raised).toBe(false);
    s = at(s, 163, 9);
    expect(s.hailers.some((h) => h.id === 'h2')).toBe(false);
  });
});

describe('the bus service: roof loads', () => {
  /** A man with a `kind` hailing at 145 m for "c", the bus brought to rest for him (its middle 148.6 m: stop "a"). */
  function stoppedForHim(s: BusService, kind: RoofLoad['kind'] = 'banana') {
    let next = addHailer(s, {
      id: 'h1',
      sex: 'man',
      at: 145,
      to: 'c',
      load: kind,
    });
    next = at(next, 95, 9);
    return at(next, stopWanted(next)?.along ?? 0, 0, 0.5);
  }
  const kinds = (events: readonly ServiceEvent[]) => events.map((e) => e.kind);
  /** The roof full of bags, one at each spot, of passengers riding to `to`. */
  const bagsTo = (s: BusService, to: string): BusService => {
    const owners = Array.from({ length: ROOF_SPOTS }, (_, k) =>
      rider(`r${k}`, { to, place: 20 + k }),
    );
    return {
      ...withAboard(s, ...owners),
      roof: owners.map((o, k) => ({
        id: `${o.id}-load`,
        kind: 'bag',
        owner: o.id,
        spots: [k],
      })),
    };
  };

  it('takes his load up first, at the back left; he boards once it is up; the bus waits for it', () => {
    let s = stoppedForHim(fresh('private'));
    const load: RoofLoad = {
      id: 'h1-load',
      kind: 'banana',
      owner: 'h1',
      spots: [15],
    };
    expect(s.events).toContainEqual({ kind: 'load-up', hailer: 'h1', load });
    expect(kinds(s.events)).not.toContain('board');
    expect(s.loading).toEqual({ load, way: 'up' });
    // However long it takes: nobody through the doorway, no double, the door held open.
    for (let k = 0; k < 100; k++) {
      s = at(s, s.along, 0, 0.5);
      expect(kinds(s.events)).not.toContain('board');
      expect(kinds(s.events)).not.toContain('go');
      expect(s.phase).toBe('stopped');
      expect(rearDoorWanted(s)).toBe(true);
    }
    // A passenger's double while it is up there goes unheeded.
    s = ringBell(ringBell(s, 'p1'), 'p1');
    s = at(s, s.along, 0, 0.1);
    expect(kinds(s.events)).not.toContain('go');
    // Words of the wrong kind or for another load change nothing.
    expect(ackService(s, { kind: 'unloaded', id: 'h1-load' })).toBe(s);
    expect(ackService(s, { kind: 'loaded', id: 'x-load' })).toBe(s);
    s = ackService(s, { kind: 'loaded', id: 'h1-load' });
    expect(s.roof).toEqual([load]);
    expect(s.loading).toBeUndefined();
    s = at(s, s.along, 0, 0.1);
    expect(s.events).toContainEqual(
      expect.objectContaining({ kind: 'board', id: 'h1' }),
    );
    expect(kinds(s.events)).not.toContain('load-up');
    s = ackService(s, { kind: 'boarded', id: 'h1' });
    s = at(s, s.along, 0, 0.1);
    s = at(s, s.along, 0, 0.1);
    expect(kinds(s.events)).toContain('go');
    expect(s.roof).toEqual([load]);
  });

  it('at his stop he gets off first; then his load comes down to him, the bus waiting for it; it leaves the roof once down', () => {
    const load: RoofLoad = {
      id: 'p1-load',
      kind: 'rice',
      owner: 'p1',
      spots: [15],
    };
    let s: BusService = {
      ...withAboard(fresh(), rider('p1', { to: 'b' })),
      roof: [load],
      phase: 'stopping',
      stop: { along: 200, for: 'b' },
    };
    s = at(s, 200, 0);
    expect(s.events).toContainEqual({ kind: 'alight', id: 'p1', door: 'rear' });
    expect(kinds(s.events)).not.toContain('load-down');
    expect(s.loading).toBeUndefined();
    s = ackService(s, { kind: 'alighted', id: 'p1' });
    expect(s.loading).toEqual({ load, way: 'down' });
    s = at(s, 200, 0, 0.1);
    expect(s.events).toContainEqual({
      kind: 'load-down',
      passenger: 'p1',
      load,
    });
    // However long it takes: no double, the bus stands.
    for (let k = 0; k < 20; k++) {
      s = at(s, 200, 0, 0.5);
      expect(kinds(s.events)).not.toContain('load-down');
      expect(kinds(s.events)).not.toContain('go');
      expect(s.phase).toBe('stopped');
    }
    expect(ackService(s, { kind: 'loaded', id: 'p1-load' })).toBe(s);
    s = ackService(s, { kind: 'unloaded', id: 'p1-load' });
    expect(s.roof).toEqual([]);
    s = at(s, 200, 0, 0.1);
    s = at(s, 200, 0, 0.1);
    expect(kinds(s.events)).toContain('go');
  });

  it('a load put on the roof by hand (no one aboard owns it) stays up at a stop', () => {
    const load: RoofLoad = { id: 'x', kind: 'bag', owner: 'stage', spots: [3] };
    let s: BusService = {
      ...withAboard(fresh(), rider('p1', { to: 'b' })),
      roof: [load],
      phase: 'stopping',
      stop: { along: 200, for: 'b' },
    };
    s = at(s, 200, 0);
    s = ackService(s, { kind: 'alighted', id: 'p1' });
    expect(s.loading).toBeUndefined();
    s = at(s, 200, 0, 0.1);
    s = at(s, 200, 0, 0.1);
    expect(kinds(s.events)).toContain('go');
    expect(s.roof).toEqual([load]);
  });

  it('refuses a hail from afar when the roof is full, as for a full bus', () => {
    let s = addHailer(bagsTo(fresh(), 'c'), {
      id: 'h1',
      sex: 'man',
      at: 145,
      to: 'c',
      load: 'bag',
    });
    s = at(s, 95, 9);
    expect(s.events).toContainEqual({
      kind: 'hail-refused',
      id: 'h1',
      why: 'roof',
    });
    expect(stopWanted(s)).toBeUndefined();
  });

  it('stops for him when a load comes down there, and takes his up once it is down', () => {
    // Everyone's bags get off at "a" (the stop nearest where the bus stands for him).
    let s = stoppedForHim(bagsTo(fresh(), 'a'), 'bag');
    expect(s.phase).toBe('stopped');
    const order: string[] = [];
    for (let k = 0; k < 200 && !order.includes('board'); k++) {
      for (const e of s.events) {
        order.push(e.kind);
        if (e.kind === 'load-down')
          s = ackService(s, { kind: 'unloaded', id: e.load.id });
        if (e.kind === 'alight')
          s = ackService(s, { kind: 'alighted', id: e.id });
        if (e.kind === 'load-up')
          s = ackService(s, { kind: 'loaded', id: e.load.id });
      }
      s = at(s, s.along, 0, 0.1);
    }
    expect(order.filter((e) => e === 'load-down')).toHaveLength(ROOF_SPOTS);
    expect(order.indexOf('load-up')).toBeGreaterThan(
      order.lastIndexOf('alight'),
    );
    expect(order.at(-1)).toBe('board');
    expect(s.roof.map((l) => l.owner)).toEqual(['h1']);
  });

  it('at the doorway with no room on the roof for his load: he stays on the kerb, and the bus goes', () => {
    // Already stopped for him (the roof filled meanwhile, by others riding on).
    let s = stoppedForHim(fresh());
    s = {
      ...bagsTo(s, 'c'),
      loading: undefined,
      queue: { front: [], rear: ['h1'] },
    };
    s = at(s, s.along, 0, 0.1);
    expect(s.events).toContainEqual({
      kind: 'hail-refused',
      id: 'h1',
      why: 'roof',
    });
    expect(kinds(s.events)).not.toContain('load-up');
    s = at(s, s.along, 0, 0.1);
    expect(kinds(s.events)).toContain('go');
  });

  it('no place inside for him: refused as full, his load not taken up', () => {
    let s = filled(fresh(), (k) => k > 0);
    s = {
      ...addHailer(s, { id: 'h1', sex: 'man', at: 145, to: 'c', load: 'rice' }),
      phase: 'stopping',
      stop: { along: 148.6, for: 'h1' },
    };
    s = at(s, 148.6, 0);
    expect(s.events).toContainEqual({
      kind: 'hail-refused',
      id: 'h1',
      why: 'full',
    });
    expect(kinds(s.events)).not.toContain('load-up');
  });
});
