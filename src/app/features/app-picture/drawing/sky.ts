import { seeded } from './random';

export type Rgb = readonly [number, number, number];

/** Der Himmel bei einer bestimmten Sonnenhöhe: oben, Mitte, knapp über dem Horizont, Schein der Sonne. */
interface SkyTone {
  sun: number;
  top: Rgb;
  middle: Rgb;
  low: Rgb;
  glow: Rgb;
  /** Wie kräftig der Schein ist, 0 bis 1. */
  strength: number;
}

/** Von der Nacht zum Mittag. Auch mittags bleibt es oben dunkel genug für weiße Schrift. */
const TONES: readonly SkyTone[] = [
  {
    sun: -14,
    top: [7, 9, 14],
    middle: [14, 19, 30],
    low: [34, 44, 62],
    glow: [70, 88, 118],
    strength: 0.35,
  },
  {
    sun: -6,
    top: [13, 17, 28],
    middle: [34, 44, 66],
    low: [104, 104, 122],
    glow: [214, 142, 104],
    strength: 0.6,
  },
  {
    sun: 1,
    top: [24, 32, 48],
    middle: [72, 84, 108],
    low: [196, 156, 134],
    glow: [255, 184, 120],
    strength: 0.85,
  },
  {
    sun: 12,
    top: [36, 50, 72],
    middle: [86, 108, 134],
    low: [188, 190, 186],
    glow: [255, 226, 186],
    strength: 0.6,
  },
  {
    sun: 35,
    top: [34, 56, 84],
    middle: [84, 116, 148],
    low: [176, 196, 208],
    glow: [236, 242, 244],
    strength: 0.4,
  },
];

export interface Sky {
  top: Rgb;
  middle: Rgb;
  low: Rgb;
  glow: Rgb;
  strength: number;
  /** Sterne sieht man erst, wenn es dunkel ist, und nicht durch Regenwolken. */
  stars: number;
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

export const rgba = ([r, g, b]: Rgb, alpha = 1): string => `rgb(${r} ${g} ${b} / ${alpha})`;

/** Ohne Uhrzeit steht das Bild in der Dämmerung, wie die Landing-Page. */
const DUSK = -3;
const CLOUD: Rgb = [58, 64, 74];

export function skyAt(sun: number | null, wet: boolean): Sky {
  const at = Math.min(TONES[TONES.length - 1].sun, Math.max(TONES[0].sun, sun ?? DUSK));
  const upper = Math.max(
    1,
    TONES.findIndex((tone) => tone.sun >= at),
  );
  const a = TONES[upper - 1];
  const b = TONES[upper];
  const t = (at - a.sun) / (b.sun - a.sun);
  const tone = {
    top: mix(a.top, b.top, t),
    middle: mix(a.middle, b.middle, t),
    low: mix(a.low, b.low, t),
    glow: mix(a.glow, b.glow, t),
    strength: a.strength + (b.strength - a.strength) * t,
  };
  if (!wet) return { ...tone, stars: Math.min(1, Math.max(0, (-5 - at) / 6)) };
  return {
    top: mix(tone.top, [20, 23, 29], 0.55),
    middle: mix(tone.middle, CLOUD, 0.6),
    low: mix(tone.low, [112, 120, 130], 0.7),
    glow: mix(tone.glow, [150, 158, 168], 0.75),
    strength: tone.strength * 0.5,
    stars: 0,
  };
}

/** Himmel von oben bis `horizon`, die Sonne steht bei `sunX` knapp unter dem Horizont. */
export function drawSky(
  ctx: CanvasRenderingContext2D,
  sky: Sky,
  width: number,
  horizon: number,
  sunX: number,
): void {
  const air = ctx.createLinearGradient(0, 0, 0, horizon);
  air.addColorStop(0, rgba(sky.top));
  air.addColorStop(0.55, rgba(sky.middle));
  air.addColorStop(1, rgba(sky.low));
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, width, horizon);

  const reach = width * 0.95;
  ctx.save();
  // Flach gedrückt: der Schein liegt breit auf dem Horizont.
  ctx.translate(sunX, horizon * 0.86);
  ctx.scale(1, 0.55);
  const shine = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
  shine.addColorStop(0, rgba(sky.glow, sky.strength));
  shine.addColorStop(0.35, rgba(sky.glow, sky.strength * 0.42));
  shine.addColorStop(1, rgba(sky.glow, 0));
  ctx.fillStyle = shine;
  ctx.fillRect(-sunX - 10, -horizon * 2, width + 20, horizon * 3);
  ctx.restore();

  if (sky.stars > 0) drawStars(ctx, sky.stars, width, horizon * 0.7);
}

function drawStars(ctx: CanvasRenderingContext2D, amount: number, width: number, height: number) {
  const random = seeded(7);
  for (let i = 0; i < 170; i++) {
    const x = random() * width;
    const y = random() ** 1.4 * height;
    const size = 0.7 + random() ** 4 * 1.7;
    const fade = 1 - y / height;
    ctx.fillStyle = `rgb(226 232 244 / ${(0.2 + random() * 0.6) * amount * fade})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Ein Hauch Korn. Ohne ihn zeigt ein weicher Verlauf nach dem Komprimieren Streifen. */
export function drawGrain(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const paint = tile.getContext('2d');
  if (!paint) return;
  const noise = paint.createImageData(size, size);
  const random = seeded(3);
  for (let i = 0; i < noise.data.length; i += 4) {
    const shade = random() < 0.5 ? 0 : 255;
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = shade;
    noise.data[i + 3] = Math.floor(random() * 9);
  }
  paint.putImageData(noise, 0, 0);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
}
