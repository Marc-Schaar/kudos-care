import { RideHour, RideOutlook, RideWindow } from './ride-window';
import { buildToday } from './today';

const DAY = '2026-06-15';
const stamp = (hour: number, day = DAY): string =>
  hour === 24 ? `2026-06-16T00:00` : `${day}T${String(hour).padStart(2, '0')}:00`;

const window = (start: number, end: number, over: Partial<RideWindow> = {}): RideWindow => ({
  start: stamp(start),
  end: stamp(end),
  by_habit: false,
  reasons: [],
  temp_min: 12,
  temp_max: 18,
  rain_mm: 0,
  rain_probability: 5,
  wind_kmh: 8,
  gusts_kmh: 15,
  wind_deg: 270,
  dark: false,
  ...over,
});

const hour = (at: number, over: Partial<RideHour> = {}): RideHour => ({
  start: stamp(at),
  temp_c: 15,
  rain_mm: 0,
  rain_probability: 5,
  wind_kmh: 8,
  wind_deg: 270,
  blocker: null,
  dark: false,
  ...over,
});

const outlook = (
  day: Partial<RideOutlook['day']> = {},
  over: Partial<RideOutlook> = {},
): RideOutlook => ({
  now: `${DAY}T08:20`,
  ride_hours: 2,
  ridden_today: false,
  last_chance: false,
  day: {
    date: DAY,
    level: 'good',
    window: window(12, 18),
    sunrise: `${DAY}T05:10`,
    sunset: `${DAY}T21:40`,
    hours: Array.from({ length: 17 }, (_, index) => hour(index + 6)),
    ...day,
  },
  better: null,
  ...over,
});

const plain = (text: string | null): string => (text ?? '').replaceAll('\u00a0', ' ');

describe('Heute fahren?', () => {
  it('sagt zuerst, wann es sich lohnt, dann bei welchem Wetter', () => {
    const view = buildToday(outlook());
    expect(view.title).toBe('Heute fahren?');
    expect(plain(view.answer)).toBe('Ja, von 12 bis 18 Uhr');
    expect(plain(view.conditions)).toBe('Trocken, 12 bis 18 °C');
    expect(view.better).toBeNull();
    expect(view.open).toBe(false);
  });

  it('bietet den Radcomputer an, sobald das Fenster offen ist', () => {
    const view = buildToday(outlook({ window: window(7, 11) }));
    expect(plain(view.answer)).toBe('Ja, jetzt bis 11 Uhr');
    expect(view.open).toBe(true);
  });

  it('rät bei schlechtem Wetter ab und nennt den besseren Tag', () => {
    const poor = outlook(
      { level: 'poor', window: window(12, 14, { reasons: ['storm', 'rain'], rain_mm: 4 }) },
      { better: { date: '2026-06-18', level: 'good', window: window(10, 16) } },
    );
    const view = buildToday(poor);
    expect(view.answer).toBe('Lieber nicht');
    expect(plain(view.conditions)).toBe('Regen, 12 bis 18 °C');
    expect(plain(view.advice[0])).toBe('Es stürmt, in Böen bis 15 km/h.');
    expect(plain(view.better)).toBe('Besser am Donnerstag von 10 bis 16 Uhr.');
    expect(view.strip.some((lamp) => lamp.lit)).toBe(false);
    expect(view.open).toBe(false);
  });

  it('sagt „morgen“ statt des Wochentags', () => {
    const better = { date: '2026-06-16', level: 'good' as const, window: window(10, 16) };
    expect(plain(buildToday(outlook({ level: 'fair' }, { better })).better)).toBe(
      'Besser morgen von 10 bis 16 Uhr.',
    );
  });

  it('warnt, wenn danach nichts Gutes mehr kommt', () => {
    expect(buildToday(outlook({}, { last_chance: true })).better).toBe(
      'Die Tage danach werden schlechter.',
    );
  });

  it('schaut nach der Fahrt oder am Abend auf morgen', () => {
    const tomorrow = { date: '2026-06-16' };
    expect(buildToday(outlook(tomorrow)).title).toBe('Morgen fahren?');
    expect(buildToday(outlook(tomorrow, { ridden_today: true })).title).toBe(
      'Morgen wieder fahren?',
    );
  });

  it('schickt dich zuerst gegen den Wind, aber nur wenn man ihn merkt', () => {
    const windy = buildToday(outlook({ window: window(12, 18, { wind_kmh: 18, wind_deg: 225 }) }));
    expect(windy.advice).toContain(
      'Fahr zuerst nach Südwesten, dann schiebt dich der Wind nach Hause.',
    );
    const turning = buildToday(
      outlook({ window: window(12, 18, { wind_kmh: 18, wind_deg: null }) }),
    );
    expect(turning.advice).toEqual([]);
    expect(buildToday(outlook()).advice).toEqual([]);
  });

  it('erklärt, warum das Fenster dort beginnt und endet', () => {
    const hours = Array.from({ length: 17 }, (_, index) => hour(index + 6)).map((h, index) =>
      index + 6 === 9 || index + 6 === 10 || index + 6 === 19 ? { ...h, rain_mm: 1.2 } : h,
    );
    const advice = buildToday(outlook({ hours })).advice.map(plain);
    expect(advice).toEqual(['Bis 11 Uhr regnet es.', 'Ab 19 Uhr regnet es.']);
  });

  it('nennt den Sonnenuntergang, wenn er das Ende setzt', () => {
    const view = buildToday(outlook({ window: window(17, 22) }));
    expect(view.advice.map(plain)).toEqual(['Sonnenuntergang um 21:40.']);
  });

  it('denkt im Dunkeln ans Licht, genau einmal', () => {
    const dark = window(20, 22, { dark: true, reasons: ['dark'] });
    const lights = (w: RideWindow) =>
      buildToday(outlook({ window: w })).advice.filter((line) => line === 'Nimm Licht mit.');
    expect(lights(dark)).toHaveLength(1);
    expect(lights({ ...dark, reasons: [] })).toHaveLength(1);
  });

  it('verspricht nichts, was die Vorhersage nicht hergibt', () => {
    const unsure = window(12, 18, { rain_probability: 40, temp_min: -2.2, temp_max: -2.4 });
    expect(plain(buildToday(outlook({ window: unsure })).conditions)).toBe('Wohl trocken, −2 °C');
  });

  it('zeigt den Tag als Leiste: vorbei, jetzt, Fenster, Regen', () => {
    const hours = [
      hour(7),
      hour(8),
      hour(9, { rain_mm: 0.3 }),
      hour(10, { blocker: 'thunder', rain_mm: 12 }),
      hour(12),
    ];
    const [past, now, drizzle, storm, good] = buildToday(outlook({ hours })).strip;
    expect(past).toMatchObject({ hour: 7, past: true, now: false, lit: false });
    expect(now).toMatchObject({ hour: 8, past: false, now: true });
    expect(drizzle.rain).toBeGreaterThan(0.25);
    expect(storm).toMatchObject({ rain: 1, blocked: true });
    expect(good).toMatchObject({ lit: true, rain: 0 });
  });

  it('kennt ein Fenster bis Mitternacht', () => {
    expect(plain(buildToday(outlook({ window: window(20, 24) })).answer)).toBe(
      'Ja, von 20 bis 24 Uhr',
    );
  });
});
