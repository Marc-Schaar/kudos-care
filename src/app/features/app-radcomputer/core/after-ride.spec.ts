import { describe, expect, it } from 'vitest';

import { AfterRide, AfterRideNeed, needLines, rideCost } from './after-ride';

const after = (part: Partial<AfterRide> = {}): AfterRide => ({
  bike_id: 7,
  distance_km: 42.3,
  precipitation: 1.4,
  weather_known: true,
  part_count: 9,
  hardest_hit: { name: 'Kette', counted_km: 61.2, extra_pct: 45, driver: 'rain' },
  due: [],
  ...part,
});

describe('Was die Fahrt das Rad gekostet hat', () => {
  it('nennt das Teil, das es am härtesten traf, und warum', () => {
    const cost = rideCost(after(), false);
    expect(cost.headline).toBe('Kette: 61 km statt 42');
    expect(cost.detail).toContain('weil es geregnet hat');
    expect(cost.ridden).toBeCloseTo(0.69, 2);
  });

  it('spricht von der nassen Straße, wenn es unterwegs trocken blieb', () => {
    expect(rideCost(after({ precipitation: 0 }), false).detail).toContain('Straße nass');
  });

  it('schreibt nicht zweimal dieselbe Zahl', () => {
    const hit = { name: 'Kette', counted_km: 42.4, extra_pct: 1, driver: 'wind' as const };
    const cost = rideCost(after({ hardest_hit: hit }), false);
    expect(cost.headline).toBe('Das Wetter hat nichts extra gekostet');
    expect(cost.detail).toBe('Für jedes Teil zählen 42 km.');
    expect(cost.ridden).toBeNull();
  });

  it('behauptet ohne Wetterdaten nichts über das Wetter', () => {
    const dry = after({ weather_known: false, hardest_hit: null });
    expect(rideCost(dry, false).headline).toBe('Ohne Wetter gerechnet');
    expect(rideCost(dry, true).headline).toContain('Rolle');
  });
});

describe('Was am Rad ansteht', () => {
  const need = (key: string, status: 'warn' | 'critical', fresh = false): AfterRideNeed => ({
    key,
    title: key,
    status,
    new: fresh,
  });

  it('sagt dazu, was erst diese Fahrt ausgelöst hat', () => {
    const { lines } = needLines([need('Kette', 'critical', true), need('Reifen', 'warn')]);
    expect(lines.map((l) => l.state)).toEqual(['seit dieser Fahrt überfällig', 'bald fällig']);
  });

  it('nennt drei Dinge und zählt den Rest', () => {
    const due = ['a', 'b', 'c', 'd', 'e'].map((key) => need(key, 'critical'));
    expect(needLines(due).lines).toHaveLength(3);
    expect(needLines(due).more).toBe(2);
  });
});
