import { describe, expect, it } from 'vitest';
import {
  compareAreas,
  extractMask,
  groupByPosition,
  maskBounds,
  metresPerPixel,
  MIN_NOISE,
  noisePerShot,
  parseNumber,
  Pixels,
  Shot,
  wattsForChange,
} from './frontal-area';

const shot = (position: string, areaM2: number): Shot => ({
  id: `${position}${areaM2}`,
  position,
  areaM2,
  outline: '',
  takenAt: 0,
});

/** 20 × 30 Bildpunkte mit einem Rechteck (x 5–14, y 10–29) auf `background`. */
function picture(background: (i: number) => number[]): Pixels {
  const data = new Uint8ClampedArray(20 * 30 * 4);
  for (let i = 0; i < 600; i++) {
    const x = i % 20;
    const inside = x >= 5 && x < 15 && Math.floor(i / 20) >= 10;
    data.set(inside ? [40, 60, 80, 255] : background(i), i * 4);
  }
  return { data, width: 20, height: 30 };
}
const sum = (mask: Uint8Array) => mask.reduce((a, b) => a + b, 0);

describe('Stirnfläche', () => {
  it('nimmt die Transparenz eines freigestellten Bildes als Maske', () => {
    const { mask, source } = extractMask(picture(() => [0, 0, 0, 0]));
    expect(source).toBe('alpha');
    expect(sum(mask)).toBe(200);
  });

  it('entfernt einen einfarbigen Hintergrund, nicht aber gleiche Farbe im Inneren', () => {
    const image = picture(() => [255, 255, 255, 255]);
    image.data.set([255, 255, 255, 255], (20 * 20 + 10) * 4);
    const { mask, source } = extractMask(image);
    expect(source).toBe('background');
    expect(sum(mask)).toBe(200);
  });

  it('lässt die Maske bei einem normalen Foto leer', () => {
    const { mask, source } = extractMask(picture((i) => [(i * 37) % 256, (i * 91) % 256, 9, 255]));
    expect(source).toBe('none');
    expect(sum(mask)).toBe(0);
  });

  it('findet den Ausschnitt um die Maske', () => {
    const { mask } = extractMask(picture(() => [0, 0, 0, 0]));
    expect(maskBounds(mask, 20, 30)).toEqual({ x: 4, y: 9, width: 12, height: 21 });
    expect(maskBounds(new Uint8Array(600), 20, 30)).toBeNull();
  });

  it('leitet den Maßstab aus dem Vorderrad ab', () => {
    expect(metresPerPixel([10, 100], [10, 436], 672)).toBeCloseTo(0.002, 6);
  });

  it('nennt einen Unterschied erst deutlich, wenn er größer ist als die Streuung', () => {
    const one = groupByPosition([shot('A', 0.4), shot('B', 0.385)]);
    expect(compareAreas(one[0], one[1], noisePerShot(one)).clear).toBe(false);
    const many = groupByPosition([
      ...[0.4, 0.402, 0.398, 0.4].map((a) => shot('A', a)),
      ...[0.385, 0.386, 0.384, 0.385].map((a) => shot('B', a)),
    ]);
    expect(noisePerShot(many)).toBe(MIN_NOISE);
    const result = compareAreas(many[0], many[1], noisePerShot(many));
    expect(result.change).toBeCloseTo(-0.0375, 6);
    expect(result.clear).toBe(true);
  });

  it('rechnet mit der eigenen Streuung, wenn die Fotos stärker streuen als angenommen', () => {
    const groups = groupByPosition([shot('A', 0.36), shot('A', 0.44)]);
    expect(noisePerShot(groups)).toBeCloseTo(0.1414, 3);
  });

  it('schätzt die Watt am Pedal', () => {
    // ½ · 1,225 · (40/3,6)³ · 0,30 · 10 % / 0,975
    expect(wattsForChange(-0.1, 40, 0.3)).toBeCloseTo(-25.85, 1);
  });

  it('liest deutsche Zahlen und weist Unsinn ab', () => {
    expect(parseNumber('0,28', 0.15, 0.7)).toBe(0.28);
    expect(parseNumber('', 0, 1)).toBeNull();
    expect(parseNumber('9', 0, 1)).toBeNull();
  });
});
