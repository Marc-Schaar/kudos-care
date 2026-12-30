import { LAND_W } from './landscape-lines';

/**
 * Federstriche unter den Umrissen der Landschaft: Hügel locker schraffiert, der ferne Wald
 * senkrecht, die nahen Bäume aus Laubballen. Alles aus dem Umriss gerechnet, damit es auf ihm sitzt, und mit festem Zufall,
 * damit beide Hälften gleich aussehen.
 */

type Pair = [number, number];

/** Fester Zufall zwischen 0 und 1. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Höhe des Umrisses an jeder Bildspalte, aus einem `M` und relativen `l`-Schritten. */
function heights(line: string): number[] {
  const steps = (line.match(/-?\d+/g) ?? []).map(Number);
  const out: number[] = [];
  let x = steps[0];
  let y = steps[1];
  for (let i = 2; i < steps.length; i += 2) {
    const [dx, dy] = [steps[i], steps[i + 1]];
    for (let k = 0; k < dx; k++) out[x + k] = y + (dy * k) / dx;
    x += dx;
    y += dy;
  }
  out[LAND_W] = y;
  return out;
}

const stroke = (x: number, y: number, dx: number, dy: number): string =>
  `M${Math.round(x)} ${Math.round(y)}l${Math.round(dx)} ${Math.round(dy)}`;

/** Ferne Hügel: lockere Bündel schräger Striche, dazwischen bleibt das Papier leer. */
export function hillInk(line: string): string {
  const top = heights(line);
  const next = dice(11);
  let d = '';
  for (let x = 40; x < LAND_W - 60; x += 30 + next() * 120) {
    const count = 7 + Math.floor(next() * 16);
    const drop = 7 + next() * 26;
    for (let i = 0; i < count && x < LAND_W - 60; i++, x += 8) {
      // Zur Mitte des Bündels hin länger, so entsteht eine Mulde statt eines Balkens.
      const swell = Math.sin((Math.PI * (i + 0.5)) / count);
      const length = (14 + 34 * swell) * (0.8 + next() * 0.4);
      d += stroke(x, top[Math.round(x)] + drop + next() * 5, length * 0.62, length);
    }
  }
  return d;
}

/** Wald in der Ferne: dichte senkrechte Striche unter den Wipfeln, nach unten auslaufend. */
export function firInk(line: string): string {
  const top = heights(line);
  const next = dice(23);
  let d = '';
  for (let x = 4; x < LAND_W - 6; x += 3.4 + next() * 2.4) {
    const crown = top[Math.round(x)];
    // Jeder dritte Strich reicht tief hinunter, die anderen bleiben unter den Wipfeln.
    const length = next() < 0.34 ? 46 + next() * 60 : 12 + next() * 26;
    d += stroke(x, crown + 3 + next() * 5, 0, length);
  }
  return d;
}

/** Bäume und Büsche: Laubballen aus aneinandergesetzten Bögen, rechts unten etwas Schatten. */
export function leafInk(line: string, height: number): string {
  const top = heights(line);
  const next = dice(37);
  let d = '';
  for (let row = 0; row < 9; row++) {
    for (let x = 30 + next() * 20; x < LAND_W - 40; x += 24 + next() * 22) {
      const y = top[Math.round(x)] + 20 + row * 19 + next() * 9;
      // Nach unten werden die Ballen seltener, das Papier bleibt dort licht.
      if (y > height - 48 || next() < 0.12 + row * 0.09) continue;
      const w = 9 + next() * 9;
      const h = w * (0.55 + next() * 0.3);
      const bumps = 3 + Math.floor(next() * 3);
      const at = (i: number): Pair => {
        const turn = Math.PI * (1.04 + (0.94 * i) / bumps);
        return [Math.round(x + w * Math.cos(turn)), Math.round(y + h * Math.sin(turn))];
      };
      let [px, py] = at(0);
      d += `M${px} ${py}`;
      for (let i = 1; i <= bumps; i++) {
        const [nx, ny] = at(i);
        d += `q${Math.round((nx - px) / 2 + (ny - py) * 0.6)} ${Math.round((ny - py) / 2 - (nx - px) * 0.6)} ${nx - px} ${ny - py}`;
        [px, py] = [nx, ny];
      }
      for (let i = 0; i < 3; i++) d += stroke(px - 1 - i * 4, py + 2 + i * 2, -4, 7 + next() * 5);
    }
  }
  return d;
}

/** Gras am Straßenrand: kurze Halme, die über die Narbe hinausstehen. */
export function grassInk(line: string): string {
  const top = heights(line);
  const next = dice(53);
  let d = '';
  for (let x = 6; x < LAND_W - 8; x += 3.5 + next() * 5) {
    const length = 7 + next() * 13;
    d += stroke(x, top[Math.round(x)] + 4 + next() * 34, (next() - 0.4) * 8, -length);
  }
  return d;
}
