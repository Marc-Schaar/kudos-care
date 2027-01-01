import { describe, expect, it } from 'vitest';

import { sunPosition, sunTimes } from './sun';

/** Bonn */
const LAT = 50.73;
const LON = 7.1;

describe('Sonnenstand', () => {
  it('steht zur Sommersonnenwende mittags am höchsten', () => {
    // 90° minus Breite plus Neigung der Erdachse
    expect(sunPosition(new Date(Date.UTC(2027, 5, 21, 11, 33)), LAT, LON).height).toBeCloseTo(
      90 - LAT + 23.44,
      0,
    );
  });

  it('passt zu Auf- und Untergang', () => {
    const { sunrise, sunset } = sunTimes(new Date(Date.UTC(2027, 2, 20, 12)), LAT, LON)!;
    const up = sunPosition(new Date(sunrise), LAT, LON);
    const down = sunPosition(new Date(sunset), LAT, LON);
    expect(up.height).toBeCloseTo(-0.8, 0);
    expect(up.rising).toBe(true);
    expect(down.height).toBeCloseTo(-0.8, 0);
    expect(down.rising).toBe(false);
  });
});
