import { mercX, mercY } from '../../app-radcomputer/core/geo';
import { BikeTile, EXTENT } from '../../app-radcomputer/nav/bike-map/tile-decode';
import { TileId } from '../../app-radcomputer/nav/bike-map/tile-grid';
import { LatLon } from './live.models';

/** Stufe, auf der die Karte Städte, Dörfer und Stadtteile kennt, aber noch keine Viertel. */
export const PLACE_ZOOM = 12;
const METERS_PER_WORLD = 40075016.686;

/**
 * Wie weit ein Ort reicht (m), nach `PlaceLabel.rank`: Stadt, Kleinstadt, Dorf, Stadtteil. Wer fünf
 * Kilometer vor einer Großstadt steht, ist „bei“ ihr, vor einem Dorf nicht.
 */
const REACH = [9000, 4000, 2500, 2200];

export function placeTile([lat, lon]: LatLon): TileId {
  const n = 2 ** PLACE_ZOOM;
  return { z: PLACE_ZOOM, x: Math.floor(mercX(lon) * n), y: Math.floor(mercY(lat) * n) };
}

/**
 * Der Ort, bei dem man gerade ist, aus der Kachel, die auch die Karte zeichnet: so erfährt kein
 * weiterer Dienst, wo jemand fährt. `null`, wenn keiner nah genug liegt.
 */
export function nearestPlace([lat, lon]: LatLon, at: TileId & { tile: BikeTile }): string | null {
  const n = 2 ** at.z;
  const perUnit = (METERS_PER_WORLD * Math.cos((lat * Math.PI) / 180)) / n / EXTENT;
  const x = (mercX(lon) * n - at.x) * EXTENT;
  const y = (mercY(lat) * n - at.y) * EXTENT;
  let best: { name: string; score: number } | null = null;
  for (const place of at.tile.places) {
    const reach = REACH[place.rank];
    if (!reach) continue;
    const score = (Math.hypot(place.x - x, place.y - y) * perUnit) / reach;
    if (score <= 1 && (!best || score < best.score)) best = { name: place.text, score };
  }
  return best?.name ?? null;
}
