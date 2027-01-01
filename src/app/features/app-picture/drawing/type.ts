import { LOCALE } from '../../../core/i18n/language';
import { PictureFigure, RidePicture } from '../models/ride-picture';

const DISPLAY = '"Barlow Condensed", "DIN Condensed", "Arial Narrow", sans-serif';
const TEXT = 'Barlow, system-ui, sans-serif';
/** Höhe der Versalien von Barlow Condensed, als Anteil der Schriftgröße. */
const CAP = 0.7;
const SENTENCE = 36;
const WEATHER_SOURCE = $localize`Wetter: Open-Meteo.com`;

/** Diese Schriften müssen da sein, bevor gezeichnet wird: eine Zeichenfläche wartet nicht auf sie. */
const FACES = [`700 100px ${DISPLAY}`, `600 40px ${DISPLAY}`, `500 30px ${TEXT}`];

/** Fehlt eine, steht dort die Schrift des Geräts. Das ist besser als gar kein Bild. */
export async function loadFaces(): Promise<void> {
  await Promise.allSettled(FACES.map(async (face) => document.fonts.load(face)));
}

interface Place {
  x: number;
  y: number;
  width: number;
}

/** Eine Zeile darf groß sein, zwei bleiben kleiner: sonst drückt der Titel die Berge aus dem Bild. */
const ONE_ROW = [172, 156, 142, 130, 120, 110];
const TWO_ROWS = [122, 110, 100, 90];
/** Darunter stoßen die Punkte von Ä, Ö und Ü an die Zeile davor. */
const LEADING = 1;

/** Der Titel so groß, wie er passt, darunter das Wetter. Gibt zurück, wo die letzte Zeile steht. */
export function drawHeading(
  ctx: CanvasRenderingContext2D,
  picture: Pick<RidePicture, 'title' | 'weather'>,
  { x, y, width }: Place,
): number {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  let at = y;
  const title = picture.title.trim().toLocaleUpperCase(LOCALE);
  if (title) {
    const { size, rows } = fitTitle(ctx, title, width, ONE_ROW);
    ctx.font = `700 ${size}px ${DISPLAY}`;
    // Die Oberkante der Versalien steht auf `y`, nicht die der Zeile.
    at += size * CAP;
    rows.forEach((row, i) => ctx.fillText(row, x - size * 0.025, at + i * size * LEADING));
    at += (rows.length - 1) * size * LEADING;
  }
  if (picture.weather) {
    ctx.font = `500 ${SENTENCE}px ${TEXT}`;
    ctx.fillStyle = 'rgb(255 255 255 / 0.9)';
    at += title ? 64 : SENTENCE * CAP;
    wrap(ctx, picture.weather, width).forEach((row, i) => {
      if (i) at += SENTENCE * 1.35;
      ctx.fillText(row, x, at);
    });
  }
  return at;
}

/** Nur der Titel, die letzte Zeile auf `y`. Unter dem Foto ist weniger Platz, also eine Stufe kleiner. */
export function drawTitle(
  ctx: CanvasRenderingContext2D,
  title: string,
  { x, y, width }: Place,
): void {
  const text = title.trim().toLocaleUpperCase(LOCALE);
  if (!text) return;
  const { size, rows } = fitTitle(ctx, text, width, ONE_ROW.slice(3));
  const fitted = rows.length > 1 ? size * 0.82 : size;
  ctx.font = `700 ${fitted}px ${DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  rows.forEach((row, i) =>
    ctx.fillText(row, x - fitted * 0.025, y - (rows.length - 1 - i) * fitted * LEADING),
  );
}

function fitTitle(
  ctx: CanvasRenderingContext2D,
  title: string,
  width: number,
  oneRow: readonly number[],
): { size: number; rows: string[] } {
  for (const [count, sizes] of [
    [1, oneRow],
    [2, TWO_ROWS],
  ] as const) {
    for (const size of sizes) {
      ctx.font = `700 ${size}px ${DISPLAY}`;
      const rows = wrap(ctx, title, width);
      if (rows.length <= count && rows.every((row) => ctx.measureText(row).width <= width)) {
        return { size, rows };
      }
    }
  }
  const size = TWO_ROWS[TWO_ROWS.length - 1];
  const rows = wrap(ctx, title, width);
  return {
    size,
    rows: [clip(ctx, rows[0], width), clip(ctx, rows.slice(1).join(' '), width)].filter(Boolean),
  };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const rows: string[] = [];
  let row = '';
  for (const word of text.split(/\s+/)) {
    const next = row ? `${row} ${word}` : word;
    if (row && ctx.measureText(next).width > width) {
      rows.push(row);
      row = word;
    } else row = next;
  }
  if (row) rows.push(row);
  return rows;
}

function clip(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end).trimEnd()}…`).width > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

const VALUE = 128;
const UNIT = 46;
const UNIT_GAP = 12;

/** Die Zahlen auf dem Asphalt, über die ganze Breite. Den Anstieg kennzeichnet ein Pfeil, kein Wort. */
export function drawFigures(
  ctx: CanvasRenderingContext2D,
  figures: readonly PictureFigure[],
  { x, y, width }: Place,
): void {
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const sizes = figures.map(({ value, unit }) => {
    ctx.font = `700 ${VALUE}px ${DISPLAY}`;
    const number = ctx.measureText(value).width;
    ctx.font = `600 ${UNIT}px ${DISPLAY}`;
    return { number, all: number + UNIT_GAP + ctx.measureText(unit).width };
  });
  const total = sizes.reduce((sum, size) => sum + size.all, 0);
  const shrink = Math.min(1, (width - 48 * (figures.length - 1)) / total);
  const free = figures.length > 1 ? (width - total * shrink) / (figures.length - 1) : 0;
  const gap = figures.length > 2 ? free : Math.min(free, 110);
  let left = x;
  figures.forEach((figure, i) => {
    ctx.save();
    ctx.translate(left, y);
    ctx.scale(shrink, shrink);
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${VALUE}px ${DISPLAY}`;
    ctx.fillText(figure.value, -4, 0);
    ctx.fillStyle = 'rgb(255 255 255 / 0.82)';
    ctx.font = `600 ${UNIT}px ${DISPLAY}`;
    const unitX = sizes[i].number + UNIT_GAP;
    ctx.fillText(figure.unit, unitX, 0);
    if (figure.climb) drawClimbArrow(ctx, unitX + 2, -VALUE * CAP);
    ctx.restore();
    left += sizes[i].all * shrink + gap;
  });
}

/** Pfeil schräg nach oben, mit der Oberkante der Ziffern bündig. */
function drawClimbArrow(ctx: CanvasRenderingContext2D, x: number, top: number): void {
  const size = 24;
  ctx.strokeStyle = 'rgb(255 255 255 / 0.82)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(x, top + size + 2.5);
  ctx.lineTo(x + size - 1, top + 3.5);
  ctx.moveTo(x + 5, top + 2.5);
  ctx.lineTo(x + size, top + 2.5);
  ctx.lineTo(x + size, top + size - 2.5);
  ctx.stroke();
}

/** Unten: links KUDOS | CARE wie oben in der App, rechts das Datum. */
export function drawFooter(
  ctx: CanvasRenderingContext2D,
  picture: Pick<RidePicture, 'date' | 'weather'>,
  { x, y, width }: Place,
): void {
  drawWordmark(ctx, x, y);
  ctx.font = `500 30px ${TEXT}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgb(255 255 255 / 0.82)';
  ctx.fillText(picture.date, x + width, y);
  if (picture.weather) {
    // Die Lizenz der Wetterdaten verlangt die Quelle, auch im Bild.
    ctx.font = `500 21px ${TEXT}`;
    ctx.fillStyle = 'rgb(255 255 255 / 0.62)';
    ctx.fillText(WEATHER_SOURCE, x + width, y + 32);
  }
  ctx.textAlign = 'left';
}

function drawWordmark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 34px ${DISPLAY}`;
  ctx.fillStyle = 'rgb(255 255 255 / 0.92)';
  const spaced = (text: string, from: number): number => {
    let at = from;
    for (const letter of text) {
      ctx.fillText(letter, at, y);
      at += ctx.measureText(letter).width + 2;
    }
    return at;
  };
  const end = spaced('KUDOS', x);
  ctx.fillStyle = '#c8f060';
  ctx.fillRect(end + 8, y - 27, 2, 32);
  ctx.fillStyle = 'rgb(255 255 255 / 0.92)';
  spaced('CARE', end + 20);
}

/** Die Höhe des Gipfels, wie auf einer Karte darüber. */
export function drawSummit(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  bounds: { x: number; width: number },
): void {
  ctx.font = `600 42px ${DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  const half = ctx.measureText(label).width / 2;
  const at = Math.min(bounds.x + bounds.width - half, Math.max(bounds.x + half, x));
  ctx.fillRect(Math.min(at + half, Math.max(at - half, x)) - 1, y - 62, 2, 30);
  ctx.fillText(label, at, y - 76);
  ctx.textAlign = 'left';
}
