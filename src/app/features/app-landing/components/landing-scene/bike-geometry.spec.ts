import { describe, expect, it } from 'vitest';
import {
  BB,
  CHAIN_PATH,
  CHAIN_PITCH,
  COG_R,
  FRONT,
  GROUND_Y,
  REAR,
  RIM_INNER_R,
  RING_R,
  WHEEL_R,
  bikeTop,
  spokes,
} from './bike-geometry';

/** Endpunkte aller Abschnitte des Kettenpfads, in Laufrichtung. */
function chainPoints(): { x: number; y: number }[] {
  return CHAIN_PATH.split(/(?=[MLA])/).map((part) => {
    const numbers = part.replace('Z', '').slice(1).trim().split(/\s+/).map(Number);
    const [x, y] = numbers.slice(-2);
    return { x, y };
  });
}

describe('bike-geometry', () => {
  it('stellt beide Räder auf die Fahrbahn', () => {
    expect(REAR.y + WHEEL_R).toBe(GROUND_Y);
    expect(FRONT.y + WHEEL_R).toBe(GROUND_Y);
  });

  it('legt die Kette auf Kettenblatt und Ritzel und schließt sie', () => {
    const points = chainPoints();
    const on = (cx: number, cy: number, r: number): number =>
      points.filter((p) => Math.abs(Math.hypot(p.x - cx, p.y - cy) - r) < 0.2).length;

    expect(on(BB.x, BB.y, RING_R)).toBeGreaterThanOrEqual(2);
    expect(on(REAR.x, REAR.y, COG_R)).toBeGreaterThanOrEqual(2);
    const [first, last] = [points[0], points[points.length - 1]];
    expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeLessThan(0.3);
  });

  it('teilt die Kette so, dass ein Glied zu einem der 50 Zähne passt', () => {
    expect(CHAIN_PITCH).toBeCloseTo((2 * Math.PI * RING_R) / 50, 0);
  });

  it('spannt 24 Speichen von der Nabe bis zur Felge', () => {
    const lines = spokes(FRONT.x, FRONT.y);
    expect(lines).toHaveLength(24);
    for (const line of lines) {
      const rim = Math.hypot(line.x2 - FRONT.x, line.y2 - FRONT.y);
      expect(Math.abs(rim - RIM_INNER_R)).toBeLessThan(0.2);
    }
  });

  it('weiß, wo ein Regentropfen das Rad trifft', () => {
    expect(bikeTop(600)).toBeLessThan(20); // Sattel, nicht das Hinterrad darunter
    expect(bikeTop(900)).toBeCloseTo(203, 0); // Oberrohr
    expect(bikeTop(FRONT.x + WHEEL_R * 0.6)).toBeCloseTo(FRONT.y - WHEEL_R * 0.8, 0); // Reifen
    expect(bikeTop(1290)).toBe(57); // Radcomputer
    expect(bikeTop(20)).toBe(Infinity);
  });
});
