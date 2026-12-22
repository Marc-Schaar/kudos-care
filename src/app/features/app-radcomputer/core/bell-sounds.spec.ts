import { BELL_SAMPLES, BELL_SHAPES, BellShape, shapeFor } from './bell-sounds';

describe('Klingeltöne', () => {
  it('has the same keys as the backend choices', () => {
    // app_radcomputer/models.py: RadcomputerSettings.BellSound
    expect([...new Set([...Object.keys(BELL_SHAPES), ...BELL_SAMPLES])].sort()).toEqual(
      [
        ...['brass', 'classic', 'ding_dong', 'rattle', 'single', 'triple'],
        ...['cowbell', 'duck', 'horn', 'ice_cream', 'laser', 'steam', 'tram', 'truck'],
      ].sort(),
    );
  });

  it('falls back to the classic bell where a recording has no generated twin', () => {
    expect(shapeFor('ice_cream')).toBe(BELL_SHAPES.classic);
    expect(shapeFor('ding_dong')).toBe(BELL_SHAPES.ding_dong);
  });

  it('every sound is short, audible on a phone speaker and not clipping', () => {
    for (const [name, shape] of Object.entries<BellShape>(BELL_SHAPES)) {
      expect(shape.strikes.length, name).toBeGreaterThan(0);
      const lastStrike = Math.max(...shape.strikes.map((s) => s.at));
      expect(lastStrike, name).toBeLessThan(0.6);
      for (const strike of shape.strikes) {
        expect(strike.hz, name).toBeGreaterThanOrEqual(1000);
        expect(strike.hz, name).toBeLessThanOrEqual(4000);
        for (const p of shape.partials) {
          expect(p.gain * (strike.gain ?? 1), name).toBeLessThanOrEqual(0.6);
        }
      }
    }
  });
});
