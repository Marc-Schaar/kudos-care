import { describe, expect, it } from 'vitest';

import { haversine } from '../../app-radcomputer/core/geo';
import { openRoute } from './open-route';
import { LonLat } from './ride-picture';

const HOME: LonLat = [7.1, 50.7];
/** Schritte von rund 110 m nach Norden. */
const north = (from: number, to: number): LonLat[] =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => [
    HOME[0],
    HOME[1] + (from + (to > from ? i : -i)) * 0.001,
  ]);

const nearest = (pieces: readonly LonLat[][], [lon, lat]: LonLat) =>
  Math.min(...pieces.flat().map(([x, y]) => haversine(lat, lon, y, x)));

describe('Strecke im Bild', () => {
  it('zeigt weder Anfang noch Ende', () => {
    const route = north(0, 60);
    const pieces = openRoute(route);
    expect(pieces).toHaveLength(1);
    expect(nearest(pieces, route[0])).toBeGreaterThan(200);
    expect(nearest(pieces, route[60])).toBeGreaterThan(200);
  });

  it('verrät Zuhause auch nicht, wenn die Runde dort noch einmal vorbeikommt', () => {
    const route = [...north(0, 40), ...north(39, -40), ...north(-39, 0)];
    const pieces = openRoute(route);
    expect(pieces.length).toBeGreaterThan(1);
    expect(nearest(pieces, HOME)).toBeGreaterThan(200);
  });

  it('bleibt leer, wenn nichts übrig ist', () => {
    expect(openRoute(null)).toEqual([]);
    expect(openRoute(north(0, 2))).toEqual([]);
  });
});
