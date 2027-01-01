import { haversine } from '../../../app-radcomputer/core/geo';
import { MapCamera } from '../../../app-radcomputer/nav/map-camera';
import { LatLon } from '../../models/live.models';

export const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** Wie weit man nach dem Anteil `t` eines Wegs ist, und welche seiner Punkte schon hinter einem liegen. */
export function along(path: readonly LatLon[], t: number): { at: LatLon; passed: number } {
  const legs = path.slice(1).map((to, i) => haversine(path[i][0], path[i][1], to[0], to[1]));
  let left = legs.reduce((sum, leg) => sum + leg, 0) * Math.min(1, Math.max(0, t));
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i] && legs[i] > 0) {
      const k = left / legs[i];
      const [a, b] = [path[i], path[i + 1]];
      return { at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], passed: i };
    }
    left -= legs[i];
  }
  return { at: path[path.length - 1], passed: path.length - 1 };
}

/** Zwischen zwei Kameras. Ein Bruchteil der Strecke auf dem Schirm ist auf jeder Stufe gleich viel. */
export function between(from: MapCamera, to: MapCamera, t: number): MapCamera {
  const zoom = from.zoom + (to.zoom - from.zoom) * t;
  // Beim Hineinzoomen erst heran, dann hin: sonst fliegt das Ziel aus dem Bild.
  const k =
    to.zoom === from.zoom ? t : (1 - 2 ** (from.zoom - zoom)) / (1 - 2 ** (from.zoom - to.zoom));
  return {
    x: from.x + (to.x - from.x) * k,
    y: from.y + (to.y - from.y) * k,
    zoom,
    bearing: from.bearing + (to.bearing - from.bearing) * t,
    anchorY: from.anchorY + (to.anchorY - from.anchorY) * t,
  };
}
