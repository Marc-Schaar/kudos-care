import { mercX, mercY } from '../../app-radcomputer/core/geo';
import { BikeTile, EXTENT } from '../../app-radcomputer/nav/bike-map/tile-decode';
import { LatLon } from './live.models';
import { nearestPlace, placeTile } from './nearest-place';

const HERE: LatLon = [47.32, 8.58];

/** Kachel um `HERE` mit Orten, jeweils so viele Meter weiter östlich. */
function tile(...places: [name: string, rank: number, east: number][]) {
  const id = placeTile(HERE);
  const n = 2 ** id.z;
  const perMeter = 1 / (40075016.686 * Math.cos((HERE[0] * Math.PI) / 180));
  return {
    ...id,
    tile: {
      places: places.map(([text, rank, east]) => ({
        text,
        rank,
        town: true,
        x: ((mercX(HERE[1]) + east * perMeter) * n - id.x) * EXTENT,
        y: (mercY(HERE[0]) * n - id.y) * EXTENT,
      })),
    } as unknown as BikeTile,
  };
}

describe('nearestPlace', () => {
  it('nimmt den nächsten Ort', () => {
    expect(nearestPlace(HERE, tile(['Küsnacht', 2, 2000], ['Erlenbach', 2, 900]))).toBe(
      'Erlenbach',
    );
  });

  it('lässt eine Stadt weiter reichen als ein Dorf', () => {
    expect(nearestPlace(HERE, tile(['Zürich', 0, 4000], ['Dorf', 2, 2400]))).toBe('Zürich');
    expect(nearestPlace(HERE, tile(['Zürich', 0, 4000], ['Dorf', 2, 500]))).toBe('Dorf');
  });

  it('sagt nichts, wenn alles zu weit weg ist', () => {
    expect(nearestPlace(HERE, tile(['Dorf', 2, 2600]))).toBeNull();
    expect(nearestPlace(HERE, tile())).toBeNull();
  });
});
