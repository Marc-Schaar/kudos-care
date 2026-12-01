import { BELL_SOUNDS } from './audio-feedback';

describe('BELL_SOUNDS', () => {
  it('has the same keys as the backend choices', () => {
    // app_radcomputer/models.py: RadcomputerSettings.BellSound
    expect(Object.keys(BELL_SOUNDS).sort()).toEqual(
      ['brass', 'classic', 'ding_dong', 'rattle', 'single', 'triple'].sort(),
    );
  });

  it('every sound is short, audible on a phone speaker and not clipping', () => {
    for (const [name, shape] of Object.entries(BELL_SOUNDS)) {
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
