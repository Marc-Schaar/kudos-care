import { FORMATS, Format, Motif, RidePicture } from '../models/ride-picture';
import { PictureImages } from './images';
import { drawRidgeLight, drawTrail } from './light';
import { seeded } from './random';
import { RidgeLine, blur, ridgeLine } from './ridge';
import { Rgb, Sky, drawGrain, drawSky, mix, rgba, skyAt } from './sky';
import { drawFigures, drawFooter, drawHeading, drawSummit, drawTitle } from './type';

const MARGIN = 76;

/** Wo was steht, je Format. Die Story lässt oben und unten Platz für die Knöpfe der Apps. */
interface Layout {
  width: number;
  height: number;
  heading: number;
  /** Höchster Punkt der Berge; rückt tiefer, wenn der Titel zwei Zeilen braucht. */
  peak: number;
  valley: number;
  /** Kante der Fahrbahn. */
  ground: number;
  figures: number;
  footer: number;
}

const LAYOUTS: Record<Format, Layout> = {
  post: {
    ...FORMATS.post,
    heading: 80,
    peak: 400,
    valley: 800,
    ground: 1010,
    figures: 1196,
    footer: 1282,
  },
  story: {
    ...FORMATS.story,
    heading: 270,
    peak: 690,
    valley: 1150,
    ground: 1380,
    figures: 1566,
    footer: 1654,
  },
};

/** Ein eigenes Foto und welcher Teil davon zu sehen ist: 0 ist ganz links oder oben, 1 das andere Ende. */
export interface PicturePhoto {
  image: HTMLImageElement;
  at: number;
}

export function drawPicture(
  canvas: HTMLCanvasElement,
  picture: RidePicture,
  motif: Motif,
  format: Format,
  images: PictureImages,
  photo: PicturePhoto | null = null,
): void {
  const layout = LAYOUTS[format];
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (motif === 'photo' && photo) drawPhoto(ctx, picture, layout, images, photo);
  else if (motif === 'room') drawRoom(ctx, picture, layout, images);
  else drawOutside(ctx, picture, motif, layout, images);
  const text = textBox(layout);
  drawFigures(ctx, picture.figures, { ...text, y: layout.figures });
  drawFooter(ctx, picture, { ...text, y: layout.footer });
  drawGrain(ctx, layout.width, layout.height);
}

const textBox = ({ width }: Layout) => ({ x: MARGIN, width: width - 2 * MARGIN });

function drawOutside(
  ctx: CanvasRenderingContext2D,
  picture: RidePicture,
  motif: Motif,
  layout: Layout,
  images: PictureImages,
): void {
  const { width, height, ground } = layout;
  const sky = skyAt(picture.sun, picture.wet);
  const text = textBox(layout);
  drawSky(ctx, sky, width, layout.valley + 60, width * (picture.morning ? 0.16 : 0.84));
  drawShade(ctx, width, 0, layout.valley, 'rgb(6 8 12 / 0.45)', 'rgb(6 8 12 / 0)');
  const headingEnd = drawHeading(ctx, picture, { ...text, y: layout.heading });

  const ridge = motif === 'horizon' ? ridgeLine(picture.profile, width) : null;
  if (ridge) {
    const peak = Math.max(layout.peak, headingEnd + 150);
    drawMountains(ctx, sky, ridge, { ...layout, peak }, images);
    if (picture.summit) {
      const y = layout.valley - ridge.heights[ridge.top] * (layout.valley - peak);
      drawSummit(ctx, picture.summit, ridge.top, y, text);
    }
  } else {
    if (picture.route) {
      const top = headingEnd + 70;
      drawTrail(ctx, picture.route, {
        x: text.x + 50,
        y: top,
        width: text.width - 100,
        height: layout.valley - 60 - top,
      });
    }
    const line = () => ground - 190;
    drawForest(ctx, sky, { ...layout, line, haze: 0.3, scale: 1, from: 300 }, images);
  }
  drawNearTrees(ctx, sky, layout, images);
  drawRoad(ctx, layout, images);
  const size = !ridge && picture.route ? 700 : 900;
  drawBike(ctx, { width, stand: ground + 60, size }, images, sky.glow);
  if (picture.wet) drawRain(ctx, width, height);
  drawFloorShade(ctx, layout);
}

/** Lampe und Bodenkante im Foto der Werkstatt, in seinen Bildpunkten. */
const ROOM = { lampX: 1313, floor: 912 };

function drawRoom(
  ctx: CanvasRenderingContext2D,
  picture: RidePicture,
  layout: Layout,
  images: PictureImages,
): void {
  const { width, height, ground } = layout;
  ctx.fillStyle = '#08090b';
  ctx.fillRect(0, 0, width, height);
  if (images.room) {
    const scale = (ground - 20) / ROOM.floor;
    const { naturalWidth, naturalHeight } = images.room;
    ctx.drawImage(
      images.room,
      width * 0.56 - ROOM.lampX * scale,
      0,
      naturalWidth * scale,
      naturalHeight * scale,
    );
  }
  drawShade(ctx, width, 0, ground * 0.5, 'rgb(6 8 12 / 0.6)', 'rgb(6 8 12 / 0)');
  drawBike(ctx, { width, stand: ground + 60, size: 900 }, images, [255, 236, 206]);
  drawFloorShade(ctx, layout);
  drawHeading(ctx, picture, { ...textBox(layout), y: layout.heading });
}

/**
 * Das eigene Foto über dem Kamm der Fahrt: unten der Wald in Schwarz, darauf die Schrift. So ist jedes
 * Foto hell genug und jede Zahl lesbar, ohne einen Kasten darüber.
 */
function drawPhoto(
  ctx: CanvasRenderingContext2D,
  picture: RidePicture,
  layout: Layout,
  images: PictureImages,
  { image, at }: PicturePhoto,
): void {
  const { width, height } = layout;
  const valley = layout.figures - 350;
  const reach = valley + 40;
  const scale = Math.max(width / image.naturalWidth, reach / image.naturalHeight);
  const wide = image.naturalWidth * scale;
  const tall = image.naturalHeight * scale;
  ctx.fillStyle = '#08090b';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, (width - wide) * at, (reach - tall) * at, wide, tall);
  drawShade(ctx, width, valley - 420, valley, 'rgb(6 8 12 / 0)', 'rgb(6 8 12 / 0.55)');

  const ridge = ridgeLine(picture.profile, width);
  const rise = 210;
  const line = (x: number) => valley - (ridge ? columnOf(ridge.heights, x) * rise : 0);
  if (ridge) drawRidgeLight(ctx, line, width);
  const layer = newLayer(width, height);
  if (layer) {
    fillForest(layer, line, { width, bottom: height, scale: 0.9, from: 300 }, images);
    layer.globalCompositeOperation = 'source-atop';
    layer.fillStyle = 'rgb(8 9 11 / 0.9)';
    layer.fillRect(0, 0, width, height);
    ctx.drawImage(layer.canvas, 0, 0);
  }
  drawTitle(ctx, picture.title, { ...textBox(layout), y: layout.figures - 158 });
}

/**
 * Die Höhen der Fahrt als Gebirge: hinten der Kamm, auf dem man gefahren ist, davor zwei niedrigere
 * Züge derselben Linie. Sie geben dem Bild Tiefe und erfinden keinen zweiten Berg.
 */
function drawMountains(
  ctx: CanvasRenderingContext2D,
  sky: Sky,
  ridge: RidgeLine,
  layout: Layout,
  images: PictureImages,
): void {
  const { width, valley, peak } = layout;
  const rise = valley - peak;
  drawRidgeLight(ctx, (x) => valley - columnOf(ridge.heights, x) * rise, width);
  const ranges = [
    { heights: ridge.heights, lift: 1, drop: 0, haze: 0.5, scale: 0.9, from: 300 },
    { heights: blur(ridge.heights, 46), lift: 0.52, drop: 34, haze: 0.3, scale: 1.15, from: 980 },
    { heights: blur(ridge.heights, 90), lift: 0.22, drop: 74, haze: 0.12, scale: 1.4, from: 60 },
  ];
  for (const { heights, lift, drop, ...look } of ranges) {
    const line = (x: number) => valley + drop - columnOf(heights, x) * rise * lift;
    drawForest(ctx, sky, { ...layout, ...look, line }, images);
  }
}

const columnOf = (heights: readonly number[], x: number): number =>
  heights[Math.min(heights.length - 1, Math.max(0, Math.round(x)))];

/** Ein bewaldeter Zug mit der Kante auf `line`. `haze` ist die Luft davor: weit weg ist heller. */
function drawForest(
  ctx: CanvasRenderingContext2D,
  sky: Sky,
  range: Pick<Layout, 'width' | 'valley' | 'ground' | 'peak'> & {
    line: (x: number) => number;
    haze: number;
    scale: number;
    from: number;
  },
  images: PictureImages,
): void {
  const { width, ground, line, haze } = range;
  const layer = newLayer(width, ground);
  if (!layer) return;
  fillForest(layer, line, { ...range, bottom: ground }, images);
  layer.globalCompositeOperation = 'source-atop';
  const air = mix(sky.middle, sky.low, 0.35);
  const mist = layer.createLinearGradient(0, range.peak, 0, ground);
  mist.addColorStop(0, rgba(air, haze * 0.45));
  mist.addColorStop(1, rgba(air, Math.min(0.9, haze * 1.5)));
  layer.fillStyle = mist;
  layer.fillRect(0, 0, width, ground);
  ctx.drawImage(layer.canvas, 0, 0);
}

/** Der Wald als Foto; fehlt es, bleibt der Umriss des Bergs. */
function fillForest(
  layer: CanvasRenderingContext2D,
  line: (x: number) => number,
  box: { width: number; bottom: number; scale: number; from: number },
  images: PictureImages,
): void {
  if (images.ridge) return images.ridge.draw(layer, line, box);
  layer.fillStyle = '#1b1f26';
  layer.beginPath();
  layer.moveTo(0, box.bottom);
  for (let x = 0; x <= box.width; x += 4) layer.lineTo(x, line(x));
  layer.lineTo(box.width, box.bottom);
  layer.fill();
}

/** Ganz vorn der Waldrand hinter der Straße, fast schwarz. */
function drawNearTrees(
  ctx: CanvasRenderingContext2D,
  sky: Sky,
  { width, ground }: Layout,
  images: PictureImages,
): void {
  const layer = newLayer(width, ground);
  if (!layer || !images.trees) return;
  images.trees.draw(layer, () => ground - 104, { width, bottom: ground, scale: 0.62, from: 620 });
  layer.globalCompositeOperation = 'source-atop';
  const mist = layer.createLinearGradient(0, ground - 180, 0, ground);
  mist.addColorStop(0, rgba(sky.middle, 0.12));
  mist.addColorStop(1, rgba(mix(sky.middle, sky.low, 0.4), 0.45));
  layer.fillStyle = mist;
  layer.fillRect(0, 0, width, ground);
  ctx.drawImage(layer.canvas, 0, 0);
}

/** Die Fahrbahnkante liegt im Foto 109 Punkte unter dem oberen Rand. */
const ROAD_EDGE = 109;

function drawRoad(
  ctx: CanvasRenderingContext2D,
  { width, height, ground }: Layout,
  images: PictureImages,
): void {
  ctx.fillStyle = '#0e1013';
  ctx.fillRect(0, ground, width, height - ground);
  if (!images.road) return;
  const tall = images.road.naturalHeight;
  ctx.drawImage(images.road, 0, 0, width, tall, 0, ground - ROAD_EDGE, width, tall);
}

/** Das Rad mittig, mit den Reifen auf `stand`. Die Naben liegen in jedem Radbild an derselben Stelle. */
function drawBike(
  ctx: CanvasRenderingContext2D,
  { width, stand, size }: { width: number; stand: number; size: number },
  images: PictureImages,
  glow: Rgb,
): void {
  if (!images.bike.length) return;
  const tall = size / 2;
  const left = (width - size) / 2 - size * 0.014;
  for (const hub of [105, 295]) {
    ctx.save();
    ctx.translate(left + (hub / 400) * size, stand);
    ctx.scale(1, 0.09);
    const reach = size * 0.2;
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
    shade.addColorStop(0, 'rgb(0 0 0 / 0.95)');
    shade.addColorStop(0.5, 'rgb(0 0 0 / 0.55)');
    shade.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(-reach, -reach, reach * 2, reach * 2);
    ctx.restore();
  }

  const layer = newLayer(size, tall);
  if (!layer) return;
  for (const half of images.bike) layer.drawImage(half, 0, 0, size, tall);
  // Das Rad steht im selben Licht wie alles andere: oben heller, unten im Schatten der Straße.
  layer.globalCompositeOperation = 'source-atop';
  const light = layer.createLinearGradient(0, 0, 0, tall);
  light.addColorStop(0, rgba(glow, 0.1));
  light.addColorStop(0.5, rgba(glow, 0));
  light.addColorStop(1, 'rgb(6 8 12 / 0.28)');
  layer.fillStyle = light;
  layer.fillRect(0, 0, size, tall);
  ctx.drawImage(layer.canvas, left, stand - tall * 0.94);
}

function drawRain(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const random = seeded(11);
  ctx.strokeStyle = 'rgb(205 216 232 / 0.3)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 520; i++) {
    const length = 14 + random() ** 2 * 52;
    const x = random() * width * 1.1;
    const y = random() * height;
    ctx.moveTo(x, y);
    ctx.lineTo(x - length * 0.2, y + length);
  }
  ctx.stroke();
}

/** Nach unten wird es dunkel: dort stehen die Zahlen, und dort enden die Fotos. */
function drawFloorShade(ctx: CanvasRenderingContext2D, { width, height, ground }: Layout): void {
  const from = ground + 50;
  const to = ground + 225;
  const shade = ctx.createLinearGradient(0, from, 0, to);
  shade.addColorStop(0, 'rgb(6 7 9 / 0)');
  shade.addColorStop(0.7, 'rgb(6 7 9 / 0.84)');
  shade.addColorStop(1, 'rgb(6 7 9)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, from, width, height - from);
}

function drawShade(
  ctx: CanvasRenderingContext2D,
  width: number,
  from: number,
  to: number,
  start: string,
  end: string,
): void {
  const shade = ctx.createLinearGradient(0, from, 0, to);
  shade.addColorStop(0, start);
  shade.addColorStop(1, end);
  ctx.fillStyle = shade;
  ctx.fillRect(0, from, width, to - from);
}

function newLayer(width: number, height: number): CanvasRenderingContext2D | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}
