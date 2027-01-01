import { BikeType } from '../../app-maintenance/models/maintenance.models';
import { LonLat, PictureRide, ProfilePoint } from '../../app-picture/models/ride-picture';
import { RideStats, TrackPoint } from './models';
import { KudosBike, RideSportType } from './strava';

/** Wie im Backend (`api/ride_picture.py`), damit das Bild vor und nach dem Hochladen gleich aussieht. */
const PROFILE_STEPS = 360;
const ROUTE_POINTS = 600;
const PEAK_WINDOW = 5;

/** Ohne Rad im Konto sagt die Art der Fahrt, was ungefähr gefahren wurde. „Radfahrt“ sagt nichts. */
const BIKE_BY_SPORT: Partial<Record<RideSportType, BikeType>> = {
  GravelRide: 'gravel',
  MountainBikeRide: 'mtb',
  EBikeRide: 'ebike_city',
  EMountainBikeRide: 'ebike_mtb',
};

/** Die Fahrt vom Gerät fürs Bild: ohne Konto und ohne Netz, dafür ohne Wetter. */
export function pictureOfRecording(
  { track, stats, indoor }: { track: readonly TrackPoint[]; stats: RideStats; indoor: boolean },
  title: string,
  bike: KudosBike | null,
  sport: RideSportType,
): PictureRide {
  const start = stats.startedAt;
  const guess = BIKE_BY_SPORT[sport];
  return {
    title,
    day: start ? localDay(new Date(start)) : '',
    distanceKm: stats.distanceM / 1000,
    movingS: stats.movingMs / 1000,
    ascentM: indoor ? null : stats.ascentM,
    avgWatts: stats.pwrN ? stats.pwrSum / stats.pwrN : null,
    indoor,
    startedAt: start,
    endedAt: track.at(-1)?.[0] ?? start,
    profile: indoor ? null : profileOf(track),
    highestM: indoor ? null : highestOf(track),
    route: indoor ? null : routeOf(track),
    wet: false,
    weather: '',
    bike: bike
      ? { type: bike.bike_type as BikeType, brakes: bike.brakes }
      : guess
        ? { type: guess }
        : null,
  };
}

/** Der Kalendertag, an dem es hier losging. */
function localDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Höhe über die Strecke, nicht über die Zeit: eine Pause oben wird sonst zur Hochebene. */
function profileOf(track: readonly TrackPoint[]): ProfilePoint[] | null {
  const points = track.flatMap(([, , , alt, dist]) => (alt == null ? [] : [{ alt, dist }]));
  const from = points[0]?.dist ?? 0;
  const length = (points.at(-1)?.dist ?? 0) - from;
  if (points.length < 2 || length <= 0) return null;
  const sums = new Map<number, { sum: number; n: number }>();
  for (const { alt, dist } of points) {
    const step = Math.round(((dist - from) / length) * (PROFILE_STEPS - 1));
    const at = sums.get(step) ?? { sum: 0, n: 0 };
    sums.set(step, { sum: at.sum + alt, n: at.n + 1 });
  }
  return [...sums]
    .sort(([a], [b]) => a - b)
    .map(([step, { sum, n }]) => [step / (PROFILE_STEPS - 1), sum / n]);
}

/** Der höchste Punkt, ohne einzelne Ausreißer. */
function highestOf(track: readonly TrackPoint[]): number | null {
  const known = track.flatMap(([, , , alt]) => (alt == null ? [] : [alt]));
  if (known.length < PEAK_WINDOW) return null;
  let top = -Infinity;
  for (let i = 0; i + PEAK_WINDOW <= known.length; i++) {
    const window = known.slice(i, i + PEAK_WINDOW).sort((a, b) => a - b);
    top = Math.max(top, window[(PEAK_WINDOW - 1) / 2]);
  }
  return top;
}

function routeOf(track: readonly TrackPoint[]): LonLat[] | null {
  const points = track.flatMap(([, lat, lon]): LonLat[] =>
    lat == null || lon == null ? [] : [[lon, lat]],
  );
  if (points.length < 2) return null;
  const step = Math.ceil(points.length / ROUTE_POINTS);
  return points.filter((_, i) => i % step === 0 || i === points.length - 1);
}
