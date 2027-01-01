import { Lap, RideStats, TrackPoint } from './models';

/** So lang muss eine Lücke zwischen zwei Punkten sein, damit sie eine Pause sein kann. */
const PAUSE_MS = 5000;
/** Langsamer als das stand das Rad in der Lücke (m/s). Sonst schlief nur das Telefon. */
const PAUSE_SPEED = 0.7;
/** So lange und auf so wenig Weg: das war Stehen, nicht Fahren. */
const STANDSTILL_MS = 30_000;
const STANDSTILL_M = 30;
/** Tempo wird über zehn Sekunden gemessen, einzelne Punkte zappeln. */
const WINDOW_MS = 10_000;
/** Reißt das GPS bei diesem Tempo ab (m/s), fehlt der Empfang. Wer anhält, wird vorher langsam. */
const LOST_SPEED = 3;

/** Ein Stück ohne Pause: Punkte `from` bis vor `to`. */
export interface Stretch {
  from: number;
  to: number;
}

export interface Recording {
  track: readonly TrackPoint[];
  laps: readonly Lap[];
  stats: RideStats;
}

/** Zerlegt die Aufzeichnung an ihren Pausen. */
export function stretches(track: readonly TrackPoint[]): Stretch[] {
  const out: Stretch[] = [];
  let from = 0;
  for (let i = 1; i <= track.length; i++) {
    if (i < track.length && !isPause(track[i - 1], track[i])) continue;
    out.push({ from, to: i });
    from = i;
  }
  return out;
}

function isPause(before: TrackPoint, after: TrackPoint): boolean {
  return after[0] - before[0] > PAUSE_MS && speed(before, after) < PAUSE_SPEED;
}

/**
 * Die Fahrt ohne das Stehen davor und danach. Ein Telefon, das liegt, meldet seinen Ort selten oder
 * springt ein paar Meter hin und her, und die Aufzeichnung läuft dabei weiter: aus acht Sekunden Fahrt und
 * sieben Minuten Stehen würde eine Datei über sieben Minuten, und so lang wäre die Fahrt dann auch bei
 * Strava. Was zwischendrin liegt, bleibt. Bewegt sich gar nichts, bleibt alles.
 */
export function withoutStandstill(ride: Recording): Recording {
  const { track } = ride;
  const from = departure(track);
  const to = arrival(track) + 1;
  if (to - from < 2 || (from === 0 && to === track.length)) return ride;

  const before = countedMs(track.slice(0, from + 1));
  const after = countedMs(track.slice(to - 1));
  const laps = ride.laps.filter((lap, i) => {
    const end = ride.laps[i + 1]?.trackIdx ?? track.length;
    return lap.trackIdx < to && end > from;
  });
  return {
    track: track.slice(from, to),
    laps: laps.map((lap) => ({
      ...lap,
      trackIdx: Math.max(0, lap.trackIdx - from),
      t0: Math.max(0, lap.t0 - before),
    })),
    stats: { ...ride.stats, movingMs: Math.max(0, ride.stats.movingMs - before - after) },
  };
}

/** Der letzte Punkt vor dem Losfahren, an dem das Rad noch stand. */
function departure(track: readonly TrackPoint[]): number {
  let found = 0;
  /** Seit diesem Punkt ist der Ort durchgehend bekannt. Vorher sucht das GPS, oft fährt man da schon. */
  let located = 0;
  for (let i = 0; i < track.length; i++) {
    if (track[i][4] - track[0][4] >= STANDSTILL_M || pedalled(track[i])) break;
    if (track[i][1] == null) located = i + 1;
    if (track[i][0] - track[0][0] < STANDSTILL_MS) continue;
    if (located > i || track[i][0] - track[located][0] < WINDOW_MS) continue;
    if (speedBefore(track, i, WINDOW_MS) < PAUSE_SPEED) found = i;
  }
  return found;
}

/** Der erste Punkt, ab dem das Rad nur noch stand. */
function arrival(track: readonly TrackPoint[]): number {
  const last = track.length - 1;
  let found = last;
  for (let i = last; i >= 0; i--) {
    if (track[last][4] - track[i][4] >= STANDSTILL_M || pedalled(track[i])) break;
    if (track[last][0] - track[i][0] < STANDSTILL_MS) continue;
    if (speedAfter(track, i, WINDOW_MS) < PAUSE_SPEED) found = i;
  }
  return found < last && lostReception(track, found) ? last : found;
}

/** Ab `at` kein Ort mehr, und bis zuletzt schnell unterwegs: dann fehlt das GPS, nicht die Fahrt. */
function lostReception(track: readonly TrackPoint[], at: number): boolean {
  if (track[track.length - 1][1] != null) return false;
  let moved = at;
  while (moved > 0 && track[moved - 1][4] === track[at][4]) moved--;
  return speedBefore(track, moved, WINDOW_MS / 2) >= LOST_SPEED;
}

function speedBefore(track: readonly TrackPoint[], at: number, ms: number): number {
  let i = at;
  while (i > 0 && track[at][0] - track[i][0] < ms) i--;
  return speed(track[i], track[at]);
}

function speedAfter(track: readonly TrackPoint[], at: number, ms: number): number {
  let i = at;
  while (i < track.length - 1 && track[i][0] - track[at][0] < ms) i++;
  return speed(track[at], track[i]);
}

/** Meter je Sekunde zwischen zwei Punkten. */
function speed(a: TrackPoint, b: TrackPoint): number {
  return b[0] > a[0] ? (b[4] - a[4]) / ((b[0] - a[0]) / 1000) : 0;
}

const pedalled = ([, , , , , , cadence, power]: TrackPoint): boolean => !!cadence || !!power;

/** Aufgezeichnete Zeit, ohne die Pausen darin. */
function countedMs(track: readonly TrackPoint[]): number {
  return stretches(track).reduce((sum, { from, to }) => sum + track[to - 1][0] - track[from][0], 0);
}
