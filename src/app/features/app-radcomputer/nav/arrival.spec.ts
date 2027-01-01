import { RideStats } from '../core/models';
import { arrivalAt } from './arrival';

const stats = (distanceM: number, movingMs: number) => ({ distanceM, movingMs }) as RideStats;

describe('arrivalAt', () => {
  it('rechnet mit dem eigenen Schnitt', () => {
    // 6 km in 20 min sind 5 m/s, für 3 km braucht man damit noch 10 min.
    expect(arrivalAt(0, 3000, stats(6000, 20 * 60_000), 12)).toBe(10 * 60_000);
  });

  it('nimmt in der ersten Minute das Tempo von jetzt', () => {
    expect(arrivalAt(0, 3000, stats(100, 30_000), 6)).toBe(500_000);
  });

  it('rät nicht, ohne Ziel oder im Stehen', () => {
    expect(arrivalAt(0, null, stats(6000, 1_200_000), 5)).toBeNull();
    expect(arrivalAt(0, 3000, stats(0, 0), 0.4)).toBeNull();
    expect(arrivalAt(0, 3000, stats(0, 0), null)).toBeNull();
  });
});
