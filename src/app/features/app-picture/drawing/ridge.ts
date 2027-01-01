import { ProfilePoint } from '../models/ride-picture';

/** So viel Höhenunterschied füllt mindestens das Feld. Darunter bleiben flache Fahrten flach. */
const FULL_RANGE_M = 260;
/** So weit wird geglättet, als Anteil der Strecke: die GPS-Höhe zittert, ein Berg tut das nicht. */
const SMOOTH = 0.006;

export interface RidgeLine {
  heights: number[];
  /** Spalte mit dem höchsten Punkt. */
  top: number;
}

/**
 * Die Kammlinie: für jede Bildspalte die Höhe zwischen 0 (Tal) und 1 (höchster Punkt).
 * `null` ohne brauchbares Profil.
 */
export function ridgeLine(
  profile: readonly ProfilePoint[] | null,
  columns: number,
): RidgeLine | null {
  if (!profile || profile.length < 8) return null;
  const metres = resample(profile, columns);
  const smooth = blur(metres, Math.max(1, Math.round(columns * SMOOTH)));
  const low = Math.min(...smooth);
  const high = Math.max(...smooth);
  const range = Math.max(high - low, FULL_RANGE_M);
  const heights = smooth.map((m) => (m - low) / range);
  return { heights, top: smooth.indexOf(high) };
}

function resample(profile: readonly ProfilePoint[], columns: number): number[] {
  const values: number[] = [];
  let i = 0;
  for (let x = 0; x < columns; x++) {
    const at = x / (columns - 1);
    while (i < profile.length - 2 && profile[i + 1][0] < at) i++;
    const [fromAt, from] = profile[i];
    const [toAt, to] = profile[i + 1];
    const t = toAt > fromAt ? Math.min(1, Math.max(0, (at - fromAt) / (toAt - fromAt))) : 0;
    values.push(from + (to - from) * t);
  }
  return values;
}

/** Gleitendes Mittel, zweimal: einmal allein lässt Kanten stehen. */
export function blur(values: readonly number[], radius: number): number[] {
  const once = (list: readonly number[]): number[] => {
    const sums = [0];
    for (const v of list) sums.push(sums[sums.length - 1] + v);
    return list.map((_, i) => {
      const from = Math.max(0, i - radius);
      const to = Math.min(list.length, i + radius + 1);
      return (sums[to] - sums[from]) / (to - from);
    });
  };
  return once(once(values));
}
