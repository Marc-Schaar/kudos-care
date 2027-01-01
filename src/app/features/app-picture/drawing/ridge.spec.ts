import { describe, expect, it } from 'vitest';

import { ProfilePoint } from '../models/ride-picture';
import { ridgeLine } from './ridge';

const profile = (height: (at: number) => number, n = 100): ProfilePoint[] =>
  Array.from({ length: n }, (_, i) => [i / (n - 1), height(i / (n - 1))]);

describe('Kammlinie', () => {
  it('reicht bei Bergen vom Tal bis zum höchsten Punkt', () => {
    const line = ridgeLine(
      profile((at) => 400 + 1200 * Math.sin(at * Math.PI)),
      500,
    )!;
    expect(line.heights).toHaveLength(500);
    expect(Math.min(...line.heights)).toBe(0);
    expect(Math.max(...line.heights)).toBe(1);
    expect(line.top).toBeGreaterThan(230);
    expect(line.top).toBeLessThan(270);
  });

  it('macht aus einer flachen Fahrt kein Gebirge', () => {
    const line = ridgeLine(
      profile((at) => 60 + 26 * at),
      500,
    )!;
    expect(Math.max(...line.heights)).toBeCloseTo(0.1, 1);
  });

  it('gibt es ohne brauchbares Profil nicht', () => {
    expect(ridgeLine(null, 500)).toBeNull();
    expect(
      ridgeLine(
        profile(() => 1, 5),
        500,
      ),
    ).toBeNull();
  });
});
