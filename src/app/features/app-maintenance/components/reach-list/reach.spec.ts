import { NextRideForecast } from '../../models/maintenance.models';
import { DueItem } from '../../shared/utils/utils';
import { buildReach } from './reach';

const item = (key: string, value: number, unit: 'km' | 'days' = 'km') =>
  ({ key, left: { value, unit } }) as DueItem;

const forecast = {
  predicted_date: '2026-12-24',
  predicted_km: 45,
  items: [{ kind: 'part', id: 2, status_today: 'warn', status_then: 'critical' }],
} as unknown as NextRideForecast;

describe('buildReach', () => {
  it('sortiert nach Restweg und trennt Posten nach Tagen ab', () => {
    const reach = buildReach(
      [item('part-1', 400), item('interval-9', 3, 'days'), item('part-2', 30), item('part-3', -50)],
      null,
    );
    expect(reach.rows.map((row) => row.item.key)).toEqual(['part-3', 'part-2', 'part-1']);
    expect(reach.others.map((entry) => entry.key)).toEqual(['interval-9']);
    expect(reach.next).toBeNull();
  });

  it('zeichnet Überfälliges links von "jetzt", den Rest rechts', () => {
    const [over, ahead] = buildReach([item('part-1', -100), item('part-2', 300)], null).rows;
    expect(over.left + over.width).toBeCloseTo(ahead.left);
    expect(ahead.left).toBeGreaterThan(over.left);
  });

  it('setzt die nächste Fahrt und markiert, was sie nicht hält', () => {
    const reach = buildReach([item('part-2', 30), item('part-1', 400)], forecast);
    const [short, long] = reach.rows;
    expect(short.left + short.width).toBeLessThan(reach.next!);
    expect(short.failsNextRide).toBe(true);
    expect(long.failsNextRide).toBe(false);
  });

  it('staucht die Achse nicht wegen eines sehr langlebigen Teils', () => {
    const [short, long] = buildReach([item('part-1', 100), item('part-2', 15000)], null).rows;
    expect(long.broken).toBe(true);
    expect(short.width).toBeGreaterThan(5);
  });
});
