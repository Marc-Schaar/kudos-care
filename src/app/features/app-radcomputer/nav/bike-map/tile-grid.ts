import { mercX, mercY } from '../../core/geo';

/** Feiner als Stufe 14 liefert der Kartendienst nicht, darüber wird gezeichnet statt geladen. */
export const MAX_TILE_ZOOM = 14;
/** Gröber braucht die Übersicht einer Tour nicht zu sein. */
export const MIN_TILE_ZOOM = 6;

export interface TileId {
  z: number;
  x: number;
  y: number;
}

export const tileKey = ({ z, x, y }: TileId): string => `${z}/${x}/${y}`;

export function parentOf({ z, x, y }: TileId): TileId {
  return { z: z - 1, x: x >> 1, y: y >> 1 };
}

/**
 * Ab dieser Stufe lohnt es sich: dort passt der ganze Ausschnitt auch in eine flache Vorschau.
 * Gröbere Kacheln zeigen halbe Länder und wiegen am meisten.
 */
const firstZoom = (span: number): number => {
  const fits = Math.floor(Math.log2(1 / Math.max(span, 1e-9))) - 2;
  return Math.max(MIN_TILE_ZOOM, Math.min(fits, MAX_TILE_ZOOM - 2));
};

/** So viele Kachelbreiten neben der Strecke kommen mit: genug, um sich bei einem Umweg zurechtzufinden. */
const REACH = 0.5;

/**
 * Die Kacheln entlang einer Strecke, auf allen Stufen. Die groben stehen vorn: reicht der Platz
 * nicht für alles, fehlt hinten Detail und nicht vorn die Übersicht.
 */
export function corridorTiles(points: readonly { lat: number; lon: number }[]): TileId[] {
  const out: TileId[] = [];
  const box = { west: 1, east: 0, north: 1, south: 0 };
  for (const p of points) {
    box.west = Math.min(box.west, mercX(p.lon));
    box.east = Math.max(box.east, mercX(p.lon));
    box.north = Math.min(box.north, mercY(p.lat));
    box.south = Math.max(box.south, mercY(p.lat));
  }
  const span = Math.max(box.east - box.west, box.south - box.north);
  for (let z = firstZoom(span); z <= MAX_TILE_ZOOM; z++) {
    const n = 2 ** z;
    const seen = new Set<number>();
    const add = (wx: number, wy: number): void => {
      for (let x = Math.floor(wx - REACH); x <= Math.floor(wx + REACH); x++) {
        for (let y = Math.floor(wy - REACH); y <= Math.floor(wy + REACH); y++) {
          if (y < 0 || y >= n) continue;
          const id = { z, x: ((x % n) + n) % n, y };
          const key = id.x * n + id.y;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(id);
        }
      }
    };
    let last: { x: number; y: number } | null = null;
    for (const p of points) {
      const at = { x: mercX(p.lon) * n, y: mercY(p.lat) * n };
      // Lange gerade Stücke haben kaum Punkte: dazwischen in halben Kacheln weitergehen.
      const steps = last
        ? Math.max(1, Math.ceil(Math.hypot(at.x - last.x, at.y - last.y) / REACH))
        : 1;
      for (let i = last ? 1 : steps; i <= steps; i++) {
        const t = i / steps;
        add(last ? last.x + (at.x - last.x) * t : at.x, last ? last.y + (at.y - last.y) * t : at.y);
      }
      last = at;
    }
  }
  return out;
}

const METERS_PER_WORLD = 40075016.686;

/** Die Kacheln im Umkreis um einen Ort, ebenfalls von grob nach fein. */
export function areaTiles(lat: number, lon: number, radiusM: number): TileId[] {
  const reach = radiusM / (METERS_PER_WORLD * Math.cos((lat * Math.PI) / 180));
  const out: TileId[] = [];
  for (let z = firstZoom(2 * reach); z <= MAX_TILE_ZOOM; z++) {
    const n = 2 ** z;
    const cx = mercX(lon) * n;
    const cy = mercY(lat) * n;
    const r = reach * n;
    for (let x = Math.floor(cx - r); x <= Math.floor(cx + r); x++) {
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(n - 1, Math.floor(cy + r)); y++) {
        // Abstand zur nächsten Kante der Kachel, damit aus dem Quadrat ein Kreis wird.
        const dx = Math.max(x - cx, 0, cx - (x + 1));
        const dy = Math.max(y - cy, 0, cy - (y + 1));
        if (Math.hypot(dx, dy) <= r) out.push({ z, x: ((x % n) + n) % n, y });
      }
    }
  }
  return out;
}
