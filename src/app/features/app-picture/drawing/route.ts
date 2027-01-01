import { LonLat } from '../models/ride-picture';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Xy = readonly [x: number, y: number];

/** Die Strecke, so groß wie möglich in die Mitte von `box` gelegt, Norden oben. */
export function fitRoute(pieces: readonly (readonly LonLat[])[], box: Box): Xy[][] {
  const all = pieces.flat();
  if (all.length < 2) return [];
  const lats = all.map(([, lat]) => lat);
  const south = Math.min(...lats);
  const north = Math.max(...lats);
  // Längengrade rücken nach Norden zusammen.
  const squeeze = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const xs = all.map(([lon]) => lon * squeeze);
  const west = Math.min(...xs);
  const width = Math.max(...xs) - west;
  const height = north - south;
  if (width <= 0 && height <= 0) return [];
  const scale = Math.min(box.width / (width || 1e-9), box.height / (height || 1e-9));
  const left = box.x + (box.width - width * scale) / 2;
  const top = box.y + (box.height - height * scale) / 2;
  return pieces.map((piece) =>
    piece.map(
      ([lon, lat]): Xy => [left + (lon * squeeze - west) * scale, top + (north - lat) * scale],
    ),
  );
}

/** Ein Weg durch die Punkte, an den Ecken weich: eine Lichtspur knickt nicht. */
export function tracePath(ctx: CanvasRenderingContext2D, points: readonly Xy[]): void {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nextX, nextY] = points[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  }
  const [x, y] = points[points.length - 1];
  ctx.lineTo(x, y);
}

/** Punkte zusammenfassen, die im Bild enger als `gap` liegen: sonst zittert die Spur. */
export function thin(points: readonly Xy[], gap: number): Xy[] {
  const kept: Xy[] = [];
  for (const point of points) {
    const last = kept[kept.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) >= gap) kept.push(point);
  }
  const end = points[points.length - 1];
  if (end && kept[kept.length - 1] !== end) kept.push(end);
  return kept;
}
