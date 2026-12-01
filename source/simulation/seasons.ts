/**
 * Kerala's year of rain, for the places that fill and empty with it: paddy
 * fields, ponds, springs, streams and rivers. Two monsoons: the southwest
 * from June to September brings most of it, the northeast in October and
 * November a second, smaller wet season; January to March is nearly dry.
 * Monthly totals are rounded from the state's long-term normals (about
 * 3,000 mm a year; unverified), and how many days of each month are rainy.
 */

/** The month (0 January … 11 December) a day of the year falls in. */
export const monthOf = (day: number) =>
  Math.min(11, Math.max(0, Math.floor(((day - 1) / 365) * 12)));

export const MONTH_RAIN = [
  { mm: 10, days: 1 },
  { mm: 16, days: 1 },
  { mm: 35, days: 2 },
  { mm: 112, days: 6 },
  { mm: 238, days: 10 },
  { mm: 649, days: 23 },
  { mm: 726, days: 25 },
  { mm: 419, days: 20 },
  { mm: 244, days: 14 },
  { mm: 293, days: 14 },
  { mm: 163, days: 9 },
  { mm: 39, days: 3 },
] as const;

/** The month's average rain a day (mm/day), spread over all its days. */
export function dailyRain(day: number): number {
  const month = MONTH_RAIN[monthOf(day)] ?? MONTH_RAIN[0];
  return month.mm / 30.4;
}

/** How hard it rains on one of the month's rainy days (mm/h over about six hours of rain). */
export function rainyDayRate(day: number): number {
  const month = MONTH_RAIN[monthOf(day)] ?? MONTH_RAIN[0];
  return month.days ? month.mm / month.days / 6 : 0;
}

/** Rain in the `days` before a day of the year (mm), month by month: how wet the ground has become. */
export function rainBefore(day: number, days: number): number {
  let total = 0;
  for (let back = 1; back <= days; back += 1)
    total += dailyRain(((day - back - 1 + 365 * 10) % 365) + 1);
  return total;
}
