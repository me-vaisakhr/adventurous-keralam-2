import type { BusService, Role, Sex } from '../../bus/service.js';
import { BUS_SEAT_PLACES } from '../../vehicle/specs/bus.js';

/** Read-only occupants of the real server service; no client-generated riders. */
export interface BusPerson {
  id: string;
  sex: Sex;
  role: Role;
  place: number;
  paid: boolean;
  passing?: 'boarded' | 'alighted';
}

export function busPeople(service: BusService, run: number): BusPerson[] {
  return service.aboard.map(({ id, sex, role, place, paid }) => {
    const passing = [service.passing.front, service.passing.rear].find(
      (p) => p?.id === id,
    )?.kind;
    return {
      id: `${run}:${id}`,
      sex,
      role,
      place,
      paid,
      ...(passing ? { passing } : {}),
    };
  });
}

/** Optional people beside the unchanged twelve-number vehicle wire format. */
export function decodeBusPeople(
  value: unknown,
): Map<number, BusPerson[]> | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = new Map<number, BusPerson[]>();
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2) return undefined;
    const [bus, people] = entry as unknown[];
    if (
      typeof bus !== 'number' ||
      !Number.isSafeInteger(bus) ||
      bus < 0 ||
      out.has(bus) ||
      !Array.isArray(people) ||
      people.length > 56
    )
      return undefined;
    const ids = new Set<string>();
    const seats = new Set<number>();
    for (const p of people as unknown[]) {
      if (typeof p !== 'object' || p === null) return undefined;
      const a = p as Record<string, unknown>;
      if (
        typeof a['id'] !== 'string' ||
        a['id'].length > 100 ||
        ids.has(a['id']) ||
        !['man', 'woman'].includes(String(a['sex'])) ||
        !['driver', 'conductor', 'kili', 'passenger'].includes(
          String(a['role']),
        ) ||
        typeof a['paid'] !== 'boolean' ||
        typeof a['place'] !== 'number' ||
        !Number.isInteger(a['place']) ||
        a['place'] < 0 ||
        a['place'] >= 1 + BUS_SEAT_PLACES.length + 20 ||
        seats.has(a['place']) ||
        (a['passing'] !== undefined &&
          a['passing'] !== 'boarded' &&
          a['passing'] !== 'alighted')
      )
        return undefined;
      ids.add(a['id']);
      seats.add(a['place']);
    }
    out.set(bus, people as BusPerson[]);
  }
  return out;
}
