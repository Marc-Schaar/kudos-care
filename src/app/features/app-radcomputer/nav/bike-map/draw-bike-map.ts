import { Theme } from '../../core/models';
import { MapCamera, TILE, Viewport } from '../map-camera';
import { FILLS, LINES, MapPalette, PALETTES, lineWidth } from './map-style';
import { BikeTile, EXTENT, PlaceLabel, RoadLabel, ShapeKey } from './tile-decode';
import { TileId } from './tile-grid';

export interface PlacedTile extends TileId {
  tile: BikeTile;
}

/** Was die Karte darüber noch zeichnet. Namen weichen dem aus, sonst steht „KÜSN CHT“ da. */
export interface Foreground {
  /** Die Route als x, y, x, y, … in Web-Mercator (0..1) */
  line?: ArrayLike<number> | null;
  dot?: { x: number; y: number } | null;
}

/** Ab hier stehen Straßennamen, ab hier Trinkbrunnen. */
const ROAD_NAMES_FROM = 14.5;
const TAPS_FROM = 14;
/** Zwischen zwei Brunnen liegen mindestens so viele Pixel. */
const TAP_EVERY_PX = 72;
const ROAD_FONT = 15;
/** Läuft die Route schräg durch den Ort, rückt sein Name noch ein Stück weiter zur Seite. */
const DIAGONAL = 16;
/** So weit rückt ein Straßenname neben die Route. */
const BESIDE = ROAD_FONT + 8;
const PLACE_FONT = { town: 19, part: 15 };
const FAMILY = "'Barlow Condensed', 'DIN Alternate', 'Arial Narrow', sans-serif";
/** Derselbe Straßenname steht erst nach so vielen Pixeln noch einmal da. */
const REPEAT_PX = 280;
/** Luft um eine Beschriftung herum */
const CLEARANCE = 8;
const MAX_LABELS = 26;

/** Einmal gebaute Pfade je Kachel: das Zerlegen kostet, das Zeichnen danach kaum noch etwas. */
const pathCache = new WeakMap<BikeTile, Partial<Record<ShapeKey, Path2D>>>();

function pathOf(tile: BikeTile, key: ShapeKey, closed: boolean): Path2D | null {
  const rings = tile.shapes[key];
  if (!rings?.length) return null;
  let paths = pathCache.get(tile);
  if (!paths) pathCache.set(tile, (paths = {}));
  let path = paths[key];
  if (!path) {
    path = new Path2D();
    for (const ring of rings) {
      path.moveTo(ring[0], ring[1]);
      for (let i = 2; i < ring.length; i += 2) path.lineTo(ring[i], ring[i + 1]);
      if (closed) path.closePath();
    }
    paths[key] = path;
  }
  return path;
}

interface Frame {
  ctx: CanvasRenderingContext2D;
  cam: MapCamera;
  view: Viewport;
  dpr: number;
  cos: number;
  sin: number;
}

/** Bildschirmpunkt zu einem Punkt in einer Kachel, in CSS-Pixeln. */
function project(f: Frame, t: TileId, x: number, y: number): [number, number] {
  const scale = TILE * 2 ** f.cam.zoom;
  const dx = ((t.x + x / EXTENT) / 2 ** t.z - f.cam.x) * scale;
  const dy = ((t.y + y / EXTENT) / 2 ** t.z - f.cam.y) * scale;
  return [
    f.view.w / 2 + dx * f.cos - dy * f.sin,
    f.view.h * f.cam.anchorY + dx * f.sin + dy * f.cos,
  ];
}

/** Stellt die Zeichenfläche auf die Einheiten der Kachel ein und gibt Pixel je Einheit zurück. */
function enter(f: Frame, t: TileId): number {
  const unit = (TILE * 2 ** (f.cam.zoom - t.z)) / EXTENT;
  const [x, y] = project(f, t, 0, 0);
  const s = unit * f.dpr;
  f.ctx.setTransform(s * f.cos, s * f.sin, -s * f.sin, s * f.cos, x * f.dpr, y * f.dpr);
  return unit;
}

/**
 * Zeichnet die Karte. `tiles` darf Kacheln verschiedener Stufen mischen: ohne Netz füllt eine
 * gröbere die Lücke, die feineren liegen dann darüber.
 */
export function drawBikeMap(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  dpr: number,
  cam: MapCamera,
  tiles: readonly PlacedTile[],
  theme: Theme,
  front: Foreground = {},
): void {
  const colors = PALETTES[theme];
  const rot = (-cam.bearing * Math.PI) / 180;
  const f: Frame = { ctx, cam, view, dpr, cos: Math.cos(rot), sin: Math.sin(rot) };

  ctx.setLineDash([]);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = colors.land;
  ctx.fillRect(0, 0, view.w, view.h);

  const levels = [...new Set(tiles.map((t) => t.z))].sort((a, b) => a - b);
  levels.forEach((z, i) => {
    const level = tiles.filter((t) => t.z === z);
    if (i > 0) {
      // Die gröbere Karte darunter soll nicht durchscheinen.
      ctx.fillStyle = colors.land;
      for (const t of level) {
        enter(f, t);
        ctx.fillRect(0, 0, EXTENT, EXTENT);
      }
    }
    drawLevel(f, level, colors);
  });

  ctx.setLineDash([]);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawLabels(f, tiles, colors, frontBoxes(f, front));
}

/** Ebene für Ebene über alle Kacheln, sonst läge am Rand der Wald der einen über dem Weg der anderen. */
function drawLevel(f: Frame, tiles: readonly PlacedTile[], colors: MapPalette): void {
  const { ctx, cam } = f;
  for (const fill of FILLS) {
    if (cam.zoom < fill.from) continue;
    ctx.fillStyle = colors[fill.key as 'built' | 'green' | 'forest' | 'water' | 'building'];
    for (const t of tiles) {
      const path = pathOf(t.tile, fill.key, true);
      if (!path) continue;
      enter(f, t);
      ctx.fill(path);
    }
  }

  ctx.lineJoin = 'round';
  const lines = LINES.filter((line) => cam.zoom >= line.from);
  const stroke = (
    key: ShapeKey,
    color: string,
    width: number,
    dash?: readonly [number, number],
  ) => {
    ctx.strokeStyle = color;
    for (const t of tiles) {
      const path = pathOf(t.tile, key, false);
      if (!path) continue;
      const unit = enter(f, t);
      ctx.lineWidth = width / unit;
      ctx.lineCap = dash ? 'butt' : 'round';
      ctx.setLineDash(dash ? dash.map((d) => (d * Math.max(width, 1.4)) / unit) : []);
      ctx.stroke(path);
    }
  };
  if (colors.casing) {
    for (const line of lines) {
      if (line.cased) stroke(line.key, colors.casing, lineWidth(line.width, cam.zoom) + 1.6);
    }
  }
  for (const line of lines) {
    stroke(line.key, colors.line[line.key], lineWidth(line.width, cam.zoom), line.dash);
  }
}

interface Box {
  x: number;
  y: number;
  /** Halbe Breite und Höhe des umschließenden Rechtecks */
  w: number;
  h: number;
}

/** Alle so viele Pixel liegt ein Kästchen auf der Route, so dicht schlüpft kein Name hindurch. */
const LINE_STEP = 12;

/** Die Route und der eigene Standort als Kästchen, nur der sichtbare Teil. */
function frontBoxes(f: Frame, { line, dot }: Foreground): Box[] {
  const { view } = f;
  const at = (x: number, y: number): [number, number] =>
    project(f, { z: 0, x: 0, y: 0 }, x * EXTENT, y * EXTENT);
  const boxes: Box[] = [];
  if (dot) {
    const [x, y] = at(dot.x, dot.y);
    boxes.push({ x, y, w: 16, h: 18 });
  }
  if (!line || line.length < 2) return boxes;
  let [ax, ay] = at(line[0], line[1]);
  for (let i = 2; i < line.length; i += 2) {
    const [bx, by] = at(line[i], line[i + 1]);
    const away =
      Math.max(ax, bx) < 0 ||
      Math.max(ay, by) < 0 ||
      Math.min(ax, bx) > view.w ||
      Math.min(ay, by) > view.h;
    const length = Math.hypot(bx - ax, by - ay);
    // Dicht beieinander liegende Punkte überspringen: der nächste zählt ab der letzten Stelle.
    if (!away && length < LINE_STEP && i + 2 < line.length) continue;
    // Ein langes Stück kann weit aus dem Bild führen, geprüft wird nur, was zu sehen ist.
    const steps = away ? 0 : Math.ceil(length / LINE_STEP);
    for (let s = 0; s <= steps && steps; s++) {
      const x = ax + ((bx - ax) * s) / steps;
      const y = ay + ((by - ay) * s) / steps;
      if (x > -9 && y > -9 && x < view.w + 9 && y < view.h + 9) boxes.push({ x, y, w: 6, h: 6 });
    }
    [ax, ay] = [bx, by];
  }
  return boxes;
}

const widths = new Map<string, number>();

function widthOf(ctx: CanvasRenderingContext2D, text: string): number {
  const key = `${ctx.font}|${text}`;
  let width = widths.get(key);
  if (width === undefined) {
    if (widths.size > 2000) widths.clear();
    widths.set(key, (width = ctx.measureText(text).width));
  }
  return width;
}

/** Namen stehen immer aufrecht zum Bildschirm, auch wenn die Karte in Fahrtrichtung dreht. */
function drawLabels(
  f: Frame,
  tiles: readonly PlacedTile[],
  colors: MapPalette,
  front: readonly Box[],
): void {
  const { ctx, cam, view } = f;
  const taken: Box[] = [];
  const shown = new Map<string, [number, number][]>();
  let count = 0;

  const clear = (box: Box, of: readonly Box[]): boolean =>
    of.every((b) => Math.abs(b.x - box.x) > b.w + box.w || Math.abs(b.y - box.y) > b.h + box.h);
  /** Die erste freie Stelle aus mehreren, sie ist danach vergeben. */
  const claim = (
    x: number,
    y: number,
    half: { w: number; h: number },
    shifts: readonly (readonly [number, number])[],
  ): Box | null => {
    for (const [dx, dy] of shifts) {
      const box = { x: x + dx, y: y + dy, ...half };
      if (!clear(box, taken) || !clear(box, front)) continue;
      taken.push(box);
      return box;
    }
    return null;
  };
  const inside = (x: number, y: number): boolean => x > 0 && y > 0 && x < view.w && y < view.h;
  const write = (text: string, x: number, y: number, angle: number, color: string): void => {
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.strokeStyle = colors.halo;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
    count += 1;
  };

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const places: (PlaceLabel & { at: TileId })[] = tiles
    .flatMap((t) => t.tile.places.map((p) => ({ ...p, at: t })))
    .filter((p) => cam.zoom < (p.town ? 15.5 : 17) && cam.zoom >= placeFrom(p.rank))
    .sort((a, b) => a.rank - b.rank);
  for (const p of places) {
    const [x, y] = project(f, p.at, p.x, p.y);
    if (!inside(x, y) || count >= MAX_LABELS || shown.has(p.text)) continue;
    const size = p.town ? PLACE_FONT.town - p.rank : PLACE_FONT.part;
    ctx.font = `700 ${size}px ${FAMILY}`;
    const text = p.town ? p.text.toUpperCase() : p.text;
    const half = { w: widthOf(ctx, text) / 2 + CLEARANCE, h: size / 2 + CLEARANCE };
    const aside = half.w + CLEARANCE;
    const above = half.h + CLEARANCE;
    const spot = claim(x, y, half, [
      [0, 0],
      [aside, 0],
      [-aside, 0],
      [0, -above],
      [0, above],
      [aside + DIAGONAL, 0],
      [-aside - DIAGONAL, 0],
    ]);
    if (!spot) continue;
    write(text, spot.x, spot.y, 0, p.town ? colors.place : colors.text);
    shown.set(p.text, [[x, y]]);
  }

  const roadNames = cam.zoom >= ROAD_NAMES_FROM;
  ctx.font = `600 ${ROAD_FONT}px ${FAMILY}`;
  const roads: (RoadLabel & { at: TileId })[] = tiles
    .flatMap((t) => t.tile.roads.map((r) => ({ ...r, at: t })))
    .filter((r) => r.rank < roadRankLimit(cam.zoom))
    .sort((a, b) => a.rank - b.rank);
  for (const r of roadNames ? roads : []) {
    if (count >= MAX_LABELS) break;
    const [x, y] = project(f, r.at, r.x, r.y);
    if (!inside(x, y)) continue;
    const width = widthOf(ctx, r.text);
    const unit = (TILE * 2 ** (cam.zoom - r.at.z)) / EXTENT;
    if (width > r.room * unit) continue;
    const twins = shown.get(r.text) ?? [];
    if (twins.some(([tx, ty]) => Math.hypot(tx - x, ty - y) < REPEAT_PX)) continue;
    const angle = upright(r.angle - (cam.bearing * Math.PI) / 180);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const half = {
      w: (width * Math.abs(cos) + ROAD_FONT * Math.abs(sin)) / 2 + CLEARANCE / 2,
      h: (width * Math.abs(sin) + ROAD_FONT * Math.abs(cos)) / 2 + CLEARANCE / 2,
    };
    // Auf der Straße, und wo die Route liegt, daneben.
    const spot = claim(x, y, half, [
      [0, 0],
      [sin * BESIDE, -cos * BESIDE],
      [-sin * BESIDE, cos * BESIDE],
    ]);
    if (!spot) continue;
    write(r.text, spot.x, spot.y, angle, colors.text);
    shown.set(r.text, [...twins, [x, y]]);
  }

  if (cam.zoom < TAPS_FROM) return;
  // Brunnen zuletzt und mit Abstand: in Zürich stehen zwölfhundert, man braucht den nächsten.
  const spots: [number, number][] = [];
  for (const t of tiles) {
    const { taps } = t.tile;
    for (let i = 0; i < taps.length; i += 2) {
      const [x, y] = project(f, t, taps[i], taps[i + 1]);
      if (!inside(x, y) || spots.some(([a, b]) => Math.hypot(a - x, b - y) < TAP_EVERY_PX))
        continue;
      // Der Route weicht ein Brunnen nicht aus: gerade der am Weg ist der richtige.
      if (!clear({ x, y, w: 11, h: 11 }, taken)) continue;
      drawTap(ctx, x, y, colors);
      spots.push([x, y]);
    }
  }
}

/** Kleine Orte erst, wenn die großen Platz lassen. */
const placeFrom = (rank: number): number => [0, 9, 11, 12.5, 13, 14, 15][rank] ?? 15;
const roadRankLimit = (zoom: number): number => (zoom >= 16.5 ? 99 : zoom >= 15.5 ? 7 : 4);

/** Dreht eine Schrift so, dass sie nie auf dem Kopf steht. */
export function upright(angle: number): number {
  let a = angle % Math.PI;
  if (a > Math.PI / 2) a -= Math.PI;
  if (a < -Math.PI / 2) a += Math.PI;
  return a;
}

/** Trinkbrunnen: ein Tropfen auf einem Schild, groß genug, um ihn im Vorbeifahren zu sehen. */
function drawTap(ctx: CanvasRenderingContext2D, x: number, y: number, colors: MapPalette): void {
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fillStyle = colors.halo;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = colors.tap;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y - 5.5);
  ctx.bezierCurveTo(x + 2, y - 2.5, x + 3.6, y - 0.6, x + 3.6, y + 1.5);
  ctx.arc(x, y + 1.5, 3.6, 0, Math.PI);
  ctx.bezierCurveTo(x - 3.6, y - 0.6, x - 2, y - 2.5, x, y - 5.5);
  ctx.fillStyle = colors.tapInk;
  ctx.fill();
}
