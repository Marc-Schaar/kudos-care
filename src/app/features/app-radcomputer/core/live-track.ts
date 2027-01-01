import { NavRoute } from '../nav/nav-models';
import { haversine } from './geo';
import { TrackPoint } from './models';

export type LatLon = [lat: number, lon: number];

/**
 * Um den Start bleibt alles verborgen: er ist meist die Haustür. Was hier wegfällt, verlässt das
 * Gerät nicht. Der Kreis liegt nicht um den Start selbst, sondern um den nächsten Punkt eines groben
 * Rasters: wer mehrere Fahrten sieht, fände die Haustür sonst in der Mitte ihrer Anfänge.
 */
const HIDE_M = 460;
/** So weit ist es vom Start bis zum Rand mindestens: der Rasterpunkt liegt höchstens 158 m daneben. */
export const HIDE_START_M = 300;
const GRID_DEG = 0.002;
/** Abstand zweier Punkte der geteilten Spur. Dichter bringt auf der Karte nichts mehr. */
const TRACK_STEP_M = 50;
/** So viele Punkte darf die geplante Strecke höchstens haben (Backend: `PositionSerializer`). */
const MAX_ROUTE_POINTS = 1500;
const MIN_ROUTE_STEP_M = 30;

/** Auf gut einen Meter genau, mehr braucht die Karte nicht. */
export const roundDeg = (deg: number): number => Math.round(deg * 1e5) / 1e5;
const snap = (deg: number): number => Math.round(deg / GRID_DEG) * GRID_DEG;

/** Ob ein Punkt im verborgenen Kreis um diesen Ort liegt. Dasselbe Maß für Karte und Bild. */
export function hiddenAround(lat: number, lon: number): (lat: number, lon: number) => boolean {
  const centre: LatLon = [snap(lat), snap(lon)];
  return (atLat, atLon) => haversine(centre[0], centre[1], atLat, atLon) < HIDE_M;
}

/**
 * Die Spur, wie Zuschauer sie sehen: ausgedünnt und ohne die Umgebung des Starts. Aus demselben
 * Track entsteht immer dieselbe Spur, auch nach einem Neuladen. Deshalb genügt dem Server eine Zahl
 * (`have`), um zu sagen, was ihm noch fehlt.
 */
export class LiveTrack {
  private seen = 0;
  private hidden: ((lat: number, lon: number) => boolean) | null = null;
  readonly points: LatLon[] = [];

  /** Liest, was im Track seit dem letzten Mal dazukam. */
  extend(track: readonly TrackPoint[]): void {
    for (; this.seen < track.length; this.seen++) {
      const [, lat, lon] = track[this.seen];
      if (lat == null || lon == null) continue;
      this.hidden ??= hiddenAround(lat, lon);
      if (this.hides(lat, lon)) continue;
      const last = this.points.at(-1);
      if (last && haversine(last[0], last[1], lat, lon) < TRACK_STEP_M) continue;
      this.points.push([roundDeg(lat), roundDeg(lon)]);
    }
  }

  /** Zu nah am Start, um es zu zeigen. Ohne bekannten Start gilt: lieber nichts zeigen. */
  hides(lat: number, lon: number): boolean {
    return !this.hidden || this.hidden(lat, lon);
  }

  /** Die geplante Strecke, ebenso ohne den Start. */
  routeLine(route: NavRoute): LatLon[] {
    const step = Math.max(MIN_ROUTE_STEP_M, route.lengthM / (MAX_ROUTE_POINTS - 2));
    const line: LatLon[] = [];
    let next = 0;
    route.points.forEach((point, index) => {
      if (point.dist < next && index < route.points.length - 1) return;
      next = point.dist + step;
      if (!this.hides(point.lat, point.lon)) line.push([roundDeg(point.lat), roundDeg(point.lon)]);
    });
    return line.slice(0, MAX_ROUTE_POINTS);
  }
}
