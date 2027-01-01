import { HealthPoint, HealthRide } from '../../../core/native/health';
import { Lap, RideStats, TrackPoint } from '../../app-radcomputer/core/models';
import { buildTcx } from '../../app-radcomputer/core/tcx';

/** Ab diesem Anteil der kürzeren sind zwei gleichzeitige Fahrten eine. Wie auf dem Server. */
const SAME_TIME = 0.5;
/** Kürzer ist es keine Fahrt, sondern ein versehentlich gestartetes Training. */
const SHORTEST_M = 200;
/** So weit dürfen GPS-Weg und angegebene Kilometer auseinanderliegen, damit es noch dieselben sind. */
const MAX_STRETCH = 1.25;

/** Android nennt nur den Paketnamen. Was hier fehlt, bleibt ohne Namen. */
const ANDROID_APPS: Record<string, string> = {
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.strava': 'Strava',
  'com.wahoofitness.fitness': 'Wahoo',
  'com.wahoofitness.boltcompanion': 'Wahoo ELEMNT',
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'de.komoot.android': 'komoot',
  'fi.polar.polarflow': 'Polar Flow',
  'com.stt.android.suunto': 'Suunto',
  'com.yf.smart.coros.dist': 'COROS',
  'com.huami.watch.hmwatchmanager': 'Zepp',
};

export function recorderName(app: string): string {
  if (app in ANDROID_APPS) return ANDROID_APPS[app];
  // Ein Paketname, den wir nicht kennen, sagt niemandem etwas.
  return /^[a-z][\w]*(\.[\w]+)+$/i.test(app) ? '' : app;
}

/** Ohne Kilometer und ohne Strecke zählt eine Fahrt nirgends mit. */
export const isWorthBringing = (ride: HealthRide): boolean =>
  ride.end > ride.start && (ride.meters >= SHORTEST_M || (ride.route && ride.meters === 0));

/**
 * Jede Fahrt nur einmal. In den Gesundheitsdaten liegt dieselbe oft mehrfach: die Uhr hat sie
 * aufgezeichnet, der Radcomputer auch, und dann legt noch eine dritte App ihre Kopie ab. Es bleibt
 * die mit Strecke, sonst die längste.
 */
export function withoutDoubles(rides: HealthRide[]): HealthRide[] {
  const best = [...rides].sort(
    (a, b) => Number(b.route) - Number(a.route) || b.meters - a.meters || a.start - b.start,
  );
  const kept: HealthRide[] = [];
  for (const ride of best) {
    if (!kept.some((other) => sameTime(ride, other))) kept.push(ride);
  }
  return kept.sort((a, b) => a.start - b.start);
}

function sameTime(a: HealthRide, b: HealthRide): boolean {
  const common = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  return common > 0 && common >= SAME_TIME * Math.min(a.end - a.start, b.end - b.start);
}

/**
 * Macht aus der Fahrt eine TCX, wie sie auch der Radcomputer schreibt: so durchläuft sie auf dem
 * Server denselben Weg wie jede andere Datei. Ohne Strecke bleiben Start, Fahrzeit und Kilometer.
 */
export function healthTcx(ride: HealthRide, points: readonly HealthPoint[]): string {
  const path = points.filter(([t]) => t >= ride.start && t <= ride.end).sort((a, b) => a[0] - b[0]);
  const measured = covered(path);
  const gps = measured.at(-1) ?? 0;
  const meters = ride.meters || gps;
  const stretch = gps > 0 ? meters / gps : 0;
  // Fehlt ein Teil der Strecke, passen die Kilometer nicht dazu: dann nicht strecken.
  const scale = stretch <= MAX_STRETCH && stretch >= 1 / MAX_STRETCH ? stretch : 1;

  const track: TrackPoint[] = path.map(([t, lat, lon, alt], i) => [
    t,
    lat,
    lon,
    alt,
    measured[i] * scale,
    null,
    null,
    null,
  ]);
  if (track.length < 2) {
    track.length = 0;
    const moved = Math.min(ride.end, ride.start + Math.max(1, ride.active) * 1000);
    track.push(nowhere(ride.start, 0), nowhere(moved, meters));
    if (moved < ride.end) track.push(nowhere(ride.end, meters));
  } else {
    // Das GPS findet seinen Ort oft erst nach Minuten. Die Fahrt beginnt trotzdem am Anfang.
    if (track[0][0] - ride.start >= 1000) track.unshift(nowhere(ride.start, 0));
    const [last, , , , distance] = track[track.length - 1];
    if (ride.end - last >= 1000) track.push(nowhere(ride.end, distance));
  }

  const lap: Lap = { trackIdx: 0, t0: 0, d0: 0, pwrSum: 0, pwrN: 0, label: null };
  const stats: RideStats = {
    startedAt: ride.start,
    movingMs: ride.active * 1000,
    distanceM: meters,
    ascentM: 0,
    pwrSum: 0,
    pwrN: 0,
    pwrMax: 0,
  };
  return buildTcx(track, [lap], stats, ride.indoor ? 'Indoor Cycling' : 'Biking')!;
}

const nowhere = (t: number, distance: number): TrackPoint => [
  t,
  null,
  null,
  null,
  distance,
  null,
  null,
  null,
];

/** Gefahrene Meter bis zu jedem Punkt. */
function covered(path: readonly HealthPoint[]): number[] {
  const meters: number[] = [];
  path.forEach(([, lat, lon], i) => {
    if (i === 0) return meters.push(0);
    const [, lat0, lon0] = path[i - 1];
    const rad = Math.PI / 180;
    const x = (lon - lon0) * rad * Math.cos(((lat + lat0) / 2) * rad);
    const y = (lat - lat0) * rad;
    return meters.push(meters[i - 1] + Math.hypot(x, y) * 6_371_000);
  });
  return meters;
}
