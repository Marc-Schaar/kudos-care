/**
 * Alle Jahre als Lampen: je Woche eine Säule, je höher, desto mehr Kilometer. Was schon bei Kudos
 * Care ist, leuchtet, der Rest ist gefunden, aber noch nicht da. So ist der Fortschritt beim
 * Mitbringen dasselbe Bild wie das, was man am Ende hat.
 */
export interface YearRide {
  start: Date;
  km: number;
  here: boolean;
}

export interface YearWeek {
  /** Lampen in dieser Woche, 0 ohne Fahrt. */
  lamps: number;
  /** Davon leuchten so viele. */
  lit: number;
}

export interface RideYear {
  year: number;
  weeks: YearWeek[];
  km: number;
}

export const WEEKS = 53;
export const LAMPS = 6;
const DAY_MS = 86_400_000;

export function buildYears(rides: YearRide[]): RideYear[] {
  if (rides.length === 0) return [];
  const years = rides.map((ride) => ride.start.getFullYear());
  const first = Math.min(...years);
  const last = Math.max(...years);
  const sums = Array.from({ length: last - first + 1 }, () =>
    Array.from({ length: WEEKS }, () => ({ km: 0, here: 0, rides: 0 })),
  );
  rides.forEach((ride, i) => {
    const week = sums[years[i] - first][weekOf(ride.start)];
    week.rides++;
    week.km += ride.km;
    if (ride.here) week.here += ride.km || 1e-9;
  });
  const most = busyWeek(sums.flat().map((week) => week.km));
  return sums.map((weeks, i) => ({
    year: first + i,
    km: weeks.reduce((sum, week) => sum + week.km, 0),
    weeks: weeks.map(({ km, here, rides: count }) => {
      if (!count) return { lamps: 0, lit: 0 };
      const lamps = most > 0 ? clamp(Math.ceil((km / most) * LAMPS - 1e-9)) : 1;
      if (!here) return { lamps, lit: 0 };
      const share = km > 0 ? here / km : 1;
      return { lamps, lit: Math.max(1, Math.floor(share * lamps + 1e-6)) };
    }),
  }));
}

const clamp = (lamps: number) => Math.min(LAMPS, Math.max(1, lamps));

/** Was eine volle Woche ist. Eine einzelne große Tour soll nicht alle anderen klein machen. */
function busyWeek(weeks: number[]): number {
  const ridden = weeks.filter((km) => km > 0).sort((a, b) => a - b);
  return ridden[Math.ceil(ridden.length * 0.95) - 1] ?? 0;
}

/** Tage seit Neujahr durch sieben. Der 31. Dezember bekommt die letzte, kurze Woche. */
function weekOf(date: Date): number {
  const newYear = new Date(date.getFullYear(), 0, 1).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.min(WEEKS - 1, Math.floor(Math.round((day - newYear) / DAY_MS) / 7));
}
