/**
 * Stirnfläche aus Fotos von vorn: reine Rechnung, ohne Canvas und ohne Angular.
 *
 * Gemessen wird die Fläche der Silhouette, der Maßstab ist das Vorderrad. Der absolute Wert hängt
 * am Kameraabstand (das Rad steht näher an der Kamera als der Oberkörper), im Vergleich zweier
 * Positionen aus demselben Aufbau kürzt sich das heraus. Deshalb ist nur der Vergleich die Aussage.
 * Ob eine kleinere Fläche auch schneller ist, zeigt erst der Positionstest im Radcomputer.
 */

export interface Shot {
  id: string;
  position: string;
  areaM2: number;
  /** Silhouette im gemeinsamen Raster (`GRID`) als PNG-Data-URL. Das Foto selbst wird nie gespeichert. */
  outline: string;
  /** Epoch-ms. */
  takenAt: number;
}

/** Gemeinsames Raster aller Silhouetten: 5 mm je Pixel, das Vorderrad steht bei `groundX/groundY` auf. */
export const GRID = { width: 240, height: 360, groundX: 120, groundY: 350, cellM: 0.005 } as const;

/** Außendurchmesser 28 Zoll mit 25-mm-Reifen. */
export const DEFAULT_WHEEL_MM = 672;
export const PLAUSIBLE_AREA_M2 = { min: 0.15, max: 1.2 } as const;
/** Angenommene Streuung je Foto (Freistellen, Maßstab, Haltung), solange die eigenen nicht mehr streuen. */
export const MIN_NOISE = 0.02;
export const DEFAULT_CDA = 0.3;

/** Normdichte bei 15 °C und Antriebswirkungsgrad wie in der Aero-Auswertung (`api/aero.py`). */
const AIR_DENSITY = 1.225;
const DRIVETRAIN = 0.975;

export interface PositionGroup {
  name: string;
  shots: Shot[];
  areaM2: number;
}

export function groupByPosition(shots: readonly Shot[]): PositionGroup[] {
  const groups = new Map<string, Shot[]>();
  for (const shot of shots) {
    const list = groups.get(shot.position);
    if (list) list.push(shot);
    else groups.set(shot.position, [shot]);
  }
  return [...groups].map(([name, list]) => ({
    name,
    shots: list,
    areaM2: list.reduce((sum, s) => sum + s.areaM2, 0) / list.length,
  }));
}

/** Relative Streuung eines einzelnen Fotos, gepoolt über alle Positionen. */
export function noisePerShot(groups: readonly PositionGroup[]): number {
  let squares = 0;
  let freedom = 0;
  for (const g of groups) {
    freedom += g.shots.length - 1;
    for (const s of g.shots) squares += (s.areaM2 / g.areaM2 - 1) ** 2;
  }
  return Math.max(MIN_NOISE, freedom > 0 ? Math.sqrt(squares / freedom) : 0);
}

export interface AreaComparison {
  /** Anteil, negativ = kleinere Stirnfläche als die bisherige Position. */
  change: number;
  /** Zwei Standardfehler; darunter kann der Unterschied vom Foto kommen. */
  range: number;
  clear: boolean;
}

export function compareAreas(
  base: PositionGroup,
  other: PositionGroup,
  noise: number,
): AreaComparison {
  const change = other.areaM2 / base.areaM2 - 1;
  const range = 2 * noise * Math.sqrt(1 / base.shots.length + 1 / other.shots.length);
  return { change, range, clear: Math.abs(change) > range };
}

/** Watt am Pedal für eine relative Flächenänderung, bei gleichem Widerstandsbeiwert und ohne Wind. */
export function wattsForChange(change: number, speedKmh: number, cda: number): number {
  return (0.5 * AIR_DENSITY * (speedKmh / 3.6) ** 3 * cda * change) / DRIVETRAIN;
}

/** Deutsche Eingabe („0,28“) als Zahl in den Grenzen, sonst `null`. */
export function parseNumber(text: string, min: number, max: number): number | null {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : null;
}

// ── Bildpunkte ───────────────────────────────────────────────────────────────

/** RGBA-Bild wie `ImageData`, damit sich alles ohne Canvas prüfen lässt. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export type MaskSource = 'alpha' | 'background' | 'none';

/** Anteil durchsichtiger Bildpunkte, ab dem das Bild als freigestellt gilt. */
const MIN_CLEAR_SHARE = 0.02;
const BACKGROUND_TOLERANCE = 6;
const MIN_PLAIN_EDGE_SHARE = 0.8;

/**
 * Maske (1 = Fahrer und Rad) aus einem Bild. Ein freigestelltes Bild bringt sie als Transparenz
 * mit. Ging die beim Sichern verloren, ist der Hintergrund einfarbig und wird vom Rand her
 * entfernt. Bei einem normalen Foto bleibt die Maske leer, dann umfährt man sich von Hand.
 */
export function extractMask(image: Pixels): { mask: Uint8Array; source: MaskSource } {
  const { data, width, height } = image;
  const size = width * height;
  const mask = new Uint8Array(size);
  let clear = 0;
  for (let i = 0; i < size; i++) {
    if (data[i * 4 + 3] > 127) mask[i] = 1;
    else clear++;
  }
  if (clear > size * MIN_CLEAR_SHARE) return { mask, source: 'alpha' };

  const outside = floodBackground(image);
  if (!outside) return { mask: new Uint8Array(size), source: 'none' };
  for (let i = 0; i < size; i++) mask[i] = outside[i] ? 0 : 1;
  return { mask, source: 'background' };
}

function floodBackground({ data, width, height }: Pixels): Uint8Array | null {
  const isBackground = (i: number): boolean =>
    Math.abs(data[i * 4] - data[0]) <= BACKGROUND_TOLERANCE &&
    Math.abs(data[i * 4 + 1] - data[1]) <= BACKGROUND_TOLERANCE &&
    Math.abs(data[i * 4 + 2] - data[2]) <= BACKGROUND_TOLERANCE;

  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) edge.push(y * width, y * width + width - 1);
  const stack = edge.filter(isBackground);
  if (stack.length < edge.length * MIN_PLAIN_EDGE_SHARE) return null;

  const outside = new Uint8Array(width * height);
  for (const i of stack) outside[i] = 1;
  const visit = (i: number): void => {
    if (!outside[i] && isBackground(i)) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < width * (height - 1)) visit(i + width);
  }
  return outside;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ausschnitt um die Maske mit etwas Rand; `null`, wenn sie leer ist. */
export function maskBounds(mask: Uint8Array, width: number, height: number): Box | null {
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const x = i % width;
    const y = (i - x) / width;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  if (x1 < 0) return null;
  const margin = Math.round(Math.max(width, height) * 0.02);
  x0 = Math.max(0, x0 - margin);
  y0 = Math.max(0, y0 - margin);
  return {
    x: x0,
    y: y0,
    width: Math.min(width, x1 + 1 + margin) - x0,
    height: Math.min(height, y1 + 1 + margin) - y0,
  };
}

export function countOpaque(data: Uint8ClampedArray): number {
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 127) n++;
  return n;
}

export type Point = readonly [number, number];

/** Meter je Bildpunkt aus zwei Punkten an Ober- und Unterkante des Vorderrads. */
export function metresPerPixel(a: Point, b: Point, wheelMm: number): number {
  return wheelMm / 1000 / Math.hypot(a[0] - b[0], a[1] - b[1]);
}
