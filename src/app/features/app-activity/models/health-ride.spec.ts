import { describe, expect, it } from 'vitest';

import { HealthPoint, HealthRide } from '../../../core/native/health';
import { healthTcx, isWorthBringing, recorderName, withoutDoubles } from './health-ride';
import { isRide, scanRide } from './ride-scan';

const START = Date.UTC(2026, 11, 30, 9);
const MIN = 60_000;

const ride = (more: Partial<HealthRide> = {}): HealthRide => ({
  id: 'a',
  start: START,
  end: START + 60 * MIN,
  active: 3000,
  meters: 20_000,
  title: '',
  app: '',
  indoor: false,
  route: false,
  ...more,
});

/** Nach Norden, alle zehn Sekunden 50 m. */
const north = (count: number, from = START): HealthPoint[] =>
  Array.from({ length: count }, (_, i) => [from + i * 10_000, 50 + (i * 50) / 111_195, 7, 100]);

const parse = (tcx: string) => {
  const xml = new DOMParser().parseFromString(tcx, 'application/xml');
  const all = (name: string) => [...xml.getElementsByTagName(name)];
  return {
    text: (name: string) => all(name)[0]?.textContent,
    points: all('Trackpoint').map((point) => ({
      time: point.getElementsByTagName('Time')[0].textContent,
      placed: point.getElementsByTagName('Position').length === 1,
      meters: Number(point.getElementsByTagName('DistanceMeters')[0]?.textContent),
    })),
    sport: all('Activity')[0].getAttribute('Sport'),
  };
};

describe('withoutDoubles', () => {
  it('nimmt von derselben Fahrt die mit Strecke', () => {
    const watch = ride({ id: 'uhr', meters: 20_400 });
    const computer = ride({ id: 'radcomputer', start: START + 2 * MIN, route: true });
    expect(withoutDoubles([watch, computer]).map((r) => r.id)).toEqual(['radcomputer']);
  });

  it('lässt Fahrten hintereinander stehen, auch wenn sie sich kurz überschneiden', () => {
    const second = ride({ id: 'b', start: START + 59 * MIN, end: START + 120 * MIN });
    expect(withoutDoubles([second, ride()]).map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('isWorthBringing', () => {
  it('braucht Kilometer oder eine Strecke', () => {
    expect(isWorthBringing(ride())).toBe(true);
    expect(isWorthBringing(ride({ meters: 0, route: true }))).toBe(true);
    expect(isWorthBringing(ride({ meters: 0 }))).toBe(false);
    expect(isWorthBringing(ride({ meters: 80, route: true }))).toBe(false);
  });
});

describe('recorderName', () => {
  it('übersetzt Paketnamen und verschweigt unbekannte', () => {
    expect(recorderName('com.garmin.android.apps.connectmobile')).toBe('Garmin Connect');
    expect(recorderName('de.irgendwas.app')).toBe('');
    expect(recorderName('Apple Watch von Kim')).toBe('Apple Watch von Kim');
  });
});

describe('healthTcx', () => {
  it('trägt ohne Strecke Kilometer, Fahrzeit und Dauer', () => {
    const tcx = healthTcx(ride(), []);
    const { points, text, sport } = parse(tcx);
    expect(points.map((p) => p.meters)).toEqual([0, 20_000, 20_000]);
    expect(points.some((p) => p.placed)).toBe(false);
    expect(points[1].time).toBe('2026-12-30T09:50:00.000Z');
    expect(points[2].time).toBe('2026-12-30T10:00:00.000Z');
    expect(text('DistanceMeters')).toContain('20000');
    expect(sport).toBe('Biking');

    const scan = scanRide(new TextEncoder().encode(tcx));
    expect(scan && isRide(scan)).toBe(true);
  });

  it('beginnt am Anfang der Fahrt, auch wenn das GPS erst später einen Ort hat', () => {
    const { points } = parse(healthTcx(ride({ route: true }), north(200, START + 5 * MIN)));
    expect(points[0]).toMatchObject({ time: '2026-12-30T09:00:00.000Z', placed: false, meters: 0 });
    expect(points[1].placed).toBe(true);
    expect(points.at(-1)).toMatchObject({ time: '2026-12-30T10:00:00.000Z', placed: false });
  });

  it('streckt den GPS-Weg auf die Kilometer der Uhr', () => {
    const route = north(361);
    const { points } = parse(healthTcx(ride({ route: true, meters: 19_000 }), route));
    expect(points.at(-1)!.meters).toBeCloseTo(19_000, -1);
  });

  it('streckt nicht, wenn nur ein Stück der Strecke da ist', () => {
    const { points } = parse(healthTcx(ride({ route: true }), north(100)));
    expect(points.at(-1)!.meters).toBeCloseTo(4950, -1);
  });

  it('meldet die Rolle', () => {
    expect(parse(healthTcx(ride({ indoor: true }), [])).sport).toBe('Indoor Cycling');
  });
});
