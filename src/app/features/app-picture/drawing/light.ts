import { LonLat } from '../models/ride-picture';
import { Box, Xy, fitRoute, thin, tracePath } from './route';

/** Das Lime der App. Im Bild trägt es nur die Spur der Fahrt. */
const LIME = '200 240 96';

/** Die Fahrt als Licht auf dem Kamm. Die Bäume davor verdecken es stellenweise, wie ein Scheinwerfer. */
export function drawRidgeLight(
  ctx: CanvasRenderingContext2D,
  line: (x: number) => number,
  width: number,
): void {
  const points: Xy[] = [];
  for (let x = -30; x <= width + 30; x += 6) points.push([x, line(x) - 6]);
  drawLight(ctx, points);
}

/** Die Form der Strecke als Lichtspur am Himmel, wie mit langer Belichtung. */
export function drawTrail(
  ctx: CanvasRenderingContext2D,
  route: readonly (readonly LonLat[])[],
  box: Box,
): void {
  const layer = document.createElement('canvas');
  layer.width = ctx.canvas.width;
  layer.height = ctx.canvas.height;
  const paint = layer.getContext('2d');
  if (!paint) return;
  const pieces = fitRoute(route, box)
    .map((piece) => thin(piece, 5))
    .filter((piece) => piece.length > 2);
  for (const piece of pieces) drawLight(paint, piece);
  // Wo Anfang und Ende weggelassen sind, läuft das Licht aus, statt abzureißen.
  paint.globalCompositeOperation = 'destination-out';
  for (const piece of pieces) {
    for (const [x, y] of [piece[0], piece[piece.length - 1]]) {
      const fade = paint.createRadialGradient(x, y, 0, x, y, FADE);
      fade.addColorStop(0, 'rgb(0 0 0 / 1)');
      fade.addColorStop(0.3, 'rgb(0 0 0 / 0.85)');
      fade.addColorStop(1, 'rgb(0 0 0 / 0)');
      paint.fillStyle = fade;
      paint.fillRect(x - FADE, y - FADE, 2 * FADE, 2 * FADE);
    }
  }
  ctx.drawImage(layer, 0, 0);
}

const FADE = 72;

function drawLight(ctx: CanvasRenderingContext2D, points: readonly Xy[]): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  tracePath(ctx, points);
  // Erst der Schein, weit und schwach, dann der helle Kern.
  for (const [width, alpha, reach] of [
    [10, 0.16, 70],
    [7, 0.5, 26],
  ]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = `rgb(${LIME} / ${alpha})`;
    ctx.shadowColor = `rgb(${LIME} / 0.9)`;
    ctx.shadowBlur = reach;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgb(240 253 205)';
  ctx.stroke();
  ctx.restore();
}
