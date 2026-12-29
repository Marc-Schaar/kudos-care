import { describe, expect, it } from 'vitest';
import { Activity } from '../../../shared/services/strava-service/strava-service';
import {
  averageSpeed,
  buildTally,
  filterRides,
  formatDuration,
  groupByMonth,
  rideBike,
  rideClock,
  rideWeather,
  routePath,
  weatherSentence,
  WET_MM_PER_HOUR,
} from './ride-insights';

function ride(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 1,
    name: 'Runde',
    distance: 40_000,
    start_date: '2026-08-10T08:00:00Z',
    elapsed_time: 5400,
    bike: 1,
    track: null,
    weather_data: null,
    ...overrides,
  };
}

describe('rideWeather', () => {
  it('kennt ohne Wetterdaten keine Antwort, statt "trocken" zu behaupten', () => {
    expect(rideWeather(ride())).toBeNull();
  });

  it('wertet nur Fahrten mit nennenswertem Regen als nass', () => {
    const wet = rideWeather(
      ride({ weather_data: { precipitation: [3, 4], temperature_2m: [12, 14] } }),
    );
    const dry = rideWeather(
      ride({ weather_data: { precipitation: [0.1, 0.2], temperature_2m: [12] } }),
    );
    expect(wet?.wet).toBe(true);
    expect(wet?.avgTemperature).toBe(13);
    expect(dry?.wet).toBe(false);
  });

  // Regressionstest: Fahrt 16:10–17:00, Schauer von 16 bis 17 Uhr (Wert um 17:00). Das
  // gespeicherte Fenster reicht von 16:00 bis 18:00; der einfache Mittelwert war 0,47 mm/h
  // und die Fahrt galt als trocken.
  it('zählt nur den Regen, der während der Fahrt fiel', () => {
    const shower = ride({
      start_date: '2026-11-17T16:10:00Z',
      elapsed_time: 3000,
      weather_data: {
        time: ['2026-11-17T16:00', '2026-11-17T17:00', '2026-11-17T18:00'],
        precipitation: [0, 1.4, 0],
        temperature_2m: [8, 8, 8],
      },
    });
    const weather = rideWeather(shower)!;
    expect(weather.avgPrecipitation).toBeCloseTo(1.4, 5);
    expect(weather.wet).toBe(true);
  });

  // Regressionstest: Fahrt durch leichten Dauerregen, im Schnitt rund 0,25 mm/h.
  it('wertet leichten Dauerregen als nass', () => {
    const drizzle = ride({
      start_date: '2026-11-18T16:13:38Z',
      elapsed_time: 5581,
      weather_data: {
        time: ['2026-11-18T16:00', '2026-11-18T17:00', '2026-11-18T18:00'],
        precipitation: [0.2, 0.3, 0.2],
        temperature_2m: [9.6, 8.9, 8.9],
      },
    });
    expect(rideWeather(drizzle)?.wet).toBe(true);
  });

  it('nimmt die 15-Minuten-Werte, wenn es sie gibt', () => {
    const weather = rideWeather(
      ride({
        weather_data: { precipitation: [0, 0], temperature_2m: [9], ride_rain: { mm_h: 0.6 } },
      }),
    )!;
    expect(weather.avgPrecipitation).toBe(0.6);
    expect(weather.wet).toBe(true);
  });

  it('wertet Regen vor dem Start nicht als nass', () => {
    const before = ride({
      start_date: '2026-11-17T16:10:00Z',
      elapsed_time: 3000,
      weather_data: {
        time: ['2026-11-17T16:00', '2026-11-17T17:00', '2026-11-17T18:00'],
        precipitation: [2.5, 0, 0],
        temperature_2m: [],
      },
    });
    expect(rideWeather(before)?.wet).toBe(false);
  });

  it('übersteht Lücken in den Stundenwerten', () => {
    const weather = rideWeather(
      ride({ weather_data: { precipitation: [null, 1], temperature_2m: [] } }),
    );
    expect(weather?.avgPrecipitation).toBe(1);
    expect(weather?.avgTemperature).toBeNull();
  });
});

describe('routePath', () => {
  const track = 'SRID=4326;LINESTRING (11.5 48.1, 11.6 48.1, 11.6 48.2, 11.5 48.1)';

  it('liest einen WKT-Track und bleibt im Feld', () => {
    const path = routePath(track, 48)!;
    expect(path.startsWith('M')).toBe(true);
    const numbers = path.match(/\d+\.\d/g)!.map(Number);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(48);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
  });

  it('dünnt lange Tracks aus', () => {
    const coordinates = Array.from({ length: 500 }, (_, i) => `${11 + i / 1000} ${48 + i / 1000}`);
    const path = routePath(`LINESTRING (${coordinates.join(', ')})`, 48, 40)!;
    expect((path.match(/L/g) ?? []).length).toBeLessThanOrEqual(45);
  });

  it('gibt ohne brauchbaren Track null zurück', () => {
    expect(routePath(null)).toBeNull();
    expect(routePath('LINESTRING (11 48)')).toBeNull();
    expect(routePath('LINESTRING (11 48, 11 48)')).toBeNull();
    expect(routePath('kaputt')).toBeNull();
  });
});

describe('groupByMonth', () => {
  it('sortiert neueste zuerst und summiert je Monat', () => {
    const groups = groupByMonth([
      ride({ id: 1, start_date: '2026-07-15T08:00:00Z', distance: 10_000 }),
      ride({ id: 2, start_date: '2026-08-02T08:00:00Z', distance: 20_000 }),
      ride({ id: 3, start_date: '2026-08-20T08:00:00Z', distance: 30_000 }),
    ]);
    expect(groups.map((group) => group.label)).toEqual(['August 2026', 'Juli 2026']);
    expect(groups[0].km).toBe(50);
    expect(groups[0].rides.map((r) => r.id)).toEqual([3, 2]);
  });
});

describe('buildTally', () => {
  const now = new Date('2026-09-01T12:00:00Z');

  it('zählt nur Fahrten im Fenster', () => {
    const tally = buildTally(
      [
        ride({ id: 1, start_date: '2026-08-10T08:00:00Z' }),
        ride({ id: 2, start_date: '2025-01-10T08:00:00Z' }),
      ],
      now,
    );
    expect(tally.marks.map((mark) => mark.id)).toEqual([1]);
  });

  it('zeigt nach einer langen Pause die letzten Fahrten statt einer leeren Fläche', () => {
    const tally = buildTally([ride({ id: 1, start_date: '2025-06-10T08:00:00Z' })], now);
    expect(tally.marks).toHaveLength(1);
    expect(tally.marks[0].x).toBeCloseTo(100);
  });

  it('hält die kürzeste Fahrt als Strich lesbar', () => {
    const tally = buildTally(
      [ride({ id: 1, distance: 100_000 }), ride({ id: 2, distance: 500 })],
      now,
    );
    expect(tally.marks.find((mark) => mark.id === 2)!.height).toBe(14);
    expect(tally.marks.find((mark) => mark.id === 1)!.height).toBe(100);
  });

  it('zählt nasse Fahrten und übersteht eine leere Liste', () => {
    const tally = buildTally(
      [
        ride({ id: 1, weather_data: { precipitation: [3], temperature_2m: [10] } }),
        ride({ id: 2 }),
      ],
      now,
    );
    expect(tally.wetCount).toBe(1);
    expect(buildTally([], now).marks).toEqual([]);
  });

  it('behauptet ohne Wetterdaten nicht „0 nass“', () => {
    expect(buildTally([ride({ id: 1 }), ride({ id: 2 })], now).wetCount).toBeNull();
    const dry = ride({ id: 3, weather_data: { precipitation: [0], temperature_2m: [10] } });
    expect(buildTally([dry], now).wetCount).toBe(0);
  });
});

describe('Seit wann die Strichliste zählt', () => {
  const now = new Date('2026-12-29T12:00:00Z');

  it('nennt den Monat der ersten Fahrt und lässt in ihm keine aus', () => {
    // Sechs Monate zurück ist der 29. Juni: auch die Fahrt vom 2. Juni gehört zu "Seit Juni".
    const tally = buildTally(
      [
        ride({ id: 1, start_date: '2026-06-02T08:00:00Z' }),
        ride({ id: 2, start_date: '2026-09-08T08:00:00Z' }),
      ],
      now,
    );
    expect(tally.since).toBe('Juni');
    expect(tally.marks).toHaveLength(2);
  });

  it('nennt nach langer Pause das Jahr', () => {
    expect(buildTally([ride({ start_date: '2025-06-10T08:00:00Z' })], now).since).toBe('Juni 2025');
    expect(buildTally([], now).since).toBe('');
  });
});

describe('Rad einer Fahrt', () => {
  const grizl = { id: 1, name: 'Grizl' };
  const reveal = { id: 2, name: 'Reveal' };

  it('steht nur da, wenn es mehrere gibt', () => {
    expect(rideBike(ride({ bike: 2 }), [grizl, reveal])).toEqual({
      text: 'Reveal',
      missing: false,
    });
    expect(rideBike(ride({ bike: 1 }), [grizl])).toBeNull();
    expect(rideBike(ride({ bike: 9 }), [grizl, reveal])).toBeNull();
  });

  it('fehlt sichtbar, auch bei nur einem Rad', () => {
    expect(rideBike(ride({ bike: null }), [grizl])).toEqual({ text: 'ohne Rad', missing: true });
    expect(rideBike(ride({ bike: null }), [])).toBeNull();
  });

  it('filtert nach Rad und nach Fahrten ohne Rad', () => {
    const rides = [ride({ id: 1, bike: 1 }), ride({ id: 2, bike: 2 }), ride({ id: 3, bike: null })];
    const ids = (filter: Parameters<typeof filterRides>[1]) =>
      filterRides(rides, filter).map((r) => r.id);
    expect(ids('all')).toEqual([1, 2, 3]);
    expect(ids(2)).toEqual([2]);
    expect(ids('none')).toEqual([3]);
  });
});

describe('Uhr der Fahrten', () => {
  // `start_date` ist Ortszeit mit „Z“: in der Zone des Browsers rutschte die Silvesterfahrt
  // ins neue Jahr. Unabhängig von der Zone, in der der Test läuft.
  it('lässt die Fahrt am Monatsletzten in ihrem Monat', () => {
    const groups = groupByMonth([
      ride({ id: 1, start_date: '2026-12-31T23:30:00Z' }),
      ride({ id: 2, start_date: '2027-01-01T00:30:00Z' }),
    ]);
    expect(groups.map((group) => group.label)).toEqual(['Januar 2027', 'Dezember 2026']);
  });

  it('stellt die Wanduhr des Geräts auf dieselbe Uhr', () => {
    const now = new Date(2026, 7, 10, 18, 5);
    expect(new Date(rideClock(now)).toISOString()).toBe('2026-08-10T18:05:00.000Z');
  });
});

describe('formatDuration', () => {
  it('schreibt Stunden und Minuten', () => {
    expect(formatDuration(5400)).toBe('1 h 30 min');
    expect(formatDuration(1800)).toBe('30 min');
    expect(formatDuration(null)).toBe('–');
  });
});

describe('averageSpeed', () => {
  it('rechnet mit der Fahrzeit', () => {
    expect(averageSpeed(30, 3600, 5400)).toEqual({ kmh: 30, withPauses: false });
  });

  it('sagt ohne Fahrzeit, dass die Pausen mitzählen', () => {
    expect(averageSpeed(30, null, 5400)).toEqual({ kmh: 20, withPauses: true });
  });

  it('behauptet ohne Strecke oder Zeit nichts', () => {
    expect(averageSpeed(null, 3600, 3600)).toBeNull();
    expect(averageSpeed(30, null, null)).toBeNull();
  });
});

describe('weatherSentence', () => {
  it('nennt Regen, Temperatur und Wind', () => {
    expect(
      weatherSentence({
        precipitation: 4.8,
        temperature: 21.2,
        windSentence: '25 von 62 km gegen den Wind.',
        avgHeadwind: 3,
      }),
    ).toBe('Regen 4,8 mm/h, 21 °C. 25 von 62 km gegen den Wind.');
  });

  it('zieht dieselbe Grenze wie die Regentropfen in der Fahrtenliste', () => {
    const at = (precipitation: number) => weatherSentence({ precipitation, temperature: null });
    expect(at(WET_MM_PER_HOUR)).toBe('Regen 0,2 mm/h.');
    expect(at(0.1)).toBe('Kaum Regen.');
    expect(at(0)).toBe('Trocken.');
  });

  it('nimmt bei grober Schätzung den Durchschnitt, ab 1 km/h', () => {
    const wind = (avgHeadwind: number) =>
      weatherSentence({ precipitation: 0, temperature: -0.3, avgHeadwind });
    expect(wind(-8)).toBe('Trocken, 0 °C. Im Schnitt 8 km/h Rückenwind.');
    expect(wind(0.4)).toBe('Trocken, 0 °C.');
  });

  it('bleibt ohne Wetterdaten weg', () => {
    expect(weatherSentence({ precipitation: null, temperature: null })).toBeNull();
  });
});
