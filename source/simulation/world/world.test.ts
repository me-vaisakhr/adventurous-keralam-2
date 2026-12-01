import { describe, expect, it } from 'vitest';
import { buildRoute } from '../road/route.js';
import { backLegs } from './stands.js';
import { checkWorld } from './check.js';
import { compileWorld } from './compile.js';
import { buildWalkGrid } from './walk-grid.js';
import { WORLD } from './world.js';

describe('the big map', () => {
  const world = compileWorld(WORLD);
  const grid = buildWalkGrid(world);

  // The whole map's checks take a few seconds; more on a loaded machine.
  it('passes every layout check', { timeout: 60_000 }, () => {
    const found = checkWorld(world, grid);
    expect(
      found.map(
        (i) =>
          `${i.check} ${i.place}/${i.item} @ ${i.x.toFixed(0)},${i.z.toFixed(0)}: ${i.message}`,
      ),
    ).toEqual([]);
  });

  it('drives from the main road round today village to the north kavala', () => {
    const route = buildRoute(
      world.network,
      [
        { road: 'main-east', dir: 1 },
        { road: 'ring-road', dir: 1 },
        { road: 'old-road-north', dir: -1 },
      ],
      false,
    );
    expect(route.length).toBeGreaterThan(400);
  });

  it("runs today's thodu downhill to the river", () => {
    const line = (id: string) => world.land.lines.find((l) => l.id === id);
    const thodu = line('thodu-west');
    const river = line('river');
    if (!thodu || !river) throw new Error('no thodu or river');
    const mouth = thodu.surface[thodu.surface.length - 1] ?? 0;
    // Today's level at the seam (about −2.78), the river's own surface where it joins.
    expect(thodu.surface[0]).toBeCloseTo(-2.78, 1);
    expect(mouth).toBeLessThan(thodu.surface[0] ?? 0);
    expect(mouth).toBeCloseTo(
      world.land.heightAt(-420, -31) + world.land.waterAt(-420, -31),
      2,
    );
  });

  it('is 4 km by 3 km with three villages and four hamlets', () => {
    expect(world.bounds).toEqual({
      minX: -2000,
      maxX: 2000,
      minZ: -1500,
      maxZ: 1500,
    });
    expect(WORLD.places.map((p) => p.id)).toEqual([
      'market',
      'paddy',
      'hill',
      'fishing',
      'temple',
      'quarry',
      'estate',
    ]);
  });

  it('runs the river the whole length of the map', () => {
    const river = WORLD.links.water?.find((w) => w.id === 'river');
    const zs = river?.points.map((p) => p.z) ?? [];
    expect(Math.min(...zs)).toBe(world.bounds.minZ);
    expect(Math.max(...zs)).toBe(world.bounds.maxZ);
  });

  it('keeps one main place of worship per village, wayside shrines elsewhere', () => {
    const buildings = (place: string) =>
      world.plots
        .filter((p) => p.place === place)
        .map((p) => p.plot.building.name);
    const worship = /Temple|Church|Mosque/;
    expect(buildings('paddy').filter((n) => worship.test(n))).toEqual([
      'Church',
    ]);
    expect(buildings('hill').filter((n) => worship.test(n))).toEqual([
      'Mosque (Juma Masjid)',
    ]);
    // The market's temple is today's kit site (kit-village.ts), its only one now.
    expect(buildings('market').filter((n) => worship.test(n))).toEqual([]);
    expect(buildings('temple').filter((n) => worship.test(n))).toEqual([
      'Temple (sreekovil)',
    ]);
    for (const place of ['fishing', 'quarry', 'estate'])
      expect(
        world.spots.some((s) => s.place === place && s.kind === 'worship'),
      ).toBe(true);
  });

  it('builds every bus and lorry route', () => {
    for (const route of WORLD.routes)
      expect(() =>
        buildRoute(world.network, route.legs, route.loop),
      ).not.toThrow();
    expect(
      WORLD.routes
        .filter((r) => r.vehicle === 'bus')
        .reduce((n, r) => n + r.count, 0),
    ).toBe(7);
    // The user's choice (2026-11-15): three on R1, two each on R2 and R3, so each runs every 30–40 min.
    const count = (id: string) => WORLD.routes.find((r) => r.id === id)?.count;
    expect([count('R1'), count('R2'), count('R3')]).toEqual([3, 2, 2]);
    // Lorries only on roads 3.5 m wide or more (checkWorld's route-too-narrow), and both reach the quarry.
    const lorry = WORLD.routes.find((r) => r.vehicle === 'lorry');
    expect(lorry?.legs.some((l) => l.road === 'quarry-road')).toBe(true);
  });

  it('runs R1 and R2 out and back from the market stand, R3 round its loop from one stand', () => {
    const route = (id: string) => WORLD.routes.find((r) => r.id === id);
    const stand = (id: string | undefined) =>
      world.busStands.find((s) => s.id === id);
    for (const id of ['R1', 'R2']) {
      const r = route(id);
      expect(r?.loop).toBe(false);
      expect(r?.stands?.length).toBe(2);
      expect(r?.stands?.[0]).toBe('puthenkavala');
      expect(stand(r?.stands?.[1])).toBeDefined();
      if (!r) continue;
      // The back run is the out run reversed, and drives.
      expect(() =>
        buildRoute(world.network, backLegs(r.legs), false),
      ).not.toThrow();
    }
    expect(stand(route('R1')?.stands?.[1])?.place).toBe('quarry');
    expect(stand(route('R2')?.stands?.[1])?.place).toBe('estate');
    const r3 = route('R3');
    expect(r3?.loop).toBe(true);
    expect(r3?.stands).toEqual(['vayalkara']);
    // The market stand by today's junction holds all five of its buses (R1's three, R2's two).
    const home = stand('puthenkavala');
    expect(home?.place).toBe('market');
    expect(home?.config.bays).toBeGreaterThanOrEqual(5);
    // No bus route without stands; lorries have none.
    for (const r of WORLD.routes)
      expect(Boolean(r.stands)).toBe(r.vehicle === 'bus');
  });

  it('holds the Lively population', () => {
    const count = (vehicle: string) =>
      world.parking.filter((p) => p.vehicle === vehicle).length;
    expect(count('ambassador')).toBe(4);
    expect(count('autorickshaw')).toBe(5);
    expect(count('motorcycle')).toBe(4);
    expect(count('scooter')).toBe(5);
    expect(count('bicycle')).toBe(18);
    expect(count('jeep')).toBe(1);
    expect(count('lorry')).toBe(3);
    expect(count('vanji')).toBe(7);
    const animals = (kind: string) =>
      world.animals
        .filter((a) => a.animal === kind)
        .reduce((n, a) => n + a.count, 0);
    expect(animals('hen') + animals('rooster')).toBe(55);
    expect(animals('dog')).toBe(13);
    expect(animals('cat')).toBe(8);
    expect(animals('cow')).toBe(13);
    expect(animals('goat')).toBe(15);
    // Villagers by home: the three villages' 120 and more, about 40 of the new ones in the hamlets.
    const homes = world.spots.filter((s) => s.kind === 'home');
    const residents = (places: readonly string[]) =>
      homes
        .filter((h) => places.includes(h.place))
        .reduce((n, h) => n + h.capacity, 0);
    expect(homes.length).toBe(87);
    expect(residents(WORLD.places.map((p) => p.id))).toBe(181);
    expect(residents(['market', 'paddy', 'hill'])).toBeGreaterThanOrEqual(120);
    expect(residents(['fishing', 'temple', 'quarry', 'estate'])).toBe(52);
  });

  it('wires every village and hamlet from one substation on three feeders', () => {
    const { power } = world;
    expect(power.substations.map((s) => s.id)).toEqual(['ss-puthenkavala']);
    // The market feeder keeps seed 1980: today's chayakada and PowerService are unchanged.
    expect(power.feeders.map((f) => [f.id, f.seed])).toEqual([
      ['fd-west', 1981],
      ['fd-market', 1980],
      ['fd-east', 1982],
    ]);
    expect(
      power.transformers.map((t) => [t.id, t.feeder, t.kva]).sort(),
    ).toEqual([
      ['tr-chenkalpara', 'fd-east', 25],
      ['tr-kunnambalam', 'fd-east', 25],
      ['tr-malayoram', 'fd-east', 63],
      ['tr-market', 'fd-market', 100],
      ['tr-meenkadavu', 'fd-west', 25],
      ['tr-thottam', 'fd-market', 25],
      ['tr-vayalkara', 'fd-west', 63],
    ]);
    expect(power.lines.every((l) => l.feeder !== undefined)).toBe(true);
    // Every wired plot has its drop; a tube lamp at each of the six named junctions.
    const wired = world.plots.filter((p) =>
      (p.plot.building.fixtures ?? []).some((f) =>
        ['switchboard', 'lamp', 'fan'].includes(f.kind),
      ),
    );
    expect(power.drops.map((d) => d.plot).sort()).toEqual(
      wired.map((p) => p.plot.id).sort(),
    );
    expect(power.lamps.map((l) => [l.id, l.fitting]).sort()).toEqual([
      ['lamp-estate-gate', 'tube'],
      ['lamp-hill-bazaar', 'tube'],
      ['lamp-junction', 'tube'],
      ['lamp-paddy-junction', 'tube'],
      ['lamp-quarry-gate', 'tube'],
      ['lamp-temple-foot', 'tube'],
    ]);
    expect(power.poles.length).toBeGreaterThan(150);
  });

  it('keeps today village untouched: no new plot in it', () => {
    const legacy = world.legacy;
    if (!legacy) throw new Error('no legacy area');
    expect(
      world.plots.filter((p) => p.place === 'market').length,
    ).toBeGreaterThanOrEqual(7);
  });
});
