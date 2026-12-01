import { describe, expect, it } from 'vitest';
import { ruminantLook } from '../../animal/ruminant.js';
import { compileWorld } from '../compile.js';
import { WORLD } from '../world.js';
import { checkCarts } from './check.js';
import { BULLOCK_LOOK, CART_PACE } from './config.js';
import {
  boardRefusal,
  cartPace,
  cartSocket,
  newCartJob,
  stepCartJob,
  tailDrop,
  tailSeatsFree,
} from './logic.js';

const world = compileWorld(WORLD);
const run = world.carts.runs[0];
const DAY = 86_400;

describe('the bullock carts', () => {
  it('stands two carts by the mill and runs them round the Vayalkara fields and back, on flat roads only', () => {
    if (!run) throw new Error('no cart run');
    expect(world.carts.slots).toHaveLength(2);
    expect(run.slots).toHaveLength(2);
    expect(run.stops.map((s) => [s.id, s.job])).toEqual([
      ['field', 'load'],
      ['godown', 'unload'],
    ]);
    expect(run.route.length).toBeGreaterThan(3000);
    expect(checkCarts(world)).toEqual([]);
  });

  it('reports a run on a jeep trail or up a road too steep for bullocks', () => {
    const run = (road: string) =>
      compileWorld({
        ...WORLD,
        links: {
          ...WORLD.links,
          carts: {
            runs: [
              {
                id: 'up',
                stand: 'none',
                legs: [{ road, dir: 1 }],
                stops: [],
                departures: [],
              },
            ],
          },
        },
      });
    expect(checkCarts(run('jeep-trail')).map((i) => i.message)).toEqual([
      'a jeep trail',
    ]);
    // temple-climb-b climbs 9.9 %, inside the limit; raise its top 20 m and it is not.
    const climb = run('temple-climb-b');
    expect(checkCarts(climb)).toEqual([]);
    const steeper = {
      ...climb,
      network: {
        ...climb.network,
        nodes: climb.network.nodes.map((n) =>
          n.id === 'temple-top' ? { ...n, height: n.height + 20 } : n,
        ),
      },
    };
    expect(checkCarts(steeper).map((i) => i.item)).toEqual([
      'up/temple-climb-b',
    ]);
    expect(cartPace(0.12, false)).toBe(0);
  });

  it('walks at 3.6 km/h on the flat, 0.6 m/s loaded up a 10 % grade', () => {
    expect(cartPace(0, true)).toBe(CART_PACE.flat);
    expect(cartPace(0.1, true)).toBeCloseTo(CART_PACE.loadedClimb, 6);
    expect(cartPace(0.1, false)).toBeGreaterThan(CART_PACE.loadedClimb);
  });

  it('rests until its hour, loads at the field, unloads at the godown, and rests until the next day', () => {
    if (!run) throw new Error('no cart run');
    const cart = { along: 0, departure: 7 };
    let job = newCartJob(7, 2 * DAY + 6 * 3600);
    expect(job.until).toBe(2 * DAY + 7 * 3600);
    job = stepCartJob(run, job, cart, 2 * DAY + 7 * 3600);
    expect(job.phase).toBe('driving');
    const [field, godown] = run.stops;
    if (!field || !godown) throw new Error('no stops');
    job = stepCartJob(
      run,
      job,
      { ...cart, along: field.along },
      2 * DAY + 8 * 3600,
    );
    expect(job.phase).toBe('loading');
    job = stepCartJob(run, job, { ...cart, along: field.along }, job.until);
    expect(job).toMatchObject({ phase: 'driving', sacks: 10, next: 1 });
    job = stepCartJob(
      run,
      job,
      { ...cart, along: godown.along },
      2 * DAY + 9 * 3600,
    );
    job = stepCartJob(run, job, { ...cart, along: godown.along }, job.until);
    expect(job).toMatchObject({ phase: 'driving', sacks: 0 });
    job = stepCartJob(
      run,
      job,
      { ...cart, along: run.route.length },
      2 * DAY + 10 * 3600,
    );
    expect(job).toMatchObject({ phase: 'resting', until: 3 * DAY + 7 * 3600 });
  });

  it('lets a rider onto a free tail seat only when the cart has stopped', () => {
    const none = new Set<'tail_seat_1' | 'tail_seat_2'>();
    expect(boardRefusal({ speed: 1, sacks: 0 }, 'tail_seat_1', none)).toBe(
      'Wait for it to stop',
    );
    expect(
      boardRefusal({ speed: 0, sacks: 10 }, 'tail_seat_1', none),
    ).toBeUndefined();
    expect(
      boardRefusal(
        { speed: 0, sacks: 0 },
        'tail_seat_1',
        new Set(['tail_seat_1']),
      ),
    ).toBe('Someone is sitting there');
    expect(tailSeatsFree(12)).toEqual([]);
  });

  it('puts its sockets on the cart as it points, and sets a rider down behind it', () => {
    const pose = { x: 10, z: 20, dx: 0, dz: -1 };
    expect(cartSocket(pose, 'driver_seat')).toMatchObject({ x: 10, z: 18.85 });
    expect(cartSocket(pose, 'tail_seat_2')?.x).toBeCloseTo(10.3, 6);
    expect(tailDrop(pose).z).toBeGreaterThan(21);
  });

  it('draws its bullocks over the cow: males with curved horns, larger than a Vechur cow', () => {
    const look = ruminantLook('cow', 7, BULLOCK_LOOK);
    expect(look).toMatchObject({ sex: 'male', kind: 'cow' });
    expect(look.horns.shape).toBe('curved');
    expect(look.size).toBeGreaterThan(1.2);
  });
});
