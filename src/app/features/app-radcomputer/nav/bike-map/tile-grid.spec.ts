import { mercX, mercY } from '../../core/geo';
import { MAX_TILE_ZOOM, areaTiles, corridorTiles, parentOf, tileKey } from './tile-grid';

const at = (lat: number, lon: number, z: number): string =>
  tileKey({ z, x: Math.floor(mercX(lon) * 2 ** z), y: Math.floor(mercY(lat) * 2 ** z) });

describe('Kacheln eines Ausschnitts', () => {
  const zurich = { lat: 47.3744, lon: 8.5411 };
  const meilen = { lat: 47.27, lon: 8.65 };

  it('nimmt jede Kachel entlang der Strecke mit, auch zwischen weit entfernten Punkten', () => {
    const keys = new Set(corridorTiles([zurich, meilen]).map(tileKey));
    for (let t = 0; t <= 1; t += 0.01) {
      const x = mercX(zurich.lon) + (mercX(meilen.lon) - mercX(zurich.lon)) * t;
      const y = mercY(zurich.lat) + (mercY(meilen.lat) - mercY(zurich.lat)) * t;
      for (const z of [12, 13, 14]) {
        expect(keys).toContain(`${z}/${Math.floor(x * 2 ** z)}/${Math.floor(y * 2 ** z)}`);
      }
    }
  });

  it('nennt jede Kachel nur einmal und die groben zuerst', () => {
    const tiles = corridorTiles([zurich, meilen, zurich]);
    expect(new Set(tiles.map(tileKey)).size).toBe(tiles.length);
    const levels = tiles.map((t) => t.z);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(levels.at(-1)).toBe(MAX_TILE_ZOOM);
  });

  it('lädt für eine kurze Runde keine halben Länder, für eine lange Tour schon', () => {
    const first = (tiles: { z: number }[]): number => tiles[0].z;
    const short = first(corridorTiles([zurich, meilen]));
    const long = first(corridorTiles([zurich, { lat: 53.55, lon: 9.99 }]));
    expect(short).toBeGreaterThanOrEqual(9);
    expect(long).toBeLessThan(short);
  });

  it('bleibt auch für 200 km unter den Grenzen des Kartendienstes', () => {
    const tiles = corridorTiles([zurich, { lat: 48.78, lon: 9.18 }, { lat: 49.0, lon: 8.4 }]);
    expect(tiles.length).toBeLessThan(3000);
  });

  it('kommt mit einer Route aus einem einzigen Punkt zurecht', () => {
    expect(corridorTiles([zurich]).map(tileKey)).toContain(at(zurich.lat, zurich.lon, 14));
  });

  it('nimmt für die Umgebung einen Kreis, kein Quadrat', () => {
    const fine = areaTiles(zurich.lat, zurich.lon, 15_000).filter((t) => t.z === 14);
    const keys = new Set(fine.map(tileKey));
    const east = 15_000 / (111_320 * Math.cos((zurich.lat * Math.PI) / 180));
    const north = 15_000 / 111_320;
    expect(keys).toContain(at(zurich.lat, zurich.lon + east * 0.98, 14));
    expect(keys).toContain(at(zurich.lat + north * 0.98, zurich.lon, 14));
    expect(keys).not.toContain(at(zurich.lat + north * 0.95, zurich.lon + east * 0.95, 14));
  });

  it('kennt zu jeder Kachel die gröbere darüber', () => {
    expect(parentOf({ z: 14, x: 8581, y: 5737 })).toEqual({ z: 13, x: 4290, y: 2868 });
  });
});
