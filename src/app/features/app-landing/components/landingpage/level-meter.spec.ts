import { describe, expect, it } from 'vitest';
import { Meter, METER_LAMPS, runMeter } from './level-meter';

const FRAME = 16;

/** Lässt die Anzeige `ms` lang laufen und sagt, ob sie danach noch in Bewegung ist. */
function run(meter: Meter, target: number, ms: number): boolean {
  let moving = true;
  for (let t = 0; t < ms; t += FRAME) moving = runMeter(meter, target, FRAME);
  return moving;
}

describe('runMeter', () => {
  it('folgt dem Regler sofort, aber ohne zu springen', () => {
    const meter = { level: 0, peak: 0, hold: 0 };
    run(meter, METER_LAMPS, 50);
    expect(meter.level).toBeLessThan(METER_LAMPS * 0.6);
    expect(run(meter, METER_LAMPS, 600)).toBe(false);
    expect(meter.level).toBe(METER_LAMPS);
  });

  it('hält die Spitze, während der Pegel fällt, und lässt sie dann nach', () => {
    const meter = { level: 0, peak: 0, hold: 0 };
    run(meter, METER_LAMPS, 700);
    run(meter, 4, 250);
    expect(meter.level).toBeLessThan(METER_LAMPS * 0.6);
    expect(meter.peak).toBe(METER_LAMPS);
    expect(run(meter, 4, 1400)).toBe(false);
    expect(meter.peak).toBe(4);
  });

  it('steht ohne Bewegung sofort, auch beim Zurückdrehen', () => {
    const meter = { level: 0, peak: 0, hold: 0 };
    expect(runMeter(meter, METER_LAMPS, Infinity)).toBe(false);
    expect(runMeter(meter, 3, Infinity)).toBe(false);
    expect(meter).toMatchObject({ level: 3, peak: 3 });
  });
});
